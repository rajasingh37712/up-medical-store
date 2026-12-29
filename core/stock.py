"""Stock file parsing (CSV / XLSX) and export. Only whitelisted columns are ever read."""
import csv
import io
import math
import re
import zipfile

MAX_ROWS = 10000
MAX_BYTES = 4 * 1024 * 1024  # Vercel request body limit is 4.5 MB
MAX_UNZIPPED = 40 * 1024 * 1024

# field: (export header, accepted header aliases)
COLUMNS = {
    "name": ("Brand Name", ["brand name", "medicine name", "name", "brand", "item name", "product name", "medicine"]),
    "generic": ("Generic Name", ["generic name", "generic", "salt", "composition"]),
    "manufacturer": ("Manufacturer", ["manufacturer", "company", "mfr", "mfg", "manufacturer name"]),
    "strength": ("Strength", ["strength", "power"]),
    "form": ("Form", ["form", "dosage form", "type"]),
    "pack": ("Pack", ["pack", "pack size", "packing"]),
    "schedule": ("Schedule", ["schedule", "drug schedule"]),
    "qty": ("Quantity", ["quantity", "qty", "stock", "closing stock"]),
    "mrp": ("MRP", ["mrp"]),
    "ptr": ("PTR", ["ptr", "price to retailer"]),
    "ptc": ("PTC", ["ptc", "price to consumer"]),
}
TEXT_LIMITS = {"name": 160, "generic": 200, "manufacturer": 160, "strength": 60, "form": 60, "pack": 60}
SCHEDULES = {"": "", "otc": "", "none": "", "g": "G", "h": "H", "h1": "H1", "x": "X"}
PRIVATE = re.compile(r"\b(patient|customer|doctor|prescription|prescriber|bill|invoice|mobile|phone|aadhaar|party)\b")


class BadFile(ValueError):
    pass


def norm(s) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[_().\-/]+", " ", str(s or "").lower())).strip()


def ukey(m: dict) -> str:
    return "|".join(norm_key(m.get(k, "")) for k in ("name", "strength", "form", "pack", "manufacturer"))


def norm_key(s: str) -> str:
    return " ".join(s.lower().split())


def search_text(m: dict) -> str:
    return norm_key(" ".join(m.get(k, "") for k in ("name", "generic", "manufacturer", "strength")))


def _number(v, label):
    if v is None or str(v).strip() == "":
        return None
    try:
        n = float(str(v).replace(",", "").replace("₹", "").strip())
    except ValueError:
        raise ValueError(f"{label} number nahi hai: {str(v)[:20]}")
    if not math.isfinite(n) or n < 0 or n > 1e9:
        raise ValueError(f"{label} galat hai: {str(v)[:20]}")
    return n


def clean_row(raw: dict) -> dict:
    """Validate one medicine. `raw` holds any subset of COLUMNS keys."""
    m = {}
    for key, limit in TEXT_LIMITS.items():
        v = raw.get(key)
        if isinstance(v, float) and v.is_integer():
            v = int(v)
        v = " ".join(str("" if v is None else v).split())
        if len(v) > limit:
            raise ValueError(f"{COLUMNS[key][0]} bahut lamba hai")
        m[key] = v
    if not m["name"]:
        raise ValueError("Brand/medicine name khali hai")
    sch = norm(raw.get("schedule")).replace("schedule", "").replace(" ", "")
    if sch not in SCHEDULES:
        raise ValueError(f"Schedule '{str(raw.get('schedule'))[:10]}' pehchana nahi (H, H1, X, G, OTC)")
    m["schedule"] = SCHEDULES[sch]
    for key in ("qty", "mrp", "ptr", "ptc"):
        m[key] = _number(raw.get(key), COLUMNS[key][0])
    m["in_stock"] = 0 if m["qty"] == 0 else 1
    return m


def _rows_from_file(filename: str, data: bytes):
    name = filename.lower()
    if name.endswith(".csv"):
        try:
            text = data.decode("utf-8-sig")
        except UnicodeDecodeError:
            text = data.decode("cp1252", errors="replace")
        yield from csv.reader(io.StringIO(text))
    elif name.endswith(".xlsx"):
        from openpyxl import load_workbook
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            if sum(i.file_size for i in z.infolist()) > MAX_UNZIPPED:
                raise BadFile("Excel file bahut badi hai")
        wb = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
        try:
            wb.worksheets[0].reset_dimensions()  # some exporters declare a wrong sheet size
            for row in wb.worksheets[0].iter_rows(values_only=True):
                yield list(row)
        finally:
            wb.close()
    else:
        raise BadFile("Sirf .csv ya .xlsx file upload karein")


