import functools
import os
import secrets
import time

from flask import g, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

from .db import get_db

MIN_PASSWORD = 10
MAX_FAILS = 5
WINDOW = 15 * 60
_DUMMY = generate_password_hash("timing-equaliser")


def seed_admin(db) -> bool:
    """Create the first admin from env vars. Returns True once an admin exists."""
    if db.one("SELECT id FROM users LIMIT 1"):
        return True
    pw = os.environ.get("ADMIN_PASSWORD", "")
    if len(pw) < MIN_PASSWORD:
        return False
    db.run("INSERT INTO users (username, password_hash) VALUES (?, ?) ON CONFLICT (username) DO NOTHING",
           (os.environ.get("ADMIN_USERNAME", "admin").strip().lower(), generate_password_hash(pw)))
    db.commit()
    return True


def client_ip() -> str:
    if os.environ.get("VERCEL"):  # Vercel overwrites this header at its edge
        return request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    return request.remote_addr or ""


def err(msg, code=400):
    return jsonify(error=msg), code


def login(username: str, password: str):
    db = get_db()
    key, now = client_ip(), int(time.time())
    db.run("DELETE FROM login_attempts WHERE ts < ?", (now - WINDOW,))
    # Count first, then verify, so parallel guesses cannot all slip under the limit.
    db.run("INSERT INTO login_attempts (k, ts) VALUES (?, ?)", (key, now))
    db.commit()
    if db.one("SELECT COUNT(*) AS n FROM login_attempts WHERE k = ?", (key,))["n"] > MAX_FAILS:
        return err("Bahut zyada galat koshish. 15 minute baad try karein.", 429)
    user = db.one("SELECT * FROM users WHERE username = ?", (username.strip().lower(),))
    ok = check_password_hash(user["password_hash"] if user else _DUMMY, password)
    if not (user and ok):
        return err("Username ya password galat hai.", 401)
    db.run("DELETE FROM login_attempts WHERE k = ?", (key,))
    db.commit()
    start_session(user)
    return jsonify(ok=True, csrf=session["csrf"], username=user["username"])


def start_session(user):
    session.clear()
    session.permanent = True
    session.update(uid=user["id"], v=user["token_version"], csrf=secrets.token_urlsafe(24))


def current_user():
    if "uid" not in session:
        return None
    u = get_db().one("SELECT * FROM users WHERE id = ?", (session["uid"],))
    return u if u and u["token_version"] == session.get("v") else None


def admin_only(fn):
    @functools.wraps(fn)
    def wrapper(*a, **kw):
        user = current_user()
        if not user:
            return err("Login karein.", 401)
        if request.method not in ("GET", "HEAD") and not secrets.compare_digest(
                request.headers.get("X-CSRF-Token", "").encode(), session.get("csrf", "").encode()):
            return err("Session expire ho gaya, page refresh karein.", 403)
        g.user = user
        return fn(*a, **kw)
    return wrapper
