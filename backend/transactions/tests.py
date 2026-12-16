from datetime import timedelta
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken


class FinanceRegressionTests(APITestCase):
    def setUp(self):
        User = get_user_model()
        self.user = User.objects.create_user('test-owner', password='test-password-123')
        self.other = User.objects.create_user('test-other', password='test-password-123')

    def authenticate(self, user):
        token = RefreshToken.for_user(user).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

    def test_budget_crud_and_user_isolation(self):
        self.authenticate(self.user)
        response = self.client.post('/api/budgets/', {
            'category': 'Food', 'month': '2027-01-23', 'limit': '6000.00'
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['month'], '2027-01-01')
        record_id = response.data['id']
        url = f'/api/budgets/{record_id}/'
        self.assertEqual(self.client.get('/api/budgets/').data[0]['id'], record_id)
        self.assertEqual(self.client.put(url, {
            'category': 'Food', 'month': '2027-02-01', 'limit': '7000.00'
        }, format='json').status_code, status.HTTP_200_OK)
        self.authenticate(self.other)
        self.assertEqual(self.client.get('/api/budgets/').data, [])
        self.assertEqual(self.client.get(url).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.client.delete(url).status_code, status.HTTP_404_NOT_FOUND)
        self.authenticate(self.user)
        self.assertEqual(self.client.delete(url).status_code, status.HTTP_204_NO_CONTENT)

    def test_invalid_budget(self):
        self.authenticate(self.user)
        response = self.client.post('/api/budgets/', {
            'category': 'Food', 'month': '2027-13-01', 'limit': '0'
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('month', response.data)
        self.assertIn('limit', response.data)

    def test_expired_access_can_be_refreshed(self):
        refresh = RefreshToken.for_user(self.user)
        expired_access = refresh.access_token
        expired_access.set_exp(from_time=timezone.now() - timedelta(minutes=2), lifetime=timedelta(seconds=1))
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {expired_access}')
        self.assertEqual(self.client.get('/api/transactions/').status_code, status.HTTP_401_UNAUTHORIZED)
        self.client.credentials()
        response = self.client.post('/api/token/refresh/', {'refresh': str(refresh)}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")
        self.assertEqual(self.client.get('/api/transactions/').status_code, status.HTTP_200_OK)
        result = self.client.post('/api/transactions/', {
            'title': 'Regression test', 'transaction_type': 'expense',
            'amount': '200.00', 'category': 'Food', 'payment_method': 'cash',
            'date': '2027-01-15'
        }, format='json')
        self.assertEqual(result.status_code, status.HTTP_201_CREATED)


class AccountTests(APITestCase):
    def setUp(self):
        User = get_user_model()
        self.user = User.objects.create_user('account-owner', password='test-password-123')
        self.other = User.objects.create_user('account-other', password='test-password-123')
        self.client.force_authenticate(self.user)

    def test_opening_balance_create_edit_and_uniqueness(self):
        data = {'payment_method': 'bank', 'amount': '20000.00'}
        response = self.client.post('/api/opening-balances/', data, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        identifier = response.data['id']
        self.assertEqual(self.client.post('/api/opening-balances/', data, format='json').status_code, 400)
        url = f'/api/opening-balances/{identifier}/'
        updated = self.client.put(url, {'payment_method': 'bank', 'amount': '2500.50'}, format='json')
        self.assertEqual(updated.status_code, 200, updated.data)
        self.assertEqual(updated.data['amount'], '2500.50')
        self.assertEqual(self.client.put(url, {'payment_method': 'cash', 'amount': '2500.50'}, format='json').status_code, 400)
        self.assertEqual(self.client.post('/api/opening-balances/', {'payment_method':'loan','amount':'50'}, format='json').status_code, 400)
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get('/api/opening-balances/').data, [])
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertEqual(self.client.delete(url).status_code, 404)
        self.assertEqual(self.client.post('/api/opening-balances/', data, format='json').status_code, 201)

    def test_transfer_crud_and_no_transaction_side_effect(self):
        data = {'source':'bank','destination':'mpesa','amount':'1000.25','date':'2026-12-16','note':'Own account transfer'}
        response = self.client.post('/api/transfers/', data, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        url = f"/api/transfers/{response.data['id']}/"
        self.assertEqual(self.client.get('/api/transactions/').data, [])
        self.assertEqual(self.client.put(url, {**data, 'amount':'2000.00'}, format='json').status_code, 200)
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get('/api/transfers/').data, [])
        self.assertEqual(self.client.delete(url).status_code, 404)
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertEqual(self.client.get('/api/transfers/').data, [])

    def test_invalid_transfer(self):
        data = {'source':'bank','destination':'mpesa','amount':'1000.25','date':'2026-12-16'}
        for invalid in [{'amount':'-0.01'}, {'amount':'0'}, {'destination':'bank'}, {'source':'loan'}, {'amount':'1.999'}]:
            with self.subTest(invalid=invalid):
                response = self.client.post('/api/transfers/', {**data, **invalid}, format='json')
                self.assertEqual(response.status_code, 400, response.data)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get('/api/transfers/').status_code, 401)
        self.assertEqual(self.client.get('/api/opening-balances/').status_code, 401)


class FeesLendingStatementTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user('ledger-owner', password='test-password-123')
        self.other = get_user_model().objects.create_user('ledger-other', password='test-password-123')
        self.client.force_authenticate(self.user)
        self.transaction = {'title':'Food', 'category':'Food', 'transaction_type':'expense', 'amount':'1000.00',
                            'fee':'12.34', 'payment_method':'mpesa', 'reference':'REF123', 'date':'2026-12-01'}
        self.loan = {'borrower':'Test borrower', 'amount':'2000.00', 'fee':'15.50', 'payment_method':'bank',
                     'date':'2026-12-01', 'due_date':'2026-12-31'}

    def test_fees_positive_or_zero_and_persist(self):
        response = self.client.post('/api/transactions/', self.transaction, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data['fee'], '12.34')
        self.assertEqual(self.client.post('/api/transactions/', {**self.transaction, 'fee':'-1'}, format='json').status_code, 400)
        transfer = {'source':'bank','destination':'mpesa','amount':'200','fee':'3.50','date':'2026-12-01'}
        r = self.client.post('/api/transfers/', transfer, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['fee'], '3.50')
        self.assertEqual(self.client.post('/api/transfers/', {**transfer,'fee':'-1'}, format='json').status_code, 400)

    def test_multiple_lending_repayments_crud_and_ownership(self):
        response = self.client.post('/api/lendings/', self.loan, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        loan_id = response.data['id']
        loan_url = f'/api/lendings/{loan_id}/'
        repayment = {'lending':loan_id,'amount':'700','fee':'2.00','date':'2026-12-02','payment_method':'mpesa'}
        r = self.client.post('/api/lending-repayments/', repayment, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        r2 = self.client.post('/api/lending-repayments/', {**repayment,'amount':'1300'}, format='json')
        self.assertEqual(r2.status_code, 201, r2.data)
        self.assertEqual(len(self.client.get(loan_url).data['repayments']), 2)
        self.assertEqual(self.client.post('/api/lending-repayments/', repayment, format='json').status_code, 400)
        self.assertEqual(self.client.put(loan_url, {**self.loan,'amount':'1999.99'}, format='json').status_code, 400)
        self.assertEqual(self.client.put(loan_url, {**self.loan,'date':'2026-12-05'}, format='json').status_code, 400)
        self.assertEqual(self.client.delete(loan_url).status_code,400)
        repay_url = f"/api/lending-repayments/{r.data['id']}/"
        self.assertEqual(self.client.put(repay_url,{**repayment,'amount':'600'},format='json').status_code,200)
        self.assertEqual(self.client.put(repay_url,{**repayment,'amount':'701'},format='json').status_code,400)
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get('/api/lendings/').data,[])
        self.assertEqual(self.client.get(loan_url).status_code,404)
        self.assertEqual(self.client.post('/api/lending-repayments/',repayment,format='json').status_code,400)
        self.assertEqual(self.client.delete(repay_url).status_code,404)
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.delete(repay_url).status_code,204)
        self.assertEqual(self.client.delete(f"/api/lending-repayments/{r2.data['id']}/").status_code,204)
        self.assertEqual(self.client.delete(loan_url).status_code,204)

    def test_import_preview_duplicate_detection_and_atomic_validation(self):
        preview_url = '/api/transactions/import-preview/'
        confirm_url = '/api/transactions/import-confirm/'
        self.assertEqual(self.client.post('/api/transactions/',self.transaction,format='json').status_code,201)
        new = {**self.transaction,'reference':'NEW456','amount':'500.00','title':'Other'}
        rows = [self.transaction,new,new]
        r = self.client.post(preview_url,{'rows':rows},format='json')
        self.assertEqual(r.status_code,200,r.data)
        self.assertEqual((r.data['ready'],r.data['duplicates'],r.data['created']),(1,2,0))
        invalid = self.client.post(confirm_url,{'rows':[new,{**new,'fee':'-1'}]},format='json')
        self.assertFalse(invalid.data['committed'])
        self.assertEqual(len(self.client.get('/api/transactions/').data),1)
        saved = self.client.post(confirm_url,{'rows':rows},format='json')
        self.assertEqual(saved.data['created'],1,saved.data)
        again = self.client.post(confirm_url,{'rows':rows},format='json')
        self.assertEqual(again.data['created'],0)
        self.client.force_authenticate(self.other)
        other = self.client.post(confirm_url,{'rows':[new]},format='json')
        self.assertEqual(other.data['created'],1)

    def test_pdf_extraction_and_password_no_records_created(self):
        from io import BytesIO
        from django.core.files.uploadedfile import SimpleUploadedFile
        from pypdf import PdfWriter
        from pypdf.generic import DictionaryObject, NameObject, DecodedStreamObject
        writer = PdfWriter()
        page = writer.add_blank_page(width=1000,height=300)
        font = DictionaryObject({NameObject('/Type'):NameObject('/Font'),NameObject('/Subtype'):NameObject('/Type1'),NameObject('/BaseFont'):NameObject('/Courier')})
        page[NameObject('/Resources')] = DictionaryObject({NameObject('/Font'):DictionaryObject({NameObject('/F1'):writer._add_object(font)})})
        header=f"{'Receipt No.':<13}{'Completion Time':<22}{'Details':<34}{'Paid In':>15}{'Withdrawn':>15}{'Balance':>15}"
        row1=f"{'QYX01ABCDE':<13}{'2026-12-01 09:05:00':<22}{'Payment completed':<34}{'':>15}{'2,000.00':>15}{'8,000.00':>15}"
        row2=f"{'QYX02ABCDE':<13}{'2026-12-02 12:30:00':<22}{'Received completed':<34}{'500.00':>15}{'':>15}{'8,500.00':>15}"
        stream=DecodedStreamObject()
        stream.set_data(('BT /F1 10 Tf 10 260 Td ('+header+') Tj 0 -20 Td ('+row1+') Tj 0 -20 Td ('+row2+') Tj ET').encode())
        page[NameObject('/Contents')]=writer._add_object(stream)
        writer.encrypt('test-pdf-password', algorithm='AES-256')
        output=BytesIO();writer.write(output)
        def upload():
            return SimpleUploadedFile('sample.pdf',output.getvalue(),content_type='application/pdf')
        url='/api/transactions/extract-pdf/'
        wrong=self.client.post(url,{'file':upload(),'payment_method':'mpesa','password':'wrong'},format='multipart')
        self.assertEqual(wrong.status_code,400)
        good=self.client.post(url,{'file':upload(),'payment_method':'mpesa','password':'test-pdf-password'},format='multipart')
        self.assertEqual(good.status_code,200,good.data)
        self.assertIn('QYX01ABCDE',good.data['text'])
        self.assertEqual(len(good.data['rows']),2,good.data)
        self.assertEqual(good.data['rows'][0]['transaction_type'],'expense')
        self.assertEqual(good.data['rows'][1]['amount'],'500.00')
        self.assertEqual(self.client.get('/api/transactions/').data,[])
        self.client.force_authenticate(None)
        self.assertEqual(self.client.post(url,{'file':upload(),'payment_method':'mpesa'},format='multipart').status_code,401)
