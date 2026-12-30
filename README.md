# Medical Store Website (UP FSDA public information)

Flask + PostgreSQL. Public website, admin panel (`/admin`), counter QR poster (`/poster`).

## Vercel setup
1. Project > Storage > add Neon (Postgres). This sets `DATABASE_URL`.
2. Settings > Environment Variables: `SECRET_KEY` (32+ random characters), `ADMIN_PASSWORD` (10+ characters), optional `ADMIN_USERNAME` (default `admin`).
3. Redeploy, log in at `/admin` and change the password.

## GitHub par code rakhna
Create an empty repository, then:

    git remote add origin https://github.com/<user>/<repo>.git
    git push -u origin main

## Local run
    pip install -r requirements.txt
    ADMIN_PASSWORD=choose-a-password python app.py   # http://localhost:5000 (SQLite)

## Tests
    pip install pytest && python -m pytest -q
    TEST_DATABASE_URL=postgresql://... python -m pytest -q   # WARNING: us database ka data mit jata hai

## Demo data
An empty database is filled once with sample content, shown with a DEMO banner (`DEMO_SEED=0` disables this).
Before entering real details: Admin > Dashboard > **Clear all content and start fresh**.

## Weekly routine
Admin > Medicine stock > Excel/CSV upload > **Replace** (full list). This updates "Last Updated".
Keep **Hospital mode off** for a retail store, otherwise PTR (purchase price) becomes public.

Note: this software displays information; confirm legal compliance with your Drug Inspector.
