"""Sample content for previewing the site. Everything here is fictional and clearly labelled DEMO."""
import os
from pathlib import Path

from . import settings as st
from . import stock

ASSETS = Path(__file__).parent / "demo_assets"
CONTENT = ("medicines", "licences", "pharmacists", "blocks")

PROFILE = {
    "store_name": "Demo Medical Store", "store_name_hi": "डेमो मेडिकल स्टोर",
    "tagline": "Your health, our responsibility", "licence_holder": "Demo Licence Holder",
    "address": "Shop 1, Sample Market, Demo Road\nLucknow, Uttar Pradesh 000000",
    "phone": "+91 00000 00000", "whatsapp": "+91 00000 00000", "email": "demo@example.com",
    "map_url": "https://example.com/map", "complaint_url": "https://example.com/complaint",
    "hours": "Monday to Saturday: 8 AM to 10 PM\nSunday: 9 AM to 8 PM",
    "show_qty": True, "show_mrp": True, "show_cctv": True, "show_manas": True,
}
LICENCES = [("Form 20", "DEMO-20-0001", "2028-03-31"), ("Form 21", "DEMO-21-0002", "2028-03-31"),
            ("Form 20B", "DEMO-20B-0003", "2029-06-30"), ("Form 21B", "DEMO-21B-0004", "2029-06-30")]
PHARMACISTS = [("Demo Pharmacist One", "DEMO-REG-0001", "B.Pharm", "8 AM to 2 PM"),
               ("Demo Pharmacist Two", "DEMO-REG-0002", "D.Pharm", "2 PM to 10 PM"),
               ("Demo Pharmacist Three", "DEMO-REG-0003", "M.Pharm", "Weekends"),
               ("Demo Pharmacist Four", "DEMO-REG-0004", "B.Pharm", "Relief duty")]
# brand, generic, maker, strength, form, pack, schedule, qty, mrp, ptr, ptc, picture
MEDICINES = [
    ("Demo Para", "Paracetamol", "Demo Labs", "500 mg", "Tablet", "10", "", 120, 20, 14, 18, "tablet"),
    ("Demo Cetri", "Cetirizine", "Demo Labs", "10 mg", "Tablet", "10", "", 80, 25, 17, 23, "tablet"),
    ("Demo Azith", "Azithromycin", "Sample Pharma", "500 mg", "Tablet", "3", "H", 25, 70, 50, 66, "tablet"),
    ("Demo Omez", "Omeprazole", "Sample Pharma", "20 mg", "Capsule", "15", "H", 60, 55, 39, 50, "capsule"),
    ("Demo Pregab", "Pregabalin", "Example Remedies", "75 mg", "Capsule", "10", "H1", 40, 110, 80, 100, "capsule"),
    ("Demo Cough Relief", "Dextromethorphan", "Example Remedies", "100 ml", "Syrup", "1", "H", 0, 95, 68, 88, "syrup"),
    ("Demo ORS", "Oral rehydration salts", "Demo Labs", "21 g", "Powder", "1", "", 200, 22, 15, 20, "sachet"),
    ("Demo Skin Gel", "Clotrimazole", "Sample Pharma", "20 g", "Cream", "1", "", 18, 65, 45, 60, "tube"),
]
BLOCKS = [
    ("notice", "Weekly stock update", "The medicine list is checked and updated every week.", ""),
    ("notice", "Prescription required", "Bring a valid prescription for Schedule H, H1 and X medicines.", ""),
    ("notice", "Holiday timings", "On public holidays the store opens from 10 AM to 6 PM.", ""),
    ("notice", "Check expiry", "Please check the expiry date and bill before leaving the counter.", ""),
    ("service", "Home delivery", "Delivery of over-the-counter items near the store.", ""),
    ("service", "Blood pressure check", "Free blood pressure check at the counter.", ""),
    ("service", "Sugar test", "Quick blood sugar test in the morning hours.", ""),
    ("service", "Medicine counselling", "Our pharmacist explains how to take your medicines.", ""),
    ("section", "Health camp", "A free health check-up camp on the first Sunday of the month.", "gallery3"),
    ("section", "Cold storage", "Insulin and vaccines are kept at the recommended temperature.", "gallery4"),
    ("section", "Senior citizen help", "Priority counter for senior citizens.", "gallery2"),
    ("section", "Digital payments", "UPI, cards and cash are accepted.", "gallery1"),
    ("gallery", "Store front", "", "gallery1"), ("gallery", "Medicine counter", "", "gallery2"),
    ("gallery", "Consultation desk", "", "gallery3"), ("gallery", "Cold storage unit", "", "gallery4"),
    ("faq", "Do you sell medicines online?", "No. This website is for information only.", ""),
    ("faq", "Is a prescription needed?", "Yes, for Schedule H, H1 and X medicines.", ""),
    ("faq", "How often is stock updated?", "At least once every week.", ""),
    ("faq", "How can I check availability?", "Search the medicine list or call the store.", ""),
    ("faq", "Which payment modes are accepted?", "UPI, debit and credit cards, and cash.", ""),
]


def is_empty(db) -> bool:
    if any(db.one(f"SELECT COUNT(*) AS n FROM {t}")["n"] for t in CONTENT):
        return False
    return not db.one("SELECT key FROM settings WHERE key IN ('store_name', 'address', 'licence_holder', 'phone') "
                      "AND value <> '\"\"' LIMIT 1")


def _put(db, key, value):
    import json
    db.run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
           (key, json.dumps(value)))


def _image(db, name) -> int:
    return db.insert("files", {"mime": "image/jpeg", "data": (ASSETS / f"{name}.jpg").read_bytes()})


def load(db):
    now = st.now_iso()
    for key, value in PROFILE.items():
        _put(db, key, value)
    _put(db, "logo_id", _image(db, "logo"))
    _put(db, "hero_id", _image(db, "hero"))
    for i, (form, number, valid) in enumerate(LICENCES):
        db.insert("licences", {"form": form, "number": number, "valid_upto": valid, "sort": i})
    for i, (name, reg, qual, timing) in enumerate(PHARMACISTS):
        db.insert("pharmacists", {"name": name, "reg_no": reg, "qualification": qual, "timing": timing,
                                  "photo_id": _image(db, f"person{i + 1}"), "sort": i})
    for row in MEDICINES:
        raw = dict(zip(("name", "generic", "manufacturer", "strength", "form", "pack", "schedule", "qty",
                        "mrp", "ptr", "ptc"), row))
        m = stock.clean_row(raw)
        db.insert("medicines", {**m, "ukey": stock.ukey(m), "search": stock.search_text(m), "updated_at": now,
                                "image_id": _image(db, row[-1])})
    for i, (kind, title, text, picture) in enumerate(BLOCKS):
        db.insert("blocks", {"type": kind, "title": title, "body": text, "sort": i,
                             "image_id": _image(db, picture) if picture else None})
    _put(db, "stock_updated_at", now)
    _put(db, "demo_mode", True)


def clear(db):
    for table in (*CONTENT, "files"):
        db.run(f"DELETE FROM {table}")
    db.run("DELETE FROM settings WHERE key NOT IN ('demo_seeded', 'accent')")


def seed_if_empty(db):
    """Fill a brand-new database once. Clearing the demo never brings it back. DEMO_SEED=0 disables."""
    if os.environ.get("DEMO_SEED", "1") == "0":
        return
    claimed = db.one("INSERT INTO settings (key, value) VALUES ('demo_seeded', 'true') "
                     "ON CONFLICT (key) DO NOTHING RETURNING key")
    if claimed and is_empty(db):
        load(db)
    db.commit()
