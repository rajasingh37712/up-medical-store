import io

from conftest import PASSWORD

CSV = ("Brand Name,Generic Name,Manufacturer,Strength,Schedule,Quantity,MRP,PTR,PTC\n"
       "Calpol,Paracetamol,GSK,500 mg,OTC,40,30.5,20,28\n"
       "Azee,Azithromycin,Cipla,500 mg,H1,0,120,80,110\n"
       "Calpol,Paracetamol,GSK,500 mg,OTC,10,30.5,20,28\n")
HDR = {"X-Requested-With": "fetch"}


def upload(c, text=CSV, mode="replace", commit="1", name="s.csv"):
    data = text if isinstance(text, bytes) else text.encode()
    return c.post("/api/admin/stock/import", data={"file": (io.BytesIO(data), name), "mode": mode, "commit": commit},
                  content_type="multipart/form-data")


def test_pages_and_security_headers(client):
    for url in ("/", "/admin", "/poster", "/assets/site.js", "/api/health", "/api/public/qr.svg"):
        r = client.get(url)
        assert r.status_code == 200, url
        assert "script-src 'self'" in r.headers["Content-Security-Policy"]
    assert client.get("/nope").status_code == 404
    assert client.get("/assets/../app.py").status_code == 404
    assert client.get("/assets/..%2f..%2fapp.py").status_code == 404


def test_auth_required_and_csrf(client, admin):
    for url in ("/api/admin/settings", "/api/admin/backup.json", "/api/admin/stock/export.csv", "/api/admin/medicines"):
        assert client.get(url).status_code == 401, url
    assert client.post("/api/admin/licences", json={}).status_code == 401
    assert admin.post("/api/admin/licences", json={"form": "20", "number": "x"}, headers={"X-CSRF-Token": "bad"}).status_code == 403
    assert client.post("/api/auth/login", json={"username": "admin", "password": PASSWORD}).status_code == 403


def test_login_rate_limit(client):
    bad = {"username": "admin", "password": "wrong"}
    codes = [client.post("/api/auth/login", json=bad, headers=HDR).status_code for _ in range(6)]
    assert codes == [401] * 5 + [429]
    good = {"username": "admin", "password": PASSWORD}
    assert client.post("/api/auth/login", json=good, headers=HDR).status_code == 429


def test_logout_and_password_change_kill_old_cookies(app, admin):
    cookie = admin.get_cookie("session").value
    r = admin.post("/api/admin/password", json={"current": PASSWORD, "new": "another-password-9"})
    assert r.status_code == 200
    thief = app.test_client()
    thief.set_cookie("session", cookie)
    assert thief.get("/api/admin/settings").status_code == 401
    admin.environ_base["HTTP_X_CSRF_TOKEN"] = r.json["csrf"]
    cookie = admin.get_cookie("session").value
    assert admin.post("/api/admin/logout").status_code == 200
    thief.set_cookie("session", cookie)
    assert thief.get("/api/admin/settings").status_code == 401


def test_retail_never_leaks_ptr_hospital_shows_it(client, admin):
    r = upload(admin)
    assert r.status_code == 200 and r.json["valid"] == 2 and r.json["combined"] == 1, r.json
    item = next(i for i in client.get("/api/public/medicines").json["items"] if i["name"] == "Calpol")
    assert "ptr" not in item and "ptc" not in item and "qty" not in item and item["mrp"] == 30.5
    assert admin.put("/api/admin/settings", json={"hospital_mode": True, "show_qty": True}).status_code == 200
    item = next(i for i in client.get("/api/public/medicines").json["items"] if i["name"] == "Calpol")
    assert (item["ptr"], item["ptc"], item["qty"]) == (20, 28, 50)


def test_search_filters_and_wildcards(client, admin):
    upload(admin)
    get = lambda qs: client.get(f"/api/public/medicines?{qs}").json
    assert get("q=paraceta")["total"] == 1
    assert get("q=CIPLA+500")["total"] == 1
    assert get("q=%25")["total"] == 0 and get("q=_")["total"] == 0 and get("q=%27%20OR%201=1")["total"] == 0
    assert get("filter=out")["items"][0]["name"] == "Azee"
    assert get("filter=rx")["total"] == 1
    assert get("page=abc")["page"] == 1 and get("page=999999999999999999")["items"] == []
    admin.put("/api/admin/settings", json={"show_stock": False})
    assert get("")["total"] == 0


def test_replace_is_all_or_nothing_merge_skips(client, admin):
    upload(admin)
    bad = "Brand Name,Quantity\nGood,5\nBad,-1\n,3\nWorse,abc\n"
    r = upload(admin, bad)
    assert r.status_code == 400
    assert client.get("/api/public/medicines").json["total"] == 2
    r = upload(admin, bad, mode="merge")
    assert r.status_code == 200 and r.json["error_count"] == 3
    assert client.get("/api/public/medicines").json["total"] == 3


