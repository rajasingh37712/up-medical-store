"""Appointment booking. Public routes answer 404 while the feature is switched off."""
import json
import re
import secrets
import time
from datetime import date, datetime, timedelta

from flask import Blueprint, Response, jsonify, request

from . import settings as st
from . import stock
from .auth import admin_only, client_ip, err
from .db import get_db
from .http import audit, body, integer, text

bp = Blueprint("booking", __name__)

STATUSES = ("pending", "confirmed", "completed", "cancelled", "no_show")
HOLDS_SLOT = ("pending", "confirmed", "completed", "no_show")
MOVES = {"pending": {"confirmed", "cancelled"},
         "confirmed": {"completed", "cancelled", "no_show", "pending"},
         "completed": {"confirmed"}, "no_show": {"confirmed"}, "cancelled": {"pending", "confirmed"}}
CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
MAX_UPCOMING = 3

WEEKDAY = {"open": True, "start": "10:00", "end": "18:00", "break_start": "13:00", "break_end": "14:00"}
DEFAULT_CONFIG = {
    "title": "Book an appointment", "note": "Please arrive 5 minutes before your time.",
    "slot_minutes": 30, "capacity": 1, "days_ahead": 14, "lead_minutes": 60, "cancel_hours": 2,
    "auto_confirm": False,
    "days": [dict(WEEKDAY) for _ in range(6)] + [{**WEEKDAY, "open": False}],  # Monday first
}
DEFAULT_SERVICES = [("Pharmacist counselling", "Understand how and when to take your medicines.", None),
                    ("Blood pressure check", "A quick reading taken at the counter.", None),
                    ("Blood sugar test", "Finger-prick sugar test. Come fasting if advised.", 50),
                    ("Medicine review", "Bring your prescriptions and medicines for a review.", None)]


# ---------- configuration ----------
def config() -> dict:
    row = get_db().one("SELECT value FROM settings WHERE key = 'appt_config'")
    return {**DEFAULT_CONFIG, **(json.loads(row["value"]) if row else {})}


def _clock(value, label):
    if not isinstance(value, str) or not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", value):
        raise st.Invalid(f"{label}: enter a valid time")
    return int(value[:2]) * 60 + int(value[3:])


def clean_config(data) -> dict:
    out = {"title": text(data, "title", 80, True, "Heading"), "note": text(data, "note", 300)}
    for key, low, high in (("slot_minutes", 5, 240), ("capacity", 1, 50), ("days_ahead", 1, 90),
                           ("lead_minutes", 0, 10080), ("cancel_hours", 0, 168)):
        out[key] = integer(data, key, DEFAULT_CONFIG[key], low, high)
    out["auto_confirm"] = data.get("auto_confirm") is True
    days = data.get("days")
    if not isinstance(days, list) or len(days) != 7 or not all(isinstance(d, dict) for d in days):
        raise st.Invalid("Weekly hours need all seven days")
    out["days"] = []
    for name, d in zip(("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"), days):
        day = {"open": d.get("open") is True}
        for key in ("start", "end", "break_start", "break_end"):
            day[key] = text(d, key, 5)
        if day["open"]:
            start, end = _clock(day["start"], name), _clock(day["end"], name)
            if end - start < out["slot_minutes"]:
                raise st.Invalid(f"{name}: closing time must be at least one slot after opening time")
            if day["break_start"] or day["break_end"]:
                a, b = _clock(day["break_start"], f"{name} break"), _clock(day["break_end"], f"{name} break")
                if not start <= a < b <= end:
                    raise st.Invalid(f"{name}: the break must be inside opening hours")
        out["days"].append(day)
    return out


def day_times(cfg, d: date) -> list[str]:
    day = cfg["days"][d.weekday()]
    if not day["open"]:
        return []
    start, end = _clock(day["start"], "start"), _clock(day["end"], "end")
    brk = (_clock(day["break_start"], "break"), _clock(day["break_end"], "break")) if day["break_start"] else None
    out, t, step = [], start, cfg["slot_minutes"]
    while t + step <= end:
        if brk and t < brk[1] and t + step > brk[0]:
            t = brk[1]
            continue
        out.append(f"{t // 60:02d}:{t % 60:02d}")
        t += step
    return out


def now() -> datetime:
    return datetime.now(st.IST)


def starts_at(d: str, t: str) -> datetime:
    return datetime.fromisoformat(f"{d}T{t}:00").replace(tzinfo=st.IST)


