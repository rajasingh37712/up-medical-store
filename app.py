import io
import json
import math
import os
import re
import secrets
from datetime import date, timedelta
from pathlib import Path

from flask import Flask, Response, g, jsonify, request, send_from_directory, session
from werkzeug.exceptions import HTTPException
from werkzeug.security import check_password_hash, generate_password_hash

from core import auth, booking, demo, qr, stock
from core import settings as st
from core.auth import admin_only, err
from core.db import ConfigError, close_db, get_db
from core.http import audit, body, integer, text

ROOT = Path(__file__).parent
PRODUCTION = bool(os.environ.get("VERCEL"))

app = Flask(__name__, static_folder=None)
_secret = os.environ.get("SECRET_KEY", "")
if PRODUCTION and len(_secret) < 32:
    _secret = ""  # requests that need it are refused below
app.config.update(
    SECRET_KEY=_secret or secrets.token_hex(32),
    SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax", SESSION_COOKIE_SECURE=PRODUCTION,
    PERMANENT_SESSION_LIFETIME=timedelta(hours=8), MAX_CONTENT_LENGTH=stock.MAX_BYTES + 64 * 1024,
)
app.teardown_appcontext(close_db)
app.register_blueprint(booking.bp)

CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
       "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'")


@app.before_request
def guard():
    if PRODUCTION and not _secret and request.path.startswith("/api/"):
        return err("Server setup is incomplete: set SECRET_KEY (32+ characters).", 503)


@app.after_request
def headers(res):
    res.headers.setdefault("Content-Security-Policy", CSP)
    res.headers.setdefault("X-Content-Type-Options", "nosniff")
    res.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    res.headers.setdefault("X-Frame-Options", "DENY")
    if request.path.startswith("/api/admin"):
        res.headers["Cache-Control"] = "no-store"
    return res


@app.errorhandler(ConfigError)
def config_error(e):
    return err(f"Server setup is incomplete: {e}", 503)


@app.errorhandler(st.Invalid)
@app.errorhandler(stock.BadFile)
def invalid(e):
    return err(str(e))


@app.errorhandler(Exception)
def failure(e):
    if isinstance(e, HTTPException):
        msg = "The file is larger than 4 MB" if e.code == 413 else e.name
        return err(msg, e.code)
    app.logger.exception("unhandled error")
    return err("Server error. Please try again shortly.", 500)


# ---------- pages ----------
def page(name):
    res = send_from_directory(ROOT / "pages", name)
    res.headers["Cache-Control"] = "no-cache"
    return res


@app.get("/")
def home():
    return page("index.html")


@app.get("/admin")
def admin_page():
    return page("admin.html")


@app.get("/poster")
def poster_page():
    return page("poster.html")


@app.get("/assets/<path:name>")
def assets(name):  # local development; on Vercel the CDN serves public/
    return send_from_directory(ROOT / "public" / "assets", name)


# ---------- helpers ----------
def site_url(cfg):
    env = os.environ.get("SITE_URL") or os.environ.get("VERCEL_PROJECT_PRODUCTION_URL") or ""
    if env and not env.startswith("http"):
        env = "https://" + env
    return (cfg["site_url"] or env or request.host_url).rstrip("/")


def public_medicine(row, cfg):
    """Never send fields the store has not chosen (or is not required) to publish."""
    keys = ["id", "name", "generic", "manufacturer", "strength", "form", "pack", "schedule", "in_stock", "image_id"]
    if cfg["show_qty"]:
        keys.append("qty")
    if cfg["show_mrp"]:
        keys.append("mrp")
    if cfg["hospital_mode"]:
        keys += ["ptr", "ptc"]
    return {k: row[k] for k in keys}


