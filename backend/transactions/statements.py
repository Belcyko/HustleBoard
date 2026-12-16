"""Local, conservative statement extraction and idempotent transaction import."""
import hashlib
import re
from datetime import datetime
from decimal import Decimal, InvalidOperation
from django.db import transaction
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from .models import Transaction
from .serializers import TransactionSerializer

DATE = re.compile(r'\b(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})\b')
MONEY = re.compile(r'(?<![\w:])\(?-?\d[\d,]*\.\d{2}\)?(?![\d:])')
COLUMN_NAMES = {
    'income': r'\b(?:paid\s+in|money\s+in|credits?|deposits?)\b',
    'expense': r'\b(?:withdrawn|money\s+out|debits?|withdrawals?)\b',
    'balance': r'\bbalance\b',
    'fee': r'\b(?:fees?|charges?)\b',
}
MAX_ROWS = 500


def parse_date(raw):
    for fmt in ('%Y-%m-%d', '%Y/%m/%d', '%d/%m/%Y', '%d-%m-%Y'):
        try:
            return datetime.strptime(raw, fmt).date().isoformat()
        except ValueError:
            continue
    return None


def decimal_value(raw):
    return abs(Decimal(raw.replace(',', '').replace('(', '').replace(')', '')))


def layout_candidates(text, method):
    """Only suggest rows with an explicit credit/debit header and direction."""
    columns = {}
    rows = []
    for line in text.splitlines():
        if DATE.search(line) is None:
            found = {key: match for key, pattern in COLUMN_NAMES.items()
                     if (match := re.search(pattern, line, re.IGNORECASE))}
            if {'income', 'expense', 'balance'} <= found.keys():
                columns = {key: (m.start() + m.end()) / 2 for key, m in found.items()}
            continue
        if not columns:
            continue
        date_match = DATE.search(line)
        date = parse_date(date_match.group())
        if not date or re.search(r'\b(?:failed|cancelled|reversed|pending|unsuccessful)\b', line, re.I):
            continue
        amounts = {}
        ambiguous = False
        for match in MONEY.finditer(line, date_match.end()):
            if match.start() < min(columns.values()) - 15:
                continue
            # Compare to column centers; leave ambiguous layouts to manual review.
            center = (match.start() + match.end()) / 2
            distance, key = min((abs(center - col), key) for key, col in columns.items())
            if distance > 17 or key in amounts:
                ambiguous = True
                break
            try:
                amounts[key] = decimal_value(match.group())
            except InvalidOperation:
                ambiguous = True
                break
        if ambiguous or 'balance' not in amounts:
            continue
        positive = [key for key in ('income', 'expense') if amounts.get(key, 0) > 0]
        if len(positive) != 1:
            continue
        kind = positive[0]
        first_amount = next((m.start() for m in MONEY.finditer(line, date_match.end()) if m.start() >= min(columns.values()) - 15), len(line))
        prefix = line[:date_match.start()].strip()
        reference = prefix if re.fullmatch(r'[A-Za-z0-9-]{5,100}', prefix) else ''
        desc = line[date_match.end():first_amount].strip()
        desc = re.sub(r'^\d{1,2}:\d{2}(?::\d{2})?\s*', '', desc)
        desc = re.sub(r'\s+completed\s*$', '', desc, flags=re.I)
        rows.append({
            'date': date, 'title': (desc or 'Statement entry')[:100],
            'amount': str(amounts[kind]), 'fee': str(amounts.get('fee', 0)),
            'transaction_type': kind, 'payment_method': method,
            'category': 'Uncategorized', 'reference': reference, 'description': '',
        })
        if len(rows) >= MAX_ROWS:
            break
    return rows


def entry_key(data):
    reference = data.get('reference', '').strip().upper()
    # A stable reference identifies a line when available; without one match title.
    parts = [str(data['date']), data['payment_method'], data['transaction_type'],
             format(data['amount'], '.2f'), reference or data['title'].strip().casefold()]
    return hashlib.sha256('\x1f'.join(parts).encode()).hexdigest()


class StatementActions:
    @action(detail=False, methods=['post'], url_path='extract-pdf')
    def extract_pdf(self, request):
        upload = request.FILES.get('file')
        method = request.data.get('payment_method')
        if method not in {'mpesa', 'bank', 'cash'}:
            raise ValidationError('Choose the account this statement belongs to.')
        if not upload or not upload.name.lower().endswith('.pdf') or upload.size > 10 * 1024 * 1024:
            raise ValidationError('Choose a PDF file under 10 MB.')
        try:
            from pypdf import PdfReader
        except ImportError:
            raise ValidationError('PDF support requires pypdf. Install it in the backend environment.')
        try:
            reader = PdfReader(upload)
            if reader.is_encrypted and not reader.decrypt(request.data.get('password', '')):
                raise ValidationError('Incorrect or missing PDF password.')
            if len(reader.pages) > 75:
                raise ValidationError('Import a statement of at most 75 pages at a time.')
            text = '\n\n'.join(page.extract_text(extraction_mode='layout') or '' for page in reader.pages)
        except ValidationError:
            raise
        except Exception:
            raise ValidationError('This PDF could not be read. Try an unencrypted text-based PDF or CSV.')
        if not text.strip():
            raise ValidationError('No selectable text found. Scanned statements need OCR or CSV conversion.')
        if len(text) > 350000:
            raise ValidationError('Extracted statement is too large. Split it into smaller PDFs.')
        return Response({'rows': layout_candidates(text, method), 'text': text,
                         'warning': 'Suggested rows may be incomplete or incorrectly classified. Verify them against the original statement.'})

    @action(detail=False, methods=['post'], url_path='import-preview')
    def import_preview(self, request):
        return self._import_rows(request, commit=False)

    @action(detail=False, methods=['post'], url_path='import-confirm')
    def import_confirm(self, request):
        return self._import_rows(request, commit=True)

    @transaction.atomic
    def _import_rows(self, request, commit):
        rows = request.data.get('rows')
        if not isinstance(rows, list) or not 1 <= len(rows) <= MAX_ROWS:
            raise ValidationError('Select between 1 and 500 rows to import.')
        existing = set()
        for t in Transaction.objects.filter(user=request.user):
            existing.add(entry_key({'date': t.date, 'payment_method': t.payment_method,
                                   'transaction_type': t.transaction_type, 'amount': t.amount,
                                   'reference': t.reference, 'title': t.title}))
            if t.import_key:
                existing.add(t.import_key)
        results, pending = [], []
        invalid = False
        for index, row in enumerate(rows):
            if not isinstance(row, dict):
                results.append({'index': index, 'status': 'invalid', 'detail': 'Invalid row.'})
                invalid = True
                continue
            serializer = TransactionSerializer(data=row, context={'request': request})
            if not serializer.is_valid():
                results.append({'index': index, 'status': 'invalid', 'detail': serializer.errors})
                invalid = True
                continue
            data = serializer.validated_data
            key = entry_key(data)
            if key in existing:
                results.append({'index': index, 'status': 'duplicate', 'detail': 'Potential duplicate; not imported.'})
                continue
            existing.add(key)
            pending.append((key, data))
            results.append({'index': index, 'status': 'ready', 'detail': 'Ready'})
        created = 0
        if commit and not invalid:
            for key, data in pending:
                _, is_new = Transaction.objects.get_or_create(user=request.user, import_key=key, defaults=data)
                created += int(is_new)
        return Response({'rows': results, 'ready': len(pending), 'invalid': invalid, 'created': created,
                         'duplicates': sum(row['status'] == 'duplicate' for row in results),
                         'committed': commit and not invalid})