def parse_date(value) -> date:
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise st.Invalid("Choose a valid date")
    try:
        d = date.fromisoformat(value)
    except ValueError:
        raise st.Invalid("Choose a valid date")
    if not 2020 <= d.year <= 2100:
        raise st.Invalid("Choose a valid date")
    return d


def booked(db, first: str, last: str, skip_id=0) -> dict:
    marks = ",".join("?" * len(HOLDS_SLOT))
    rows = db.all(f"SELECT date, time, COUNT(*) AS n FROM appointments WHERE date >= ? AND date <= ? "
                  f"AND status IN ({marks}) AND id <> ? GROUP BY date, time", (first, last, *HOLDS_SLOT, skip_id))
    return {(r["date"], r["time"]): r["n"] for r in rows}


def closed_dates(db) -> dict:
    return {r["date"]: r["reason"] for r in db.all("SELECT date, reason FROM appt_closed")}


def free_slots(cfg, d: date, taken, closed, moment) -> list[dict]:
    """Slots a customer may book right now."""
    iso = d.isoformat()
    if iso in closed or not moment.date() <= d <= moment.date() + timedelta(days=cfg["days_ahead"]):
        return []
    earliest = moment + timedelta(minutes=cfg["lead_minutes"])
    return [{"time": t, "left": max(0, cfg["capacity"] - taken.get((iso, t), 0))}
            for t in day_times(cfg, d) if starts_at(iso, t) >= earliest]


def lock(db, *keys):
    """Serialise check-then-insert so two people cannot take the last slot."""
    db.commit()
    if db.pg:
        for key in keys:
            db.run("SELECT pg_advisory_xact_lock(hashtext(?))", (key,))
    else:
        db.run("BEGIN IMMEDIATE")


def phone_number(data) -> str:
    raw = text(data, "phone", 20, True, "Phone number")
    digits = re.sub(r"\D", "", raw)
    if not re.fullmatch(r"\+?[0-9 \-]+", raw) or not 10 <= len(digits) <= 13:
        raise st.Invalid("Enter a valid phone number with at least 10 digits")
    return digits[-10:]


def person_fields(data) -> dict:
    name = " ".join(text(data, "name", 80, True, "Name").split())
    if len(name) < 2:
        raise st.Invalid("Enter the full name")
    return {"name": name, "phone": phone_number(data), "age": integer(data, "age", None, 0, 120),
            "note": text(data, "note", 300)}


def get_service(db, data, active_only=True):
    sid = integer(data, "service_id", 0)
    row = db.one("SELECT * FROM appt_services WHERE id = ?", (sid,))
    if not row or (active_only and not row["active"]):
        raise st.Invalid("Choose a service")
    return row


def new_code(db) -> str:
    while True:
        code = "".join(secrets.choice(CODE_CHARS) for _ in range(8))
        if not db.one("SELECT id FROM appointments WHERE code = ?", (code,)):
            return code


def create(db, service, d, t, person, status, source) -> str:
    code, stamp = new_code(db), st.now_iso()
    db.insert("appointments", {"code": code, "service_id": service["id"], "service_name": service["name"],
                               "date": d, "time": t, **person, "status": status, "source": source,
                               "admin_note": "", "created_at": stamp, "updated_at": stamp})
    return code


def ensure_services(db):
    if not db.one("SELECT id FROM appt_services LIMIT 1"):
        for i, (name, description, price) in enumerate(DEFAULT_SERVICES):
            db.insert("appt_services", {"name": name, "description": description, "price": price, "sort": i})


# ---------- public ----------
def enabled() -> bool:
    return st.load()["appointments_enabled"]


def public_only(fn):
    def wrapper(*a, **kw):
        if not enabled():
            return err("Not Found", 404)
        if request.method != "GET" and request.headers.get("X-Requested-With") != "fetch":
            return err("Invalid request", 403)
        return fn(*a, **kw)
    wrapper.__name__ = fn.__name__
    return wrapper


def limited(bucket, most):
    db = get_db()
    key, stamp = f"{bucket}:{client_ip()}", int(time.time())
    db.run("DELETE FROM login_attempts WHERE ts < ?", (stamp - 900,))
    db.run("INSERT INTO login_attempts (k, ts) VALUES (?, ?)", (key, stamp))
    db.commit()
    return db.one("SELECT COUNT(*) AS n FROM login_attempts WHERE k = ?", (key,))["n"] > most