def query_medicines(public):
    db = get_db()
    q = stock.norm_key(request.args.get("q", ""))[:80]
    try:
        pageno = min(max(int(request.args.get("page", 1)), 1), 100000)
    except ValueError:
        pageno = 1
    where, args = [], []
    for word in q.split()[:6]:
        esc = word.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        where.append("search LIKE ? ESCAPE '\\'")
        args.append(f"%{esc}%")
    flt = request.args.get("filter", "")
    if flt == "available":
        where.append("in_stock = 1")
    elif flt == "out":
        where.append("in_stock = 0")
    elif flt == "rx":
        where.append("schedule IN ('H', 'H1', 'X')")
    kind = stock.norm_key(request.args.get("form", "").replace("\x00", ""))[:60]
    if kind:
        where.append("LOWER(form) = ?")
        args.append(kind)
    cond = (" WHERE " + " AND ".join(where)) if where else ""
    size = 20 if public else 25
    total = db.one(f"SELECT COUNT(*) AS n FROM medicines{cond}", args)["n"]
    rows = db.all(f"SELECT * FROM medicines{cond} ORDER BY LOWER(name), id LIMIT ? OFFSET ?",
                  args + [size, (pageno - 1) * size])
    return rows, {"total": total, "page": pageno, "pages": max(1, math.ceil(total / size))}


# ---------- public API ----------
@app.get("/api/public/site")
def public_site():
    db = get_db()
    cfg = st.load()
    hidden = {"gstin", "site_url", "appointments_enabled", "appt_config"}
    extra = {"booking": {"title": booking.config()["title"]}} if cfg["appointments_enabled"] else {}
    age = st.age_days(cfg["stock_updated_at"])
    return jsonify(
        settings={k: v for k, v in cfg.items() if k not in hidden},
        licences=db.all("SELECT form, number, valid_upto FROM licences ORDER BY sort, id"),
        pharmacists=db.all("SELECT name, reg_no, qualification, timing, photo_id FROM pharmacists ORDER BY sort, id"),
        blocks=db.all("SELECT type, title, body, title_hi, body_hi, link, link_label, image_id "
                      "FROM blocks WHERE visible = 1 ORDER BY sort, id"),
        stock={"count": db.one("SELECT COUNT(*) AS n FROM medicines")["n"],
               "forms": [r["form"] for r in db.all("SELECT MIN(form) AS form FROM medicines WHERE form <> '' "
                                                   "GROUP BY LOWER(form) ORDER BY COUNT(*) DESC, MIN(form) LIMIT 10")]
               if cfg["show_stock"] else [],
               "updated_at": cfg["stock_updated_at"], "age_days": age,
               "stale": age is None or age > 7},
        url=site_url(cfg),
        **extra,
    )


@app.get("/api/public/medicines")
def public_medicines():
    cfg = st.load()
    if not cfg["show_stock"]:
        return jsonify(items=[], total=0, page=1, pages=1)
    rows, meta = query_medicines(public=True)
    return jsonify(items=[public_medicine(r, cfg) for r in rows], **meta)


@app.get("/api/public/qr.svg")
def qr_svg():
    res = Response(qr.svg(site_url(st.load())), mimetype="image/svg+xml")
    res.headers["Cache-Control"] = "no-cache"
    if request.args.get("download"):
        res.headers["Content-Disposition"] = "attachment; filename=store-qr.svg"
    return res


@app.get("/api/public/files/<int:fid>")
def public_file(fid):
    db = get_db()
    cfg = st.load()
    public = fid in (cfg["logo_id"], cfg["hero_id"]) or db.one(
        "SELECT 1 AS ok FROM pharmacists WHERE photo_id = ? UNION "
        "SELECT 1 AS ok FROM blocks WHERE image_id = ? AND visible = 1", (fid, fid))
    if not public and cfg["show_stock"]:
        public = db.one("SELECT 1 AS ok FROM medicines WHERE image_id = ?", (fid,))
    row = db.one("SELECT mime, data FROM files WHERE id = ?", (fid,))
    if not row or not (public or auth.current_user()):  # hidden content stays private
        return err("Not found", 404)
    res = Response(bytes(row["data"]), mimetype=row["mime"])
    res.headers["Cache-Control"] = "public, max-age=300" if public else "no-store"
    return res


@app.get("/api/health")
def health():
    get_db().one("SELECT 1 AS ok")
    return jsonify(ok=True)


# ---------- auth ----------
@app.post("/api/auth/login")
def login():
    # A custom header cannot be sent cross-site without CORS approval.
    if request.headers.get("X-Requested-With") != "fetch":
        return err("Invalid request", 403)
    data = body()
    db = get_db()
    if not db.one("SELECT id FROM users LIMIT 1"):
        return err("No admin account yet: set ADMIN_PASSWORD (10+ characters) and redeploy.", 503)
    return auth.login(text(data, "username", 80), str(data.get("password", ""))[:200])


