"""Run with SQLite by default. Set TEST_DATABASE_URL to test on PostgreSQL (the DB gets wiped)."""
import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

PASSWORD = "test-password-123"


@pytest.fixture
def app(tmp_path, monkeypatch):
    dsn = os.environ.get("TEST_DATABASE_URL") or f"sqlite:///{tmp_path / 't.db'}"
    monkeypatch.setenv("DATABASE_URL", dsn)
    monkeypatch.setenv("ADMIN_PASSWORD", PASSWORD)
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.setenv("DEMO_SEED", "0")
    from app import app as flask_app
    from core import db
    if dsn.startswith("postgres"):
        d = db.DB(dsn)
        for t in ("settings", "users", "login_attempts", "medicines", "licences", "pharmacists", "blocks", "files", "audit", "appointments", "appt_services", "appt_closed"):
            d.run(f"DROP TABLE IF EXISTS {t}")
        d.commit()
        d.close()
    db._ready.clear()
    flask_app.config["TESTING"] = True
    return flask_app


@pytest.fixture
def client(app):
    return app.test_client()


@pytest.fixture
def admin(app):
    c = app.test_client()
    r = c.post("/api/auth/login", json={"username": "admin", "password": PASSWORD}, headers={"X-Requested-With": "fetch"})
    assert r.status_code == 200, r.json
    c.environ_base["HTTP_X_CSRF_TOKEN"] = r.json["csrf"]
    return c