@bp.get("/api/public/booking")
@public_only
def info():
    db, cfg, moment = get_db(), config(), now()
    today = moment.date()
    taken = booked(db, today.isoformat(), (today + timedelta(days=cfg["days_ahead"])).isoformat())
    closed = closed_dates(db)
    days = []
    for i in range(cfg["days_ahead"] + 1):
        d = today + timedelta(days=i)
        days.append({"date": d.isoformat(), "free": sum(1 for s in free_slots(cfg, d, taken, closed, moment) if s["left"])})
    return jsonify(title=cfg["title"], note=cfg["note"], cancel_hours=cfg["cancel_hours"],
                   slot_minutes=cfg["slot_minutes"], days=days,
                   services=db.all("SELECT id, name, description, price FROM appt_services "
                                   "WHERE active = 1 ORDER BY sort, id"))


@bp.get("/api/public/booking/slots")
@public_only
def slots():
    db, cfg = get_db(), config()
    d = parse_date(request.args.get("date"))
    iso = d.isoformat()
    return jsonify(slots=free_slots(cfg, d, booked(db, iso, iso), closed_dates(db), now()))


@bp.post("/api/public/booking")
@public_only
def book():
    data = body()
    if data.get("website"):  # hidden field that only bots fill in
        return err("Invalid request")
    if data.get("consent") is not True:
        return err("Please agree to be contacted about this appointment")
    person = person_fields(data)
    d = parse_date(data.get("date"))
    iso, slot = d.isoformat(), text(data, "time", 5, True, "Time")
    db, cfg = get_db(), config()
    service = get_service(db, data)
    if limited("book", 6):
        return err("Too many booking attempts. Try again after 15 minutes.", 429)
    lock(db, f"appt:{iso}", f"phone:{person['phone']}")
    open_slot = next((s for s in free_slots(cfg, d, booked(db, iso, iso), closed_dates(db), now())
                      if s["time"] == slot), None)
    if not open_slot or not open_slot["left"]:
        db.rollback()
        return err("That time is no longer available. Please pick another.", 409)
    active = db.all("SELECT date, time FROM appointments WHERE phone = ? AND status IN ('pending','confirmed') "
                    "AND date >= ?", (person["phone"], now().date().isoformat()))
    upcoming = [a for a in active if starts_at(a["date"], a["time"]) > now()]
    if any(a["date"] == iso and a["time"] == slot for a in upcoming):
        db.rollback()
        return err("This phone number already has a booking at that time.", 409)
    if len(upcoming) >= MAX_UPCOMING:
        db.rollback()
        return err(f"This phone number already has {MAX_UPCOMING} upcoming bookings.", 409)
    status = "confirmed" if cfg["auto_confirm"] else "pending"
    code = create(db, service, iso, slot, person, status, "web")
    db.commit()
    return jsonify(code=code, status=status, date=iso, time=slot, service=service["name"], name=person["name"]), 201


def find_booking(data):
    code = text(data, "code", 12, True, "Booking code").upper().replace(" ", "")
    return get_db().one("SELECT * FROM appointments WHERE code = ? AND phone = ?", (code, phone_number(data)))


def public_view(a, cfg):
    cancellable = (a["status"] in ("pending", "confirmed")
                   and starts_at(a["date"], a["time"]) - now() >= timedelta(hours=cfg["cancel_hours"]))
    return {"code": a["code"], "name": a["name"], "service": a["service_name"], "date": a["date"],
            "time": a["time"], "status": a["status"], "can_cancel": cancellable}


@bp.post("/api/public/booking/<any(find,cancel):action>")
@public_only
def manage(action):
    data = body()
    if limited("find", 10):
        return err("Too many attempts. Try again after 15 minutes.", 429)
    row = find_booking(data)
    if not row:
        return err("No booking found for this code and phone number.", 404)
    cfg = config()
    if action == "cancel":
        if not public_view(row, cfg)["can_cancel"]:
            return err("This booking can no longer be cancelled online. Please call the store.", 409)
        db = get_db()
        db.run("UPDATE appointments SET status = 'cancelled', updated_at = ? WHERE id = ?", (st.now_iso(), row["id"]))
        db.commit()
        row["status"] = "cancelled"
    return jsonify(public_view(row, cfg))


# ---------- admin ----------
@bp.get("/api/admin/appointments/summary")
@admin_only
def summary():
    db, today = get_db(), now().date().isoformat()
    one = lambda sql, args=(): db.one(sql, args)["n"]
    return jsonify(
        enabled=enabled(),
        today=one("SELECT COUNT(*) AS n FROM appointments WHERE date = ? AND status IN ('pending','confirmed','completed')", (today,)),
        pending=one("SELECT COUNT(*) AS n FROM appointments WHERE status = 'pending' AND date >= ?", (today,)),
        upcoming=one("SELECT COUNT(*) AS n FROM appointments WHERE status IN ('pending','confirmed') AND date >= ?", (today,)),
        last_id=one("SELECT COALESCE(MAX(id), 0) AS n FROM appointments WHERE source = 'web'"))