@app.get("/api/auth/me")
def me():
    user = auth.current_user()
    if not user:
        return err("Please log in.", 401)
    return jsonify(username=user["username"], csrf=session["csrf"])


@app.post("/api/admin/logout")
@admin_only
def logout():
    db = get_db()
    # Bumping the version also kills any copied cookie.
    db.run("UPDATE users SET token_version = token_version + 1 WHERE id = ?", (g.user["id"],))
    db.commit()
    session.clear()
    return jsonify(ok=True)


@app.post("/api/admin/password")
@admin_only
def change_password():
    data = body()
    new = str(data.get("new", ""))
    if not check_password_hash(g.user["password_hash"], str(data.get("current", ""))[:200]):
        return err("Current password is wrong")
    if not auth.MIN_PASSWORD <= len(new) <= 200:
        return err(f"New password needs at least {auth.MIN_PASSWORD} characters")
    db = get_db()
    db.run("UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?",
           (generate_password_hash(new), g.user["id"]))
    audit("password.change")
    db.commit()
    auth.start_session(db.one("SELECT * FROM users WHERE id = ?", (g.user["id"],)))
    return jsonify(ok=True, csrf=session["csrf"])


# ---------- admin: overview & settings ----------
def checklist(cfg):
    db = get_db()
    count = lambda sql: db.one(sql)["n"]
    meds = count("SELECT COUNT(*) AS n FROM medicines")
    age = st.age_days(cfg["stock_updated_at"])
    forms = {r["form"] for r in db.all("SELECT form FROM licences")}
    items = [
        ("Registered store name", bool(cfg["store_name"]), "profile"),
        ("Licence holder name", bool(cfg["licence_holder"]), "profile"),
        ("Full shop address", bool(cfg["address"]), "profile"),
        ("Drug licence number (Form 20/21)", bool(forms), "licences"),
        ("Pharmacist name and registration number", count("SELECT COUNT(*) AS n FROM pharmacists") > 0, "pharmacists"),
        ("Pharmacist photo",
         count("SELECT COUNT(*) AS n FROM pharmacists WHERE photo_id IS NULL") == 0
         and count("SELECT COUNT(*) AS n FROM pharmacists") > 0, "pharmacists"),
        ("Medicine stock list", meds > 0 and cfg["show_stock"], "stock"),
        ("Stock updated in the last 7 days", age is not None and age <= 7, "stock"),
    ]
    if cfg["hospital_mode"]:
        missing = count("SELECT COUNT(*) AS n FROM medicines WHERE manufacturer = '' OR generic = '' "
                        "OR ptr IS NULL OR ptc IS NULL")
        items.append((f"Hospital: manufacturer, generic, PTR, PTC ({missing} medicines incomplete)",
                      meds > 0 and missing == 0, "stock"))
    return [{"label": a, "done": b, "tab": c} for a, b, c in items]


@app.get("/api/admin/overview")
@admin_only
def overview():
    db = get_db()
    cfg = st.load()
    return jsonify(
        checklist=checklist(cfg), url=site_url(cfg),
        stats=db.one("SELECT COUNT(*) AS total, COALESCE(SUM(in_stock), 0) AS available, "
                     "COALESCE(SUM(CASE WHEN schedule IN ('H','H1','X') THEN 1 ELSE 0 END), 0) AS rx FROM medicines"),
        updated_at=cfg["stock_updated_at"], age_days=st.age_days(cfg["stock_updated_at"]),
        audit=db.all("SELECT ts, actor, action, detail FROM audit ORDER BY id DESC LIMIT 25"),
    )


@app.get("/api/admin/settings")
@admin_only
def get_settings():
    return jsonify(st.load())


@app.put("/api/admin/settings")
@admin_only
def put_settings():
    data = body()
    unknown = set(data) - set(st.FIELDS)
    if unknown:
        return err("Unknown setting: " + ", ".join(sorted(unknown))[:100])
    cleaned = {k: st.clean(k, v) for k, v in data.items()}  # validate all before saving any
    for k in ("logo_id", "hero_id"):
        check_file(cleaned, k)
    for k, v in cleaned.items():
        st.put(k, v)
    if "logo_id" in cleaned or "hero_id" in cleaned:
        drop_unused_files()
    audit("settings.update", ", ".join(cleaned))
    get_db().commit()
    return jsonify(st.load())


