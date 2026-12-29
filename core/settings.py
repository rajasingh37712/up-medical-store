import json
import re
from datetime import datetime, timedelta, timezone

from .db import get_db

IST = timezone(timedelta(hours=5, minutes=30))

# key: (type, default, max length)
FIELDS = {
    "store_name": ("str", "", 120), "store_name_hi": ("str", "", 120),
    "tagline": ("str", "Aapki sehat, hamari zimmedari", 160),
    "tagline_hi": ("str", "आपकी सेहत, हमारी ज़िम्मेदारी", 160),
    "licence_holder": ("str", "", 120), "address": ("str", "", 400),
    "phone": ("phone", "", 20), "whatsapp": ("phone", "", 20), "email": ("email", "", 120),
    "map_url": ("url", "", 500), "hours": ("text", "", 500), "gstin": ("str", "", 20),
    "site_url": ("url", "", 200), "complaint_url": ("url", "", 500),
    "accent": ("color", "#0f9d8a", 7),
    "hospital_mode": ("bool", False, 0), "show_qty": ("bool", False, 0),
    "show_mrp": ("bool", True, 0), "show_manas": ("bool", True, 0),
    "show_cctv": ("bool", False, 0), "show_stock": ("bool", True, 0),
}
LABELS = {"phone": "Phone", "whatsapp": "WhatsApp", "email": "Email", "map_url": "Map link",
          "site_url": "Website address", "complaint_url": "Complaint link", "accent": "Theme colour"}


class Invalid(ValueError):
    pass


def check_url(v: str, label="Link") -> str:
    if v and not re.match(r"^https?://[^\s<>\"']+$", v, re.I):
        raise Invalid(f"{label} http:// ya https:// se shuru hona chahiye")
    return v


def clean(key, value):
    kind, default, limit = FIELDS[key]
    if kind == "bool":
        if not isinstance(value, bool):
            raise Invalid(f"{key}: true/false chahiye")
        return value
    if not isinstance(value, str):
        raise Invalid(f"{key}: text chahiye")
    v = value.strip()
    if len(v) > limit:
        raise Invalid(f"{LABELS.get(key, key)} {limit} characters se lamba hai")
    label = LABELS.get(key, key)
    if kind == "url":
        check_url(v, label)
    if kind == "phone" and v and not re.match(r"^\+?[0-9 \-]{7,18}$", v):
        raise Invalid(f"{label} number sahi nahi hai")
    if kind == "email" and v and not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", v):
        raise Invalid("Email sahi nahi hai")
    if kind == "color" and not re.match(r"^#[0-9a-fA-F]{6}$", v):
        raise Invalid("Theme colour #rrggbb format mein hona chahiye")
    return v


def load() -> dict:
    out = {k: d for k, (_, d, _) in FIELDS.items()}
    out["stock_updated_at"] = ""
    for row in get_db().all("SELECT key, value FROM settings"):
        out[row["key"]] = json.loads(row["value"])
    return out


def put(key, value):
    get_db().run("INSERT INTO settings (key, value) VALUES (?, ?) "
                 "ON CONFLICT (key) DO UPDATE SET value = excluded.value", (key, json.dumps(value)))


def now_iso() -> str:
    return datetime.now(IST).replace(microsecond=0).isoformat()


def age_days(iso: str):
    if not iso:
        return None
    return (datetime.now(IST).date() - datetime.fromisoformat(iso).astimezone(IST).date()).days
