# Medical Store Website (UP FSDA public information)

Flask + PostgreSQL. Public website, admin panel (`/admin`), counter QR poster (`/poster`).

## Vercel setup
1. Vercel project > **Storage** > add **Neon** (Postgres), region Singapore. Yeh `DATABASE_URL` khud set karta hai.
2. **Settings > Environment Variables**: `SECRET_KEY` (32+ random characters), `ADMIN_PASSWORD` (10+ characters),
   optional `ADMIN_USERNAME` (default `admin`).
3. **Redeploy**. `/admin` par login karein aur password badlein.

`ADMIN_PASSWORD` sirf pehla account banata hai. Baad mein password admin panel se badalta hai.

## GitHub par code rakhna
Khaali repository banayein, phir:

    git remote add origin https://github.com/<user>/<repo>.git
    git push -u origin main

## Local run
    pip install -r requirements.txt
    ADMIN_PASSWORD=choose-a-password python app.py   # http://localhost:5000 (SQLite)

## Tests
    pip install pytest && python -m pytest -q
    TEST_DATABASE_URL=postgresql://... python -m pytest -q   # WARNING: us database ka data mit jata hai

## Weekly routine
Admin > Medicine stock > Excel/CSV upload > **Replace** (poori list). Isse hi "Last Updated" badalta hai.
Retail store mein **Hospital mode band** rakhein, warna PTR (purchase price) public ho jayega.

Note: yeh software information dikhata hai; legal compliance apne Drug Inspector se confirm karein.