# ---------- admin: licences, pharmacists, blocks ----------
def licence_fields(d):
    valid = text(d, "valid_upto", 10)
    if valid:
        try:
            date.fromisoformat(valid)
        except ValueError:
            raise st.Invalid("Valid-until date is not correct")
    return {"form": text(d, "form", 40, True, "Form"), "number": text(d, "number", 80, True, "Licence number"),
            "valid_upto": valid, "sort": integer(d, "sort")}


def check_file(d, key):
    if not d.get(key):
        return None
    fid = integer(d, key)
    if not get_db().one("SELECT id FROM files WHERE id = ?", (fid,)):
        raise st.Invalid("Image not found, please upload again")
    return fid


def pharmacist_fields(d):
    return {"name": text(d, "name", 120, True, "Name"), "reg_no": text(d, "reg_no", 80, True, "Registration number"),
            "qualification": text(d, "qualification", 80), "timing": text(d, "timing", 120),
            "photo_id": check_file(d, "photo_id"), "sort": integer(d, "sort")}


def block_fields(d):
    kind = text(d, "type", 20, True)
    if kind not in ("notice", "section", "service", "faq", "gallery"):
        raise st.Invalid("Invalid type")
    if kind == "gallery" and not d.get("image_id"):
        raise st.Invalid("A gallery entry needs a photo")
    visible = d.get("visible", True)
    return {"type": kind, "title": text(d, "title", 160, True, "Title"), "body": text(d, "body", 3000),
            "title_hi": text(d, "title_hi", 160), "body_hi": text(d, "body_hi", 3000),
            "link": st.check_url(text(d, "link", 500)), "link_label": text(d, "link_label", 60),
            "image_id": check_file(d, "image_id"), "sort": integer(d, "sort"),
            "visible": 1 if visible in (True, 1) else 0}


def service_fields(d):
    price = d.get("price")
    if price in (None, ""):
        price = None
    else:
        try:
            price = float(price)
        except (TypeError, ValueError):
            raise st.Invalid("Price must be a number")
        if not (math.isfinite(price) and 0 <= price <= 10**6):
            raise st.Invalid("Price is not valid")
    return {"name": text(d, "name", 80, True, "Service name"), "description": text(d, "description", 240),
            "price": price, "active": 1 if d.get("active", True) in (True, 1) else 0, "sort": integer(d, "sort")}


RESOURCES = {
    "appt_services": (service_fields, None),
    "licences": (licence_fields, None),
    "pharmacists": (pharmacist_fields, "photo_id"),
    "blocks": (block_fields, "image_id"),
}


def drop_unused_files():
    get_db().run("DELETE FROM files WHERE id NOT IN (SELECT photo_id FROM pharmacists WHERE photo_id IS NOT NULL "
                 "UNION SELECT image_id FROM blocks WHERE image_id IS NOT NULL "
                 "UNION SELECT image_id FROM medicines WHERE image_id IS NOT NULL "
                 "UNION SELECT CAST(value AS INTEGER) FROM settings "
                 "WHERE key IN ('logo_id', 'hero_id') AND value <> 'null')")


@app.route("/api/admin/<any(licences,pharmacists,blocks,appt_services):res>", methods=["GET", "POST"])
@admin_only
def collection(res):
    db = get_db()
    if request.method == "GET":
        return jsonify(db.all(f"SELECT * FROM {res} ORDER BY sort, id"))
    data = RESOURCES[res][0](body())
    new_id = db.insert(res, data)
    audit(f"{res}.add", data.get("title") or data.get("name") or data.get("number"))
    db.commit()
    return jsonify(id=new_id), 201