def test_only_full_list_moves_last_updated(client, admin):
    stamp = lambda: client.get("/api/public/site").json["stock"]["updated_at"]
    assert admin.post("/api/admin/stock/confirm").status_code == 400
    upload(admin, mode="merge")
    assert stamp() == ""
    upload(admin, commit="0")
    assert stamp() == ""
    upload(admin)
    assert stamp()


def test_private_and_bad_files_rejected(admin):
    r = upload(admin, "Brand Name,Patient Name,Mobile\nA,Ram,999\n")
    assert r.status_code == 400 and "Patient" in r.json["error"]
    for text, name in (("x", "a.pdf"), ("junk", "a.xlsx"), ("", "a.csv"), ("Qty\n1\n", "a.csv")):
        assert upload(admin, text, name=name).status_code == 400, name
    assert upload(admin, b"x" * (5 * 1024 * 1024)).status_code in (400, 413)


def test_xlsx_roundtrip_and_formula_injection(admin):
    upload(admin, "Brand Name,Quantity\n=HYPERLINK(1),3\n")
    assert "'=HYPERLINK(1)" in admin.get("/api/admin/stock/export.csv").text
    x = admin.get("/api/admin/stock/export.xlsx").data
    r = upload(admin, x, name="s.xlsx", commit="0")
    assert r.status_code == 200 and r.json["valid"] == 1, r.json
    t = admin.get("/api/admin/stock/template.xlsx").data
    assert upload(admin, t, name="t.xlsx", commit="0").json["error_count"] == 0


def test_medicine_crud_and_duplicate(admin):
    assert admin.post("/api/admin/medicines", json={"name": "Dolo", "qty": "5"}).status_code == 200
    assert admin.post("/api/admin/medicines", json={"name": "dolo"}).status_code == 409
    assert admin.post("/api/admin/medicines", json={"name": "x", "qty": "inf"}).status_code == 400
    mid = admin.get("/api/admin/medicines").json["items"][0]["id"]
    assert admin.put(f"/api/admin/medicines/{mid}", json={"name": "Dolo 650", "qty": "0"}).status_code == 200
    assert admin.get("/api/admin/medicines").json["items"][0]["in_stock"] == 0
    assert admin.delete(f"/api/admin/medicines/{mid}").status_code == 200
    assert admin.delete(f"/api/admin/medicines/{mid}").status_code == 404


def test_content_images_and_checklist(client, admin):
    png = b"\x89PNG\r\n\x1a\n" + b"0" * 20
    r = admin.post("/api/admin/upload-image", data={"file": (io.BytesIO(png), "a.png")}, content_type="multipart/form-data")
    assert r.status_code == 201
    fid = r.json["id"]
    assert admin.post("/api/admin/upload-image", data={"file": (io.BytesIO(b"<svg/>"), "a.svg")}, content_type="multipart/form-data").status_code == 400
    r = admin.post("/api/admin/pharmacists", json={"name": "Demo", "reg_no": "UP-0", "photo_id": fid})
    pid = r.json["id"]
    assert client.get(f"/api/public/files/{fid}").data == png
    assert admin.put(f"/api/admin/pharmacists/{pid}", json={"name": "Demo", "reg_no": "UP-0", "photo_id": None}).status_code == 200
    assert client.get(f"/api/public/files/{fid}").status_code == 404
    assert admin.post("/api/admin/blocks", json={"type": "section", "title": "T", "link": "javascript:alert(1)"}).status_code == 400
    admin.post("/api/admin/blocks", json={"type": "faq", "title": "Shown"})
    admin.post("/api/admin/blocks", json={"type": "faq", "title": "Hidden", "visible": False})
    assert [b["title"] for b in client.get("/api/public/site").json["blocks"]] == ["Shown"]
    assert admin.post("/api/admin/licences", json={"form": "Form 20", "number": "N", "valid_upto": "31/12/2027"}).status_code == 400
    assert admin.post("/api/admin/licences", json={"form": "Form 20", "number": "N", "sort": 10**30}).status_code == 400
    assert admin.post("/api/admin/licences", json={"form": "Form 20", "number": "N"}).status_code == 201
    checks = admin.get("/api/admin/overview").json["checklist"]
    assert any(c["done"] for c in checks) and not all(c["done"] for c in checks)
    b = admin.get("/api/admin/backup.json")
    assert b.status_code == 200 and "password_hash" not in b.text