@bp.route("/api/admin/appointments/config", methods=["GET", "PUT"])
@admin_only
def admin_config():
    if request.method == "PUT":
        cleaned = clean_config(body())
        st.put("appt_config", cleaned)
        audit("booking.settings")
        get_db().commit()
    return jsonify(config())


@bp.post("/api/admin/appointments/toggle")
@admin_only
def toggle():
    on = body().get("enabled") is True
    db = get_db()
    st.put("appointments_enabled", on)
    if on:
        ensure_services(db)
    audit("booking.on" if on else "booking.off")
    db.commit()
    return jsonify(enabled=on)


def filters():
    where, args = [], []
    for key, op in (("date", "="), ("from", ">="), ("to", "<=")):
        value = request.args.get(key)
        if value:
            where.append(f"date {op} ?")
            args.append(parse_date(value).isoformat())
    status = request.args.get("status", "")
    if status in STATUSES:
        where.append("status = ?")
        args.append(status)
    q = " ".join(request.args.get("q", "").replace("\x00", "").split())[:60]
    if q:
        esc = q.lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        where.append("(LOWER(name) LIKE ? ESCAPE '\\' OR phone LIKE ? ESCAPE '\\' OR LOWER(code) LIKE ? ESCAPE '\\')")
        args += [f"%{esc}%"] * 3
    return (" WHERE " + " AND ".join(where)) if where else "", args