def parse(filename: str, data: bytes):
    """Return (medicines, errors, combined_duplicates, ignored_columns)."""
    if len(data) > MAX_BYTES:
        raise BadFile("File 4 MB se badi hai")
    try:
        rows = _rows_from_file(filename, data)
        header = next(rows, None)
        if not header:
            raise BadFile("File khali hai")
        private = [str(h) for h in header if PRIVATE.search(norm(h))]
        if private:
            raise BadFile("Is file mein customer/bill/prescription wale columns hain (" +
                          ", ".join(private[:4]) + "). Unhe hata kar sirf stock upload karein.")
        lookup = {alias: field for field, (_, aliases) in COLUMNS.items() for alias in aliases}
        mapping, ignored = {}, []
        for i, h in enumerate(header):
            field = lookup.get(norm(h))
            if field and field not in mapping.values():
                mapping[i] = field
            elif norm(h):
                ignored.append(str(h)[:40])
        if "name" not in mapping.values():
            raise BadFile("'Brand Name' column nahi mila. Template download karke use karein.")
        found, errors, dups = {}, [], 0
        for line, row in enumerate(rows, start=2):
            if not any(str(c or "").strip() for c in row):
                continue
            if line > MAX_ROWS + 1:
                raise BadFile(f"Ek file mein max {MAX_ROWS} rows")
            try:
                raw = {f: row[i] for i, f in mapping.items() if i < len(row)}
                m = clean_row(raw)
                # Columns this row actually filled in; Merge only overwrites these.
                m["_given"] = {f for f, v in raw.items() if str("" if v is None else v).strip()}
            except ValueError as e:
                errors.append({"row": line, "error": str(e)})
                continue
            key = ukey(m)
            if key in found:  # several batches of one medicine: add quantities
                dups += 1
                old = found[key]
                m["_given"] |= old["_given"]
                if old["qty"] is not None or m["qty"] is not None:
                    m["qty"] = (old["qty"] or 0) + (m["qty"] or 0)
                    m["in_stock"] = 1 if m["qty"] > 0 else 0
            found[key] = m
    except BadFile:
        raise
    except Exception:
        raise BadFile("File padhi nahi ja saki. Sahi CSV/XLSX upload karein.")
    if not found and not errors:
        raise BadFile("File mein koi medicine row nahi hai")
    return list(found.values()), errors, dups, ignored


IDENTITY = ("name", "strength", "form", "pack", "manufacturer")


def resolve_merge(meds: list[dict], existing: list[dict]):
    """Overlay file rows on stored medicines without wiping fields the file left out."""
    by_key, by_name = {}, {}
    for row in existing:
        by_key[row["ukey"]] = row
        by_name.setdefault(norm_key(row["name"]), []).append(row)
    merged, errors, used = [], [], set()
    for m in meds:
        given = m["_given"]
        old = by_key.get(ukey(m))
        if not old:
            matches = [r for r in by_name.get(norm_key(m["name"]), [])
                       if all(norm_key(r[f]) == norm_key(m[f]) for f in IDENTITY if f in given)]
            if len(matches) > 1:
                errors.append({"row": m["name"], "error": "ek se zyada medicines match hui; strength, form, pack aur company bhi likhein"})
                continue
            old = matches[0] if matches else None
        if old:
            if old["id"] in used:
                errors.append({"row": m["name"], "error": "file ki do rows ek hi medicine se match hui"})
                continue
            used.add(old["id"])
            out = {k: old[k] for k in (*COLUMNS, "in_stock")}
            out.update({k: m[k] for k in given})
            if "qty" in given:
                out["in_stock"] = m["in_stock"]
            out["id"] = old["id"]
        else:
            out = {k: m[k] for k in (*COLUMNS, "in_stock")}
        merged.append(out)
    return merged, errors


def safe_cell(v):
    """Stop spreadsheet formula injection in exported files."""
    if isinstance(v, str) and v[:1] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + v
    return "" if v is None else v


def export(rows: list[dict], fmt: str) -> bytes:
    table = [[h for h, _ in COLUMNS.values()]]
    table += [[safe_cell(r.get(k)) for k in COLUMNS] for r in rows]
    if fmt == "xlsx":
        from openpyxl import Workbook
        wb = Workbook()
        ws = wb.active
        ws.title = "Stock"
        for r in table:
            ws.append(r)
        ws.freeze_panes = "A2"
        ws.column_dimensions["A"].width = ws.column_dimensions["B"].width = 30
        out = io.BytesIO()
        wb.save(out)
        return out.getvalue()
    buf = io.StringIO()
    csv.writer(buf).writerows(table)
    return ("\ufeff" + buf.getvalue()).encode()