@app.route("/api/admin/<any(licences,pharmacists,blocks,appt_services):res>/<int:rid>", methods=["PUT", "DELETE"])
@admin_only
def item(res, rid):
    db = get_db()
    if not db.one(f"SELECT id FROM {res} WHERE id = ?", (rid,)):
        return err("Record not found", 404)
    if request.method == "DELETE":
        db.run(f"DELETE FROM {res} WHERE id = ?", (rid,))
    else:
        data = RESOURCES[res][0](body())
        sets = ", ".join(f"{k} = ?" for k in data)
        db.run(f"UPDATE {res} SET {sets} WHERE id = ?", [*data.values(), rid])
    drop_unused_files()
    audit(f"{res}.{request.method.lower()}", f"id {rid}")
    db.commit()
    return jsonify(ok=True)


@app.post("/api/admin/upload-image")
@admin_only
def upload_image():
    f = request.files.get("file")
    data = f.read(600 * 1024 + 1) if f else b""
    if len(data) > 600 * 1024:
        return err("The image is larger than 600 KB")
    if data.startswith(b"\xff\xd8\xff"):
        mime = "image/jpeg"
    elif data.startswith(b"\x89PNG\r\n\x1a\n"):
        mime = "image/png"
    elif data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        mime = "image/webp"
    else:
        return err("Only JPG, PNG or WEBP images")
    db = get_db()
    fid = db.insert("files", {"mime": mime, "data": data})
    db.commit()
    return jsonify(id=fid), 201


# ---------- admin: medicines ----------
INSERT_COLS = ["ukey", "name", "generic", "manufacturer", "strength", "form", "pack", "schedule", "qty",
               "in_stock", "mrp", "ptr", "ptc", "search", "updated_at"]
UPSERT = (f"INSERT INTO medicines ({', '.join(INSERT_COLS)}) VALUES ({', '.join('?' * len(INSERT_COLS))}) "
          "ON CONFLICT (ukey) DO UPDATE SET " + ", ".join(f"{c} = excluded.{c}" for c in INSERT_COLS[1:]))


def record(m, now):
    full = {**m, "ukey": stock.ukey(m), "search": stock.search_text(m), "updated_at": now}
    return [full[c] for c in INSERT_COLS]


@app.get("/api/admin/medicines")
@admin_only
def admin_medicines():
    rows, meta = query_medicines(public=False)
    return jsonify(items=rows, **meta)


@app.post("/api/admin/medicines")
@app.put("/api/admin/medicines/<int:mid>")
@admin_only
def save_medicine(mid=None):
    data = body()
    try:
        m = stock.clean_row(data)
    except ValueError as e:
        return err(str(e))
    db = get_db()
    if mid and not db.one("SELECT id FROM medicines WHERE id = ?", (mid,)):
        return err("Medicine not found", 404)
    clash = db.one("SELECT id FROM medicines WHERE ukey = ?", (stock.ukey(m),))
    if clash and clash["id"] != mid:
        return err("This medicine (same name, strength, form, pack and company) already exists", 409)
    values = record(m, st.now_iso())
    if mid:
        db.run(f"UPDATE medicines SET {', '.join(c + ' = ?' for c in INSERT_COLS)} WHERE id = ?", [*values, mid])
    else:
        db.run(UPSERT, values)
    if "image_id" in data:
        db.run("UPDATE medicines SET image_id = ? WHERE ukey = ?", (check_file(data, "image_id"), stock.ukey(m)))
        drop_unused_files()
    audit("medicine.save", m["name"])
    db.commit()
    return jsonify(ok=True)


@app.delete("/api/admin/medicines/<int:mid>")
@admin_only
def delete_medicine(mid):
    db = get_db()
    row = db.one("SELECT name FROM medicines WHERE id = ?", (mid,))
    if not row:
        return err("Medicine not found", 404)
    db.run("DELETE FROM medicines WHERE id = ?", (mid,))
    drop_unused_files()
    audit("medicine.delete", row["name"])
    db.commit()
    return jsonify(ok=True)


