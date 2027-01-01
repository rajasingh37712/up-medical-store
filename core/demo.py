"""Sample content for previewing the site. Everything here is fictional and clearly labelled DEMO."""
import os
from pathlib import Path

from . import settings as st
from . import stock

ASSETS = Path(__file__).parent / "demo_assets"
CONTENT = ("medicines", "licences", "pharmacists", "blocks")

# sha256 of pictures shipped earlier: {hash: name}
OLD_ART = {
    "bcf480e4a846affcc632572f20c465e1b52fd9298a2a4772aa2fa2b3b9511fcf": "capsule",
    "51d9c67373590763ed5ce21ef0a16e049300dbf734598428697e3e4eb40bc0c0": "gallery1",
    "f8fe38d0de29063520d1ea8a78ed7f2d79921a6ed088d50dd153b8877a64c89e": "gallery2",
    "1cce9d1e66dde45a264fa81a862dc1dfadf7ebb2d2111a5c161e499ff78d6110": "gallery3",
    "6d4b7af84d8129ea66c0a0fad75b1fd2b9f36e4950525578fb9a9cbdf84a6f7f": "gallery4",
    "844105d65c8aa1b6153bd0c7ebc4c4f5bbb6070956588ccd56e5a54617ec3fcd": "hero",
    "fc63b904c3a19e12a344553960f29ba17de5927ad5a39d142ac600275c08b53a": "logo",
    "1ee83137792aa13e391af233d71898d75fa2f8c0daa5e4fdc187b8b80320ad5b": "person1",
    "877a46d2e567ae0a92e4bc63beb45f2e0d5488bbbcf50e301c3ec3a957fefae5": "person2",
    "8821c21c77c70829c437045d96b187322b20c365825797be83ae37f8b6f8574d": "person3",
    "7b410bebe107a1fe54a99d526afb0d61aeef54e38e08a252d7db3a1a580f5e35": "person4",
    "327a8cb666378430af6c5c2960d53876a871b2fa41980cf33fa6071a2f71e65d": "sachet",
    "1fade2ce6d06dce10e5c8aba4b4ef216d9f3322085f376b19d8e33a93c1b54aa": "syrup",
    "5b7df5d93e5fe772181222c35869f294668c3f2cecdecd170964ac00ae332823": "tablet",
    "63a0ca6166c63b0c17d67859b7bdca73e6465362c29362da277e9c3becdd1c03": "tube",
}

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
    # Appointments and booking settings are real customer records, so they stay.
    for table in (*CONTENT, "files"):
        db.run(f"DELETE FROM {table}")
    db.run("DELETE FROM settings WHERE key NOT IN ('demo_seeded', 'accent', 'appointments_enabled', 'appt_config', 'art_version')")


def seed_if_empty(db):
    """Fill a brand-new database once. Clearing the demo never brings it back. DEMO_SEED=0 disables."""
    if os.environ.get("DEMO_SEED", "1") == "0":
        return
    claimed = db.one("INSERT INTO settings (key, value) VALUES ('demo_seeded', 'true') "
                     "ON CONFLICT (key) DO NOTHING RETURNING key")
    if claimed and is_empty(db):
        load(db)
    db.commit()


def refresh_art(db):
    """Swap earlier demo pictures for the current ones. Uploaded pictures never match, so they are kept."""
    import hashlib
    done = db.one("SELECT value FROM settings WHERE key = 'art_version'")
    if done and done["value"] == "2":
        return
    for row in db.all("SELECT id FROM files"):
        data = db.one("SELECT data FROM files WHERE id = ?", (row["id"],))["data"]
        name = OLD_ART.get(hashlib.sha256(bytes(data)).hexdigest())
        if name:
            db.run("UPDATE files SET data = ? WHERE id = ?", ((ASSETS / f"{name}.jpg").read_bytes(), row["id"]))
    _put(db, "art_version", 2)
    db.commit()
