# HustleBoard – fees, lending and statements update

This cumulative source update includes the previous dashboard, navigation, account-transfer, budget and authentication fixes. It adds fees, money lent and principal repayments, statement export and a reviewed PDF import. It does not replace your own database, media, local signing key or virtual environment.

## Install over your existing Windows project

1. Stop the Django and Vite servers (Ctrl+C).
2. Back up your project, particularly backend/db.sqlite3, backend/media and your local .django-secret-key (keep it private).
3. Extract the ZIP. Copy the **contents** of the included HustleBoard directory into your existing HustleBoard directory, replacing matching source files. Do not delete the project or database. If you customized settings or the root .gitignore, merge your customizations.
4. In the existing backend folder, activate your usual virtual environment. Run:

   ```cmd
   python -m pip install "pypdf[crypto]>=5,<7"
   python manage.py migrate
   python manage.py check
   python manage.py runserver
   ```

   The new PDF package supports selectable-text PDF extraction and common password-protected PDFs. Migration 0008 adds fee fields (zero for existing records), import duplicate keys, lending and repayments. If you skipped the last update, migration 0007 also runs. Existing data is preserved.
5. In a second terminal, in your existing frontend folder, run:

   ```cmd
   npm run dev
   ```

   No new frontend runtime packages are required.
6. Open the Vite URL. Sign in again if prompted.

## Transaction fees

Enter principal **excluding** the fee, then enter the fee separately. For an expense of KSh 1,000 and fee of KSh 20, your account falls by KSh 1,020; spending includes KSh 1,000 in the chosen category and KSh 20 under Transaction fees. For an income of KSh 1,000 with a KSh 20 fee, income is KSh 1,000 and the account increases by KSh 980. Fees are also available for transfers, lending and repayments. Transfer fees are deducted from the source account. Lending/repayment fees are deducted from the entered account. Fees appear in the spending chart, monthly income/expense chart, and a budget called Transaction fees. If a fee is already recorded as its own expense, don't enter it again.

## Money lent (Loans → Money lent)

Enter borrower, principal, account, date, optional due date and fee. Principal advanced reduces the cash/account balance but is not an expense. It becomes a receivable (money owed to you). Record each principal repayment separately with date, receiving account and optional fee. Principal received restores cash but is not income. The outstanding receivable reduces by that principal, and overpayment is prevented. Record interest received as a separate income transaction. Editing or deleting records recalculates recorded balances. Remove repayments before deleting their parent loan.

The existing Money borrowed tab remains a separate debt tracker; it doesn't automatically affect account balances. Previous transactions recorded under Loan are not automatically converted. Review them manually to avoid double-counting.

Opening balance + income - expenses (including fees) - lending principal + principal received + net transfers = recorded balance. Opening balances are amounts you held **before** your first recorded transaction; not your current bank balance.

## Statements

Select Statements on the sidebar. Filter by account and/or date. Use Export CSV to open in Excel or another spreadsheet app. Use Print / Save PDF and select your browser's PDF destination. These are records from HustleBoard, not official bank statements. They include income, expenses, individual fee lines, transfer out/in, principal lent and repayments. Opening balances are not dated movements, so are excluded. Transfers have two matching entries in the all-account view, but their principal nets to zero.

## PDF upload: universal review workflow

1. Go to Statements → Import PDF.
2. Select the statement account and a PDF (max 10 MB, 75 pages). Enter the PDF password if required. Click Extract & review.
3. The app extracts selectable text and proposes entries if recognizable paid-in / withdrawn or credit / debit columns are found. Inspect the original; review and edit each amount, date, reference, type, fee and category. Add rows manually from the extracted text if necessary. No rows are selected automatically.
4. **Do not import own-account transfers, borrowing or lending principal as income/expenses.** Skip them and record those in Accounts or Loans as appropriate. Don't duplicate embedded or separately listed fees. Skip noncompleted entries.
5. Select only the verified income and expense rows; click Validate selected rows. Potential duplicates within your account/date/type/amount/reference (or title without a reference) are flagged and skipped. Fix invalid fields.
6. Click Confirm import and approve the confirmation. Invalid batches are not partially saved. Reimporting the same recognized records is guarded against duplicates. Still review against existing records (especially ones with changed descriptions/references).
7. Recheck balances and categories.

PDF layouts vary substantially. This is not a verified parser for any specific bank's live statement format. It works best for text-based statements, can propose incomplete or incorrect rows, and includes the extracted text and a manual draft-entry fallback. Scanned/image-only PDFs need OCR or conversion first. If a particular bank layout does not yield correct suggestions, a redacted example will help tune its parser. The PDF and password are not intentionally persisted by the app; extraction takes place in your local Django backend, and only confirmed transaction rows are stored. Do not upload statements to untrusted or public deployments.

## Previous functionality retained

- Successful login/registration navigates to Dashboard. Access tokens renew automatically within the seven-day refresh window; manual logout clears the session. A genuinely expired/invalid refresh token requires new sign-in.
- Budget saving uses normalized calendar months and makes the saved month visible.
- Collapsible desktop sidebar, mobile drawer and integrated logout.
- Opening balances and manually recorded account transfers; no actual money movement or bank/Daraja integration.

## Tests and limitations

Backend API tests: run `python manage.py test transactions` in backend with the activated environment. Test databases are separate. Frontend optional test packages (development only): `npm install --no-save --package-lock=false vitest jsdom @testing-library/react`, then `npx vitest run tests`. The app was tested with Django 6.0.11 in the execution environment; the original exact Django 6.1.4 pin was not available here. PDF tests use a synthetic statement; real bank/M-Pesa formats still require validation.

This is a local bookkeeping prototype, not a banking product. Production deployment needs additional security, auditability, access protection and financial data validation.
