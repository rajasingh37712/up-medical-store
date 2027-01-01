"""Small DB layer: PostgreSQL in production, SQLite for local development."""
import os
import sqlite3
import threading

from flask import g

_ready: set[str] = set()
_lock = threading.Lock()

TABLES = [
    "CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
    """CREATE TABLE IF NOT EXISTS users (id {pk}, username TEXT NOT NULL UNIQUE,
       password_hash TEXT NOT NULL, token_version INTEGER NOT NULL DEFAULT 1)""",
    "CREATE TABLE IF NOT EXISTS login_attempts (k TEXT NOT NULL, ts BIGINT NOT NULL)",
    "CREATE INDEX IF NOT EXISTS ix_attempts ON login_attempts (k, ts)",
    """CREATE TABLE IF NOT EXISTS medicines (id {pk}, ukey TEXT NOT NULL UNIQUE,
       name TEXT NOT NULL, generic TEXT NOT NULL DEFAULT '', manufacturer TEXT NOT NULL DEFAULT '',
       strength TEXT NOT NULL DEFAULT '', form TEXT NOT NULL DEFAULT '', pack TEXT NOT NULL DEFAULT '',
       schedule TEXT NOT NULL DEFAULT '', qty DOUBLE PRECISION, in_stock INTEGER NOT NULL DEFAULT 1,
       mrp DOUBLE PRECISION, ptr DOUBLE PRECISION, ptc DOUBLE PRECISION,
       search TEXT NOT NULL, updated_at TEXT NOT NULL)""",
    "CREATE INDEX IF NOT EXISTS ix_med_name ON medicines (name, id)",
    """CREATE TABLE IF NOT EXISTS licences (id {pk}, form TEXT NOT NULL, number TEXT NOT NULL,
       valid_upto TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0)""",
    """CREATE TABLE IF NOT EXISTS pharmacists (id {pk}, name TEXT NOT NULL, reg_no TEXT NOT NULL,
       qualification TEXT NOT NULL DEFAULT '', timing TEXT NOT NULL DEFAULT '',
       photo_id INTEGER, sort INTEGER NOT NULL DEFAULT 0)""",
    """CREATE TABLE IF NOT EXISTS blocks (id {pk}, type TEXT NOT NULL, title TEXT NOT NULL,
       body TEXT NOT NULL DEFAULT '', title_hi TEXT NOT NULL DEFAULT '', body_hi TEXT NOT NULL DEFAULT '',
       link TEXT NOT NULL DEFAULT '', link_label TEXT NOT NULL DEFAULT '', image_id INTEGER,
       sort INTEGER NOT NULL DEFAULT 0, visible INTEGER NOT NULL DEFAULT 1)""",
    """CREATE TABLE IF NOT EXISTS appt_services (id {pk}, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
       price DOUBLE PRECISION, active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0)""",
    """CREATE TABLE IF NOT EXISTS appointments (id {pk}, code TEXT NOT NULL UNIQUE, service_id INTEGER NOT NULL,
       service_name TEXT NOT NULL, date TEXT NOT NULL, time TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL,
       age INTEGER, note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL, source TEXT NOT NULL,
       admin_note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)""",
    "CREATE INDEX IF NOT EXISTS ix_appt_slot ON appointments (date, time)",
    "CREATE INDEX IF NOT EXISTS ix_appt_phone ON appointments (phone)",
    "CREATE TABLE IF NOT EXISTS appt_closed (date TEXT PRIMARY KEY, reason TEXT NOT NULL DEFAULT '')",
    "CREATE TABLE IF NOT EXISTS files (id {pk}, mime TEXT NOT NULL, data {blob} NOT NULL)",
    "CREATE TABLE IF NOT EXISTS audit (id {pk}, ts TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL)",
]


class ConfigError(RuntimeError):
    pass


def url() -> str:
    u = os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL") or ""
    if not u:
        if os.environ.get("VERCEL"):
            raise ConfigError("DATABASE_URL is not set")
        u = "sqlite:///local.db"
    return u


class DB:
    def __init__(self, dsn: str):
        self.pg = dsn.startswith(("postgres://", "postgresql://"))
        if self.pg:
            import psycopg
            from psycopg.rows import dict_row
            # prepare_threshold=None keeps pooled (PgBouncer) connections working
            self.con = psycopg.connect(dsn, row_factory=dict_row, prepare_threshold=None,
                                       connect_timeout=10)
        else:
            self.con = sqlite3.connect(dsn.removeprefix("sqlite:///"), timeout=10)
            self.con.row_factory = sqlite3.Row

    def run(self, sql: str, args=()):
        if self.pg:
            sql = sql.replace("?", "%s")
        return self.con.execute(sql, tuple(args))

    def many(self, sql: str, rows):
        cur = self.con.cursor()
        cur.executemany(sql.replace("?", "%s") if self.pg else sql, rows)

    def all(self, sql, args=()):
        return [dict(r) for r in self.run(sql, args).fetchall()]

    def one(self, sql, args=()):
        r = self.run(sql, args).fetchone()
        return dict(r) if r else None

    def insert(self, table: str, data: dict) -> int:
        cols = ", ".join(data)
        marks = ", ".join("?" * len(data))
        return self.one(f"INSERT INTO {table} ({cols}) VALUES ({marks}) RETURNING id",
                        data.values())["id"]

    def commit(self):
        self.con.commit()

    def rollback(self):
        self.con.rollback()

    def close(self):
        self.con.close()

    def migrate(self):
        if self.pg:
            self.run("SELECT pg_advisory_xact_lock(727274)")
        repl = ({"pk": "SERIAL PRIMARY KEY", "blob": "BYTEA"} if self.pg
                else {"pk": "INTEGER PRIMARY KEY AUTOINCREMENT", "blob": "BLOB"})
        for stmt in TABLES:
            self.run(stmt.format(**repl))
        # Columns added after the first release
        if self.pg:
            self.run("ALTER TABLE medicines ADD COLUMN IF NOT EXISTS image_id INTEGER")
        elif "image_id" not in [r["name"] for r in self.all("PRAGMA table_info(medicines)")]:
            self.run("ALTER TABLE medicines ADD COLUMN image_id INTEGER")
        self.commit()


def get_db() -> DB:
    if "db" not in g:
        dsn = url()
        db = DB(dsn)
        if dsn not in _ready:
            with _lock:
                if dsn not in _ready:
                    db.migrate()
                    from .demo import seed_if_empty
                    seed_if_empty(db)
                    from .demo import refresh_art
                    refresh_art(db)
                    from .auth import seed_admin
                    if seed_admin(db):
                        _ready.add(dsn)
        g.db = db
    return g.db


def close_db(exc=None):
    db = g.pop("db", None)
    if db:
        if exc:
            db.rollback()
        db.close()
