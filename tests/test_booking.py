import threading
from datetime import timedelta

from core import booking

HDR = {"X-Requested-With": "fetch"}


def on(admin, **over):
    assert admin.post("/api/admin/appointments/toggle", json={"enabled": True}).status_code == 200
    cfg = admin.get("/api/admin/appointments/config").json
    cfg["days"] = [{"open": True, "start": "09:00", "end": "17:00", "break_start": "", "break_end": ""}] * 7
    cfg.update(over)
    r = admin.put("/api/admin/appointments/config", json=cfg)
    assert r.status_code == 200, r.json


def tomorrow(n=1):
    return (booking.now().date() + timedelta(days=n)).isoformat()


def payload(client, **over):
    service = client.get("/api/public/booking").json["services"][0]["id"]
    return {"service_id": service, "date": tomorrow(), "time": "10:00", "name": "Asha Devi",
            "phone": "98765 43210", "consent": True, **over}


def book(client, ip="1.1.1.1", **over):
    return client.post("/api/public/booking", json=payload(client, **over), headers=HDR,
                       environ_base={"REMOTE_ADDR": ip})


def test_off_by_default_leaves_no_trace(client):
    site = client.get("/api/public/site")
    assert "booking" not in site.json
    assert "appoint" not in site.get_data(as_text=True).lower()
    assert "appoint" not in client.get("/").get_data(as_text=True).lower()
    for url in ("/api/public/booking", "/api/public/booking/slots?date=" + tomorrow()):
        assert client.get(url).status_code == 404
    for url in ("/api/public/booking", "/api/public/booking/find", "/api/public/booking/cancel"):
        assert client.post(url, json={}, headers=HDR).status_code == 404


def test_toggle_and_admin_only(client, admin):
    assert client.post("/api/admin/appointments/toggle", json={"enabled": True}).status_code == 401
    on(admin)
    assert client.get("/api/public/site").json["booking"]["title"]
    assert len(client.get("/api/public/booking").json["services"]) == 4
    admin.post("/api/admin/appointments/toggle", json={"enabled": False})
    assert "booking" not in client.get("/api/public/site").json
    assert client.get("/api/public/booking").status_code == 404
    on(admin)  # services are not duplicated
    assert len(admin.get("/api/admin/appt_services").json) == 4


def test_slots_respect_hours_break_and_closed_day(client, admin):
    on(admin, days=[{"open": True, "start": "10:00", "end": "12:00", "break_start": "10:30", "break_end": "11:00"}] * 7)
    times = [s["time"] for s in client.get("/api/public/booking/slots?date=" + tomorrow()).json["slots"]]
    assert times == ["10:00", "11:00", "11:30"]
    admin.post("/api/admin/appointments/closed", json={"date": tomorrow(), "reason": "Holiday"})
    assert client.get("/api/public/booking/slots?date=" + tomorrow()).json["slots"] == []
    assert book(client).status_code == 409
    admin.delete("/api/admin/appointments/closed/" + tomorrow())
    assert book(client).status_code == 201


def test_book_find_cancel(client, admin):
    on(admin)
    r = book(client)
    assert r.status_code == 201 and r.json["status"] == "pending", r.json
    code = r.json["code"]
    assert book(client, phone="9123456789").status_code == 409  # capacity 1
    find = lambda **kw: client.post("/api/public/booking/find", json={"code": code, "phone": "+91 9876543210", **kw}, headers=HDR)
    assert find().json["can_cancel"] is True
    assert find(phone="9000000000").status_code == 404
    r = client.post("/api/public/booking/cancel", json={"code": code, "phone": "9876543210"}, headers=HDR)
    assert r.json["status"] == "cancelled"
    assert book(client, phone="9123456789").status_code == 201  # slot is free again