@app.post("/api/admin/stock/import")
@admin_only
def import_stock():
    f = request.files.get("file")
    if not f or not f.filename:
        return err("Choose a file")
    mode = request.form.get("mode", "replace")
    if mode not in ("replace", "merge"):
        return err("Invalid mode")
    meds, errors, dups, ignored = stock.parse(f.filename, f.read())
    db = get_db()
    if mode == "merge":
        meds, clashes = stock.resolve_merge(meds, db.all("SELECT * FROM medicines"))
        errors += clashes
    else:
        meds = [{k: v for k, v in m.items() if k != "_given"} for m in meds]
    report = {"valid": len(meds), "errors": errors[:50], "error_count": len(errors), "combined": dups,
              "ignored": ignored[:20], "sample": meds[:8], "committed": False}
    if request.form.get("commit") != "1":
        return jsonify(report)
    if errors and mode == "replace":
        return err(f"{len(errors)} rows have errors. Fix them before 'Replace', or choose 'Merge'.")
    if not meds:
        return err("No valid rows found")
    now = st.now_iso()
    photos = []
    if mode == "replace":
        photos = [(r["image_id"], r["ukey"]) for r in
                  db.all("SELECT ukey, image_id FROM medicines WHERE image_id IS NOT NULL")]
        db.run("DELETE FROM medicines")
    updates = [[*record(m, now), m["id"]] for m in meds if m.get("id")]
    if updates:
        db.many(f"UPDATE medicines SET {', '.join(c + ' = ?' for c in INSERT_COLS)} WHERE id = ?", updates)
    db.many(UPSERT, [record(m, now) for m in meds if not m.get("id")])
    if photos:  # a weekly upload must not lose medicine photos
        db.many("UPDATE medicines SET image_id = ? WHERE ukey = ?", photos)
        drop_unused_files()
    if mode == "replace":
        st.put("stock_updated_at", now)  # only a full list counts as the weekly update
    audit(f"stock.{mode}", f"{len(meds)} medicines from {f.filename[:80]}")
    db.commit()
    return jsonify({**report, "committed": True})


@app.post("/api/admin/stock/confirm")
@admin_only
def confirm_stock():
    db = get_db()
    if not db.one("SELECT id FROM medicines LIMIT 1"):
        return err("The stock list is empty")
    st.put("stock_updated_at", st.now_iso())
    audit("stock.confirm", "Poori list check karke confirm ki")
    db.commit()
    return jsonify(ok=True)


@app.get("/api/admin/stock/<any(export,template):what>.<any(csv,xlsx):fmt>")
@admin_only
def download_stock(what, fmt):
    if what == "export":
        rows = get_db().all("SELECT * FROM medicines ORDER BY LOWER(name), id")
    else:
        rows = [{"name": "EXAMPLE - delete this row", "generic": "Paracetamol", "manufacturer": "Company name",
                 "strength": "500 mg", "form": "Tablet", "pack": "10", "schedule": "OTC", "qty": 100,
                 "mrp": 20, "ptr": 14, "ptc": 18}]
    mime = "text/csv" if fmt == "csv" else "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    return Response(stock.export(rows, fmt), mimetype=mime,
                    headers={"Content-Disposition": f"attachment; filename=stock-{what}.{fmt}"})


@app.post("/api/admin/content/<any(demo,clear):action>")
@admin_only
def content(action):
    db = get_db()
    if action == "demo":
        if not demo.is_empty(db):
            return err("Demo data can only be loaded into an empty website. Clear all content first.", 409)
        demo.load(db)
    else:
        if body().get("confirm") != "CLEAR":
            return err("Confirmation missing")
        demo.clear(db)
    audit(f"content.{action}")
    db.commit()
    return jsonify(ok=True)


@app.get("/api/admin/backup.json")
@admin_only
def backup():
    db = get_db()
    data = {t: db.all(f"SELECT * FROM {t}") for t in ("licences", "pharmacists", "blocks", "medicines", "appt_services", "appointments",
                                               "appt_closed", "audit")}
    data["settings"] = st.load()
    data["files"] = [{"id": r["id"], "mime": r["mime"], "base64": __import__("base64").b64encode(bytes(r["data"])).decode()}
                     for r in db.all("SELECT * FROM files")]
    out = json.dumps(data, ensure_ascii=False)
    # Streamed in chunks: Vercel caps buffered responses at 4.5 MB.
    chunks = (out[i:i + 65536] for i in range(0, len(out), 65536))
    return Response(chunks, mimetype="application/json",
                    headers={"Content-Disposition": f"attachment; filename=backup-{date.today()}.json"})


if __name__ == "__main__":
    app.run(port=int(os.environ.get("PORT", 5000)))
