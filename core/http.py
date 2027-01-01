"""Request helpers shared by the route modules."""
from flask import g, request

from . import settings as st
from .db import get_db


def body() -> dict:
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise st.Invalid("Invalid request")
    return data


def text(data, key, limit=200, required=False, label=None):
    v = data.get(key, "")
    if v is None:
        v = ""
    if not isinstance(v, str):
        raise st.Invalid(f"{label or key}: must be text")
    v = v.replace("\x00", "").strip()
    if required and not v:
        raise st.Invalid(f"{label or key} is required")
    if len(v) > limit:
        raise st.Invalid(f"{label or key} is too long")
    return v


def integer(data, key, default=0, low=-10**6, high=10**9):
    v = data.get(key)
    if v in (None, ""):
        return default
    try:
        v = int(v)
    except (TypeError, ValueError, OverflowError):
        raise st.Invalid(f"{key}: must be a number")
    if not low <= v <= high:
        raise st.Invalid(f"{key}: must be between {low} and {high}")
    return v


def audit(action, detail=""):
    get_db().insert("audit", {"ts": st.now_iso(), "actor": g.user["username"],
                              "action": action, "detail": str(detail)[:300]})