def test_booking_validation_and_limits(client, admin):
    on(admin)
    assert book(client, website="spam").status_code == 400
    assert book(client, consent=False).status_code == 400
    assert book(client, phone="123").status_code == 400
    assert book(client, name="<").status_code == 400
    assert book(client, date="2026-13-40").status_code == 400
    assert book(client, date=tomorrow(-1)).status_code == 409
    assert book(client, date=tomorrow(60)).status_code == 409
    assert book(client, time="03:00").status_code == 409
    assert client.post("/api/public/booking", json=payload(client)).status_code == 403
    for i, t in enumerate(("09:00", "09:30", "10:00")):
        assert book(client, ip=f"2.0.0.{i}", time=t).status_code == 201
    assert "3 upcoming" in book(client, ip="2.0.0.9", time="11:00").json["error"]
    codes = [book(client, ip="3.3.3.3", time="12:00").status_code for _ in range(7)]
    assert codes[-1] == 429


def test_parallel_requests_cannot_overbook(app, admin):
    on(admin, capacity=2)
    base = payload(app.test_client())
    out = []

    def go(i):
        c = app.test_client()
        out.append(c.post("/api/public/booking", json={**base, "phone": f"90000000{i:02d}"}, headers=HDR,
                          environ_base={"REMOTE_ADDR": f"5.0.0.{i}"}).status_code)

    threads = [threading.Thread(target=go, args=(i,)) for i in range(8)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert sorted(out) == [201, 201] + [409] * 6, out


def test_admin_manages_appointments(client, admin):
    on(admin)
    code = book(client).json["code"]
    row = admin.get("/api/admin/appointments?q=asha").json["items"][0]
    assert row["code"] == code and row["phone"] == "9876543210"
    url = f"/api/admin/appointments/{row['id']}"
    assert admin.put(url, json={"status": "completed"}).status_code == 409  # pending -> completed
    assert admin.put(url, json={"status": "confirmed"}).status_code == 200
    assert admin.put(url, json={"status": "completed"}).status_code == 409  # still in the future
    assert admin.put(url, json={"status": {"x": 1}}).status_code == 400
    assert admin.put(url, json={"date": tomorrow(2), "time": "11:00", "admin_note": "called"}).status_code == 200
    manual = {"service_id": row["service_id"], "date": tomorrow(2), "time": "11:00", "name": "Ravi", "phone": "9111111111"}
    assert admin.post("/api/admin/appointments", json=manual).status_code == 409
    assert admin.post("/api/admin/appointments", json={**manual, "override": True}).status_code == 201
    cal = admin.get("/api/admin/appointments/calendar?month=" + tomorrow(2)[:7]).json
    assert cal["days"][tomorrow(2)]["total"] == 2
    assert admin.get("/api/admin/appointments/slots?date=" + tomorrow(2)).json["slots"][4]["booked"] == 2
    s = admin.get("/api/admin/appointments/summary").json
    assert s["upcoming"] == 2 and s["pending"] == 0
    admin.post("/api/admin/appointments", json={**manual, "name": "=cmd()", "time": "14:00"})
    assert "'=cmd()" in admin.get("/api/admin/appointments/export.csv").get_data(as_text=True)
    assert admin.delete(url).status_code == 200
    assert admin.delete(url).status_code == 404
    assert admin.post("/api/admin/appointments/purge", json={}).status_code == 400
    assert b"appointments" in admin.get("/api/admin/backup.json").data


def test_bad_weekly_hours_are_rejected(admin):
    on(admin)
    cfg = admin.get("/api/admin/appointments/config").json
    cfg["days"][0] = {"open": True, "start": "18:00", "end": "10:00", "break_start": "", "break_end": ""}
    assert admin.put("/api/admin/appointments/config", json=cfg).status_code == 400
    cfg["days"] = "x"
    assert admin.put("/api/admin/appointments/config", json=cfg).status_code == 400


def test_clearing_demo_content_keeps_customer_appointments(client, admin):
    on(admin)
    assert book(client).status_code == 201
    assert admin.post("/api/admin/content/clear", json={"confirm": "CLEAR"}).status_code == 200
    assert admin.get("/api/admin/appointments").json["total"] == 1
    assert client.get("/api/public/booking").status_code == 200
