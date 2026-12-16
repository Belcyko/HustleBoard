# HustleBoard
Personal finance tracker built with React, Bootstrap, Axios, Django REST Framework and SQLite. JWT authentication restricts records to their owners.

## Run locally
Keep your existing database and virtual environment. In backend, activate the environment, install requirements if needed, run `python manage.py migrate`, `python manage.py check`, then `python manage.py runserver`. In frontend run `npm install` if needed and `npm run dev`. Open the Vite URL.

## Demonstration
Log in, add an expense, search and filter transactions, refresh to show persistence, set account opening balances, record a transfer and its fee, track money lent and principal repayments, inspect dashboard and analytics, export and review-import statements, create a monthly budget, add a loan and edit its cumulative repayment, update your profile and upload a picture.

## Architecture
React components use props and state. Axios in services/api.js sends HTTP requests to Django URLs, class-based views and serializers. Django models persist records. CORS permits the development frontend. JWT protects API endpoints.

## Limitations
Account balances are manually recorded opening balances plus net transaction flows and transfers, not live bank balances. Transfers are bookkeeping entries, not real payments. Fees are expenses; principal lent and repaid are balance movements, not income or expenses. PDF suggestions must be reviewed, and scanned statements are not automatically parsed. The older borrowed-loan tracker does not automatically create transactions. Daraja is not integrated. Uploaded images are served using Django development media settings; production requires appropriate media hosting and access controls. Analytics use CSS charts and reusable React components. See UPDATE_GUIDE.md for migration, update instructions and tests.

## Fresh installation (Windows CMD)
From the repository root:
```cmd
cd backend
python -m venv .venv
.venv\Scripts\activate
python -m pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```
In a second terminal from the repository root:
```cmd
cd frontend
npm install
npm run dev
```
Register a new user and create sample records. The database and uploaded images are intentionally excluded. For a stable local signing key, set the DJANGO_SECRET_KEY environment variable to a private random value before starting Django. Otherwise a local key is generated once and stored in backend/.django-secret-key. Never commit or share this file. This is a local development project, not a production deployment.