def test_settings_validation_is_atomic(client, admin):
    r = admin.put("/api/admin/settings", json={"store_name": "Ok", "accent": "red"})
    assert r.status_code == 400
    assert client.get("/api/public/site").json["settings"]["store_name"] == ""
    assert admin.put("/api/admin/settings", json={"map_url": "javascript:x"}).status_code == 400
    assert admin.put("/api/admin/settings", json={"nope": 1}).status_code == 400
    admin.put("/api/admin/settings", json={"gstin": "SECRET", "site_url": "https://shop.example"})
    site = client.get("/api/public/site").json
    assert "gstin" not in site["settings"] and site["url"] == "https://shop.example"


def test_merge_keeps_fields_the_file_leaves_out(client, admin):
    upload(admin)
    r = upload(admin, "Brand Name,Company,Quantity\nAzee,Cipla,25\n", mode="merge")
    assert r.status_code == 200 and r.json["valid"] == 1, r.json
    items = client.get("/api/public/medicines?q=azee").json["items"]
    assert len(items) == 1
    assert (items[0]["schedule"], items[0]["mrp"], items[0]["generic"], items[0]["in_stock"]) == ("H1", 120, "Azithromycin", 1)
    upload(admin, "Brand Name,MRP\nAzee,130\n", mode="merge")
    item = client.get("/api/public/medicines?q=azithro").json["items"][0]
    assert (item["mrp"], item["schedule"], item["strength"]) == (130, "H1", "500 mg")
    upload(admin, "Brand Name,Strength,Quantity\nAzee,250 mg,5\n", mode="merge")
    assert client.get("/api/public/medicines?q=azee").json["total"] == 2
    r = upload(admin, "Brand Name,Quantity\nAzee,1\n", mode="merge", commit="0")
    assert r.json["error_count"] == 1 and r.json["valid"] == 0


def test_hidden_block_image_is_private(client, admin):
    png = b"\x89PNG\r\n\x1a\n" + b"0" * 20
    fid = admin.post("/api/admin/upload-image", data={"file": (io.BytesIO(png), "a.png")}, content_type="multipart/form-data").json["id"]
    admin.post("/api/admin/blocks", json={"type": "notice", "title": "x", "image_id": fid, "visible": False})
    assert client.get(f"/api/public/files/{fid}").status_code == 404
    assert admin.get(f"/api/public/files/{fid}").status_code == 200


def test_demo_seed_once_and_clear(app, monkeypatch):
    monkeypatch.setenv("DEMO_SEED", "1")
    from core import db
    db._ready.clear()
    c = app.test_client()
    site = c.get("/api/public/site").json
    assert site["settings"]["demo_mode"] is True and len(site["licences"]) == 4 and len(site["pharmacists"]) == 4
    assert site["stock"]["count"] == 8
    for fid in (site["settings"]["logo_id"], site["settings"]["hero_id"], site["pharmacists"][0]["photo_id"]):
        assert c.get(f"/api/public/files/{fid}").status_code == 200
    item = c.get("/api/public/medicines").json["items"][0]
    assert item["image_id"] and "ptr" not in item
    r = c.post("/api/auth/login", json={"username": "admin", "password": PASSWORD}, headers=HDR)
    h = {"X-CSRF-Token": r.json["csrf"]}
    assert c.post("/api/admin/content/demo", json={}, headers=h).status_code == 409
    assert c.post("/api/admin/content/clear", json={}, headers=h).status_code == 400
    assert c.post("/api/admin/content/clear", json={"confirm": "CLEAR"}, headers=h).status_code == 200
    db._ready.clear()  # like a new serverless instance
    site = c.get("/api/public/site").json
    assert site["stock"]["count"] == 0 and site["settings"]["demo_mode"] is False and site["settings"]["logo_id"] is None
    assert c.post("/api/admin/content/demo", json={}, headers=h).status_code == 200


def test_logo_and_medicine_photo_survive_saves_and_weekly_upload(client, admin):
    jpg = b"\xff\xd8\xff" + b"0" * 20
    new = lambda: admin.post("/api/admin/upload-image", data={"file": (io.BytesIO(jpg), "a.jpg")}, content_type="multipart/form-data").json["id"]
    logo = new()
    assert admin.put("/api/admin/settings", json={"logo_id": logo}).status_code == 200
    assert admin.put("/api/admin/settings", json={"logo_id": 99999}).status_code == 400
    upload(admin)
    med = admin.get("/api/admin/medicines?q=calpol").json["items"][0]
    photo = new()
    assert admin.put(f"/api/admin/medicines/{med['id']}", json={**med, "image_id": photo}).status_code == 200
    upload(admin)  # weekly replace
    assert admin.get("/api/admin/medicines?q=calpol").json["items"][0]["image_id"] == photo
    assert client.get(f"/api/public/files/{logo}").status_code == 200
    assert client.get(f"/api/public/files/{photo}").status_code == 200
    assert admin.put("/api/admin/settings", json={"logo_id": None}).status_code == 200
    assert client.get(f"/api/public/files/{logo}").status_code == 404