@bp.get("/api/admin/appointments")
@admin_only
def listing():
    db = get_db()
    cond, args = filters()
    page = integer(request.args, "page", 1, 1, 100000)
    total = db.one(f"SELECT COUNT(*) AS n FROM appointments{cond}", args)["n"]
    order = "DESC" if request.args.get("order") == "desc" else "ASC"
    rows = db.all(f"SELECT * FROM appointments{cond} ORDER BY date {order}, time {order}, id LIMIT ? OFFSET ?",
                  [*args, 50, (page - 1) * 50])
    return jsonify(items=rows, total=total, page=page, pages=max(1, -(-total // 50)))


@bp.get("/api/admin/appointments/calendar")
@admin_only
def calendar():
    month = request.args.get("month", "")
    first = parse_date(month + "-01")
    last = (first + timedelta(days=32)).replace(day=1) - timedelta(days=1)
    db = get_db()
    rows = db.all("SELECT date, status, COUNT(*) AS n FROM appointments WHERE date >= ? AND date <= ? "
                  "GROUP BY date, status", (first.isoformat(), last.isoformat()))
    days = {}
    for r in rows:
        day = days.setdefault(r["date"], {"total": 0, "pending": 0})
        if r["status"] != "cancelled":
            day["total"] += r["n"]
        if r["status"] == "pending":
            day["pending"] += r["n"]
    return jsonify(days=days, closed=closed_dates(db))


@bp.get("/api/admin/appointments/slots")
@admin_only
def admin_slots():
    db, cfg = get_db(), config()
    d = parse_date(request.args.get("date"))
    iso = d.isoformat()
    taken = booked(db, iso, iso)
    return jsonify(closed=closed_dates(db).get(iso), capacity=cfg["capacity"],
                   slots=[{"time": t, "booked": taken.get((iso, t), 0)} for t in day_times(cfg, d)])


def check_room(db, cfg, iso, slot, override, skip_id=0):
    _clock(slot, "Time")
    if override:
        return None
    if iso in closed_dates(db):
        return "That date is marked closed"
    if slot not in day_times(cfg, date.fromisoformat(iso)):
        return "That time is outside the weekly hours"
    if booked(db, iso, iso, skip_id).get((iso, slot), 0) >= cfg["capacity"]:
        return "That slot is full"
    return None


@bp.post("/api/admin/appointments")
@admin_only
def admin_create():
    data = body()
    person, iso = person_fields(data), parse_date(data.get("date")).isoformat()
    slot = text(data, "time", 5, True, "Time")
    db = get_db()
    service = get_service(db, data, active_only=False)
    lock(db, f"appt:{iso}")
    problem = check_room(db, config(), iso, slot, data.get("override") is True)
    if problem:
        db.rollback()
        return err(problem + ". Tick 'Book anyway' to override.", 409)
    code = create(db, service, iso, slot, person, "confirmed", "admin")
    audit("booking.add", f"{code} {iso} {slot}")
    db.commit()
    return jsonify(code=code), 201


@bp.route("/api/admin/appointments/<int:aid>", methods=["PUT", "DELETE"])
@admin_only
def admin_update(aid):
    db = get_db()
    data = body() if request.method == "PUT" else {}
    first = db.one("SELECT date FROM appointments WHERE id = ?", (aid,))
    if not first:
        return err("Appointment not found", 404)
    target = parse_date(data["date"]).isoformat() if data.get("date") else first["date"]
    lock(db, f"appt:{target}")
    row = db.one("SELECT * FROM appointments WHERE id = ?", (aid,))
    if not row:
        db.rollback()
        return err("Appointment not found", 404)
    if request.method == "DELETE":
        db.run("DELETE FROM appointments WHERE id = ?", (aid,))
        audit("booking.delete", row["code"])
        db.commit()
        return jsonify(ok=True)
    changes = {}
    status = text(data, "status", 20)
    if status and status != row["status"]:
        if status not in MOVES[row["status"]]:
            db.rollback()
            return err(f"A {row['status'].replace('_', ' ')} appointment cannot become {status.replace('_', ' ')}", 409)
        if status in ("completed", "no_show") and date.fromisoformat(row["date"]) > now().date():
            db.rollback()
            return err("This appointment is in the future", 409)
        changes["status"] = status
    slot = text(data, "time", 5) or row["time"]
    moved = (target, slot) != (row["date"], row["time"])
    revived = row["status"] == "cancelled" and changes.get("status") in HOLDS_SLOT
    if moved or revived:
        problem = check_room(db, config(), target, slot, data.get("override") is True, skip_id=aid)
        if problem:
            db.rollback()
            return err(problem + ". Tick 'Book anyway' to override.", 409)
        changes.update(date=target, time=slot)
    if "admin_note" in data:
        changes["admin_note"] = text(data, "admin_note", 500)
    if changes:
        changes["updated_at"] = st.now_iso()
        db.run(f"UPDATE appointments SET {', '.join(k + ' = ?' for k in changes)} WHERE id = ?",
               [*changes.values(), aid])
        audit("booking.update", f"{row['code']} {changes.get('status', '')} {target} {slot}")
    db.commit()
    return jsonify(ok=True)


@bp.route("/api/admin/appointments/closed", methods=["GET", "POST"])
@admin_only
def closed():
    db = get_db()
    if request.method == "POST":
        data = body()
        first = parse_date(data.get("date"))
        last = parse_date(data["until"]) if data.get("until") else first
        if not 0 <= (last - first).days <= 60:
            return err("The end date must be on or after the start date, within 60 days")
        reason = text(data, "reason", 120)
        for i in range((last - first).days + 1):
            db.run("INSERT INTO appt_closed (date, reason) VALUES (?, ?) ON CONFLICT (date) DO UPDATE SET reason = excluded.reason",
                   ((first + timedelta(days=i)).isoformat(), reason))
        audit("booking.closed", f"{first} to {last}")
        db.commit()
    return jsonify(db.all("SELECT date, reason FROM appt_closed WHERE date >= ? ORDER BY date",
                          (now().date().isoformat(),)))


@bp.delete("/api/admin/appointments/closed/<day>")
@admin_only
def reopen(day):
    db = get_db()
    db.run("DELETE FROM appt_closed WHERE date = ?", (parse_date(day).isoformat(),))
    audit("booking.reopen", day)
    db.commit()
    return jsonify(ok=True)


@bp.get("/api/admin/appointments/export.csv")
@admin_only
def export():
    import csv
    import io
    cond, args = filters()
    cols = ["code", "date", "time", "service_name", "name", "phone", "age", "status", "source", "note", "admin_note", "created_at"]
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(cols)
    for r in get_db().all(f"SELECT * FROM appointments{cond} ORDER BY date, time, id", args):
        writer.writerow([stock.safe_cell(r[c]) for c in cols])
    return Response("\ufeff" + out.getvalue(), mimetype="text/csv",
                    headers={"Content-Disposition": "attachment; filename=appointments.csv"})


@bp.post("/api/admin/appointments/purge")
@admin_only
def purge():
    months = integer(body(), "months", 0, 1, 120)
    if not months:
        return err("Choose how many months to keep")
    cutoff = (now().date() - timedelta(days=30 * months)).isoformat()
    db = get_db()
    n = db.one("SELECT COUNT(*) AS n FROM appointments WHERE date < ?", (cutoff,))["n"]
    db.run("DELETE FROM appointments WHERE date < ?", (cutoff,))
    audit("booking.purge", f"{n} older than {cutoff}")
    db.commit()
    return jsonify(deleted=n)
