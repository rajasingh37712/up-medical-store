/* Appointments tab. Uses the helpers from admin.js. */
const appt = { view: "schedule", date: null, month: null, q: "", status: "", from: "", to: "", page: 1 };
const APPT_STATUS = { pending: ["Waiting", "warn"], confirmed: ["Confirmed", "ok"], completed: ["Completed", ""], cancelled: ["Cancelled", "bad"], no_show: ["No show", "bad"] };
const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const isoToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const niceDay = (iso, opts = { weekday: "short", day: "numeric", month: "short" }) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", ...opts }).format(new Date(`${iso}T12:00:00+05:30`));
const niceTime = (hm) => new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(`2030-01-01T${hm}:00+05:30`));
const addDays = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/* A form inside the shared dialog. `save` receives the form element. */
function popup(heading, body, label, save) {
  const submit = h("button", { class: "btn primary", type: "submit" }, label);
  dialog.replaceChildren(h("div", { class: "sheet-body" }, h("form", { onsubmit: (e) => {
    e.preventDefault();
    const form = e.target;
    busy(submit, async () => { await save(form); dialog.close(); toast("Saved"); checkBookings(); render(); });
  } }, h("h2", {}, heading), body, h("div", { class: "row end" }, h("button", { class: "btn", type: "button", onclick: () => dialog.close() }, "Cancel"), submit))));
  dialog.showModal();
}

/* Date plus a slot list that shows how full each time is. */
function slotPicker(date, time) {
  const dateInput = h("input", { type: "date", name: "date", value: date, required: true });
  const select = h("select", { name: "time", required: true });
  const hint = h("small", { class: "muted" });
  let seq = 0;
  async function load() {
    const mine = ++seq;
    if (!dateInput.value) return;
    try {
      const d = await api(`/api/admin/appointments/slots?date=${dateInput.value}`);
      if (mine !== seq) return;
      const list = d.slots.map((s) => [s.time, `${niceTime(s.time)}  (${s.booked}/${d.capacity} booked)`]);
      if (time && !list.some(([v]) => v === time)) list.unshift([time, `${niceTime(time)}  (outside hours)`]);
      if (!list.length) list.push(["", "Closed on this day"]);
      select.replaceChildren(...list.map(([v, l]) => h("option", { value: v }, l)));
      if (time && dateInput.value === date) select.value = time;
      hint.textContent = d.closed !== null ? `This date is marked closed${d.closed ? ": " + d.closed : ""}.` : "";
    } catch (e) { toast(e.message, true); }
  }
  dateInput.addEventListener("change", load);
  load();
  return [h("label", { class: "field" }, "Date", dateInput), h("label", { class: "field" }, "Time", select), hint,
    h("label", { class: "check wide" }, h("input", { type: "checkbox", name: "override" }), "Book anyway if the slot is full or closed")];
}

async function newBooking(date) {
  const services = await api("/api/admin/appt_services");
  if (!services.length) return toast("Add a service first", true);
  popup("New appointment", h("div", { class: "grid formgap" },
    h("label", { class: "field wide" }, "Service", h("select", { name: "service_id" }, services.map((s) => h("option", { value: s.id }, s.name)))),
    h("label", { class: "field" }, "Customer name", h("input", { name: "name", required: true, maxLength: 80 })),
    h("label", { class: "field" }, "Mobile number", h("input", { name: "phone", type: "tel", required: true, maxLength: 16 })),
    h("label", { class: "field" }, "Age", h("input", { name: "age", type: "number", min: 0, max: 120 })),
    slotPicker(date || isoToday(), ""),
    h("label", { class: "field wide" }, "Note", h("textarea", { name: "note", rows: 2, maxLength: 300 }))),
  "Book appointment", async (f) => {
    const e = f.elements;
    await api("/api/admin/appointments", "POST", { service_id: Number(e.service_id.value), name: e.name.value, phone: e.phone.value, age: e.age.value,
      note: e.note.value, date: e.date.value, time: e.time.value, override: e.override.checked });
  });
}

function reschedule(a) {
  popup(`Reschedule ${a.name}`, h("div", { class: "grid formgap" }, slotPicker(a.date, a.time)), "Move appointment", async (f) => {
    const e = f.elements;
    await api(`/api/admin/appointments/${a.id}`, "PUT", { date: e.date.value, time: e.time.value, override: e.override.checked });
  });
}

function noteDialog(a) {
  popup(`Private note for ${a.name}`, h("label", { class: "field formgap" }, "Only staff can see this", h("textarea", { name: "note", rows: 4, maxLength: 500, value: a.admin_note })),
    "Save note", (f) => api(`/api/admin/appointments/${a.id}`, "PUT", { admin_note: f.elements.note.value }));
}

function bookingCard(a, showDate) {
  const [label, tone] = APPT_STATUS[a.status];
  const set = (status, ask) => (e) => (!ask || confirm(ask)) && busy(e.currentTarget, async () => {
    const url = `/api/admin/appointments/${a.id}`;
    try { await api(url, "PUT", { status }); }
    catch (err) {
      // Restoring into a full or closed slot needs a clear yes from staff.
      if (err.status !== 409 || !err.message.includes("override") || !confirm(`${err.message.split(".")[0]}. Restore anyway?`)) throw err;
      await api(url, "PUT", { status, override: true });
    }
    toast("Updated"); checkBookings(); render();
  });
  const btn = (text, run, cls = "") => h("button", { class: `btn sm ${cls}`, type: "button", onclick: run }, text);
  const due = a.date <= isoToday();
  const message = `Hello ${a.name}, your appointment for ${a.service_name} on ${niceDay(a.date)} at ${niceTime(a.time)} is ${a.status === "cancelled" ? "cancelled" : a.status === "pending" ? "received" : "confirmed"}. Booking code: ${a.code}. ${settings.store_name}`;
  return h("article", { class: `booking s-${a.status}` },
    h("div", { class: "when" }, h("b", {}, niceTime(a.time)), showDate && h("span", {}, niceDay(a.date))),
    h("div", { class: "who" }, h("div", { class: "row between" }, h("b", {}, a.name, a.age !== null && h("span", { class: "muted" }, `, ${a.age} yrs`)), h("span", { class: `badge ${tone}` }, label)),
      h("div", {}, a.service_name),
      h("div", { class: "muted" }, `${a.phone}, code ${a.code}, ${a.source === "web" ? "booked online" : "added by staff"}`),
      a.note && h("p", { class: "quote" }, a.note),
      a.admin_note && h("p", { class: "quote staff" }, "Staff note: " + a.admin_note),
      h("div", { class: "contact" },
        h("a", { class: "btn sm", href: `tel:${a.phone}` }, icon("phone", 15), "Call"),
        h("a", { class: "btn sm", href: `https://wa.me/91${a.phone}?text=${encodeURIComponent(message)}`, target: "_blank", rel: "noopener" }, icon("chat", 15), "WhatsApp"),
        btn("Note", () => noteDialog(a))),
      h("div", { class: "acts" },
        a.status === "pending" && btn("Confirm", set("confirmed"), "primary"),
        a.status === "confirmed" && due && btn("Mark completed", set("completed"), "primary"),
        a.status === "confirmed" && due && btn("No show", set("no_show", "Mark as no show?")),
        ["pending", "confirmed"].includes(a.status) && btn("Reschedule", () => reschedule(a)),
        ["pending", "confirmed"].includes(a.status) && btn("Cancel", set("cancelled", "Cancel this appointment? Tell the customer on call or WhatsApp."), "danger"),
        ["completed", "no_show"].includes(a.status) && btn("Undo", set("confirmed")),
        a.status === "cancelled" && btn("Restore", set("confirmed")),
        btn("Delete", (e) => confirm("Delete this record permanently?") && busy(e.target, async () => { await api(`/api/admin/appointments/${a.id}`, "DELETE"); checkBookings(); render(); }), "danger"))));
}

const emptyState = (text, action) => h("div", { class: "empty" }, icon("calendar", 36), h("p", {}, text), action);

async function scheduleView() {
  appt.date ||= isoToday();
  appt.month ||= appt.date.slice(0, 7);
  const [sum, cal, day, waiting] = await Promise.all([
    api("/api/admin/appointments/summary"), api(`/api/admin/appointments/calendar?month=${appt.month}`),
    api(`/api/admin/appointments?date=${appt.date}`), api(`/api/admin/appointments?status=pending&from=${isoToday()}`)]);
  const stat = (v, l) => h("div", { class: "stat" }, h("b", {}, v), h("span", {}, l));
  const first = `${appt.month}-01`;
  const offset = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(+appt.month.slice(0, 4), +appt.month.slice(5), 0)).getUTCDate();
  const shift = (n) => { const m = addDays(first, n < 0 ? -1 : 32).slice(0, 7); appt.month = m; appt.date = `${m}-01`; render(); };
  const grid = h("div", { class: "cal" }, WEEK.map((d) => h("span", { class: "dow" }, d.slice(0, 2))),
    Array.from({ length: offset }, () => h("span", {})),
    Array.from({ length }, (_, i) => {
      const iso = `${appt.month}-${String(i + 1).padStart(2, "0")}`;
      const info = cal.days[iso];
      const off = iso in cal.closed;
      return h("button", { type: "button", class: [iso === isoToday() && "today", off && "off"].filter(Boolean).join(" "), "aria-pressed": String(iso === appt.date),
        "aria-label": `${niceDay(iso)}, ${info ? info.total : 0} appointments${off ? ", closed" : ""}`, onclick: () => { appt.date = iso; render(); } },
      String(i + 1), info?.total ? h("em", { class: info.pending ? "warn" : "" }, info.total) : null);
    }));
  return [
    h("div", { class: "stats" }, stat(sum.today, "Today"), stat(sum.pending, "Waiting for you"), stat(sum.upcoming, "Upcoming")),
    waiting.total > 0 && h("div", { class: "card attention" }, h("h2", {}, `Waiting for confirmation (${waiting.total})`),
      h("div", { class: "list" }, waiting.items.slice(0, 10).map((a) => bookingCard(a, true))),
      waiting.total > 10 && h("button", { class: "btn", onclick: () => { Object.assign(appt, { view: "all", status: "pending", from: isoToday(), to: "", q: "", page: 1 }); render(); } }, "See all")),
    h("div", { class: "card" }, h("div", { class: "row between" },
      h("button", { class: "btn icon", type: "button", "aria-label": "Previous month", onclick: () => shift(-1) }, icon("left")),
      h("h2", {}, niceDay(first, { month: "long", year: "numeric" })),
      h("button", { class: "btn icon", type: "button", "aria-label": "Next month", onclick: () => shift(1) }, icon("right"))), grid),
    h("div", { class: "card" }, h("div", { class: "row between" }, h("h2", {}, niceDay(appt.date, { weekday: "long", day: "numeric", month: "long" })),
      h("button", { class: "btn sm", onclick: () => window.print() }, "Print day sheet")),
      appt.date in cal.closed && h("p", { class: "badge bad" }, `Closed${cal.closed[appt.date] ? ": " + cal.closed[appt.date] : ""}`),
      h("div", { class: "list" }, day.items.length ? day.items.map((a) => bookingCard(a, false))
        : emptyState("No appointments on this day.", h("button", { class: "btn", onclick: () => busy(null, () => newBooking(appt.date)) }, "Add one")))),
  ];
}

async function allView() {
  const params = () => new URLSearchParams(Object.entries({ q: appt.q, status: appt.status, from: appt.from, to: appt.to }).filter(([, v]) => v));
  const list = h("div", { class: "list" }), pager = h("div", { class: "pager" });
  const csv = h("a", { class: "btn sm", href: "#" }, icon("download", 15), "Export CSV");
  let seq = 0;
  async function load() {
    const mine = ++seq;
    csv.href = `/api/admin/appointments/export.csv?${params()}`;
    list.replaceChildren(h("span", { class: "sk", style: "height:90px" }));
    try {
      const d = await api(`/api/admin/appointments?${params()}&page=${appt.page}&order=desc`);
      if (mine !== seq) return;
      list.replaceChildren(...(d.items.length ? d.items.map((a) => bookingCard(a, true)) : [emptyState("No appointments match.")]));
      pager.replaceChildren(h("button", { class: "btn sm", disabled: d.page <= 1, onclick: () => { appt.page--; load(); } }, "Previous"),
        h("span", { class: "muted" }, `Page ${d.page} of ${d.pages} (${d.total})`),
        h("button", { class: "btn sm", disabled: d.page >= d.pages, onclick: () => { appt.page++; load(); } }, "Next"));
    } catch (e) { toast(e.message, true); }
  }
  const change = (key) => (e) => { appt[key] = e.target.value; appt.page = 1; load(); };
  const search = debounce((v) => { appt.q = v; appt.page = 1; load(); }, 300);
  const status = h("select", { onchange: change("status") }, h("option", { value: "" }, "All statuses"), Object.entries(APPT_STATUS).map(([v, [l]]) => h("option", { value: v }, l)));
  status.value = appt.status;
  load();
  return [h("div", { class: "card" }, h("div", { class: "row between" }, h("h2", {}, "All appointments"), csv),
    h("div", { class: "grid formgap" }, h("label", { class: "field wide" }, "Search name, mobile or code", h("input", { type: "search", value: appt.q, oninput: (e) => search(e.target.value) })),
      h("label", { class: "field" }, "Status", status),
      h("label", { class: "field" }, "From", h("input", { type: "date", value: appt.from, onchange: change("from") })),
      h("label", { class: "field" }, "To", h("input", { type: "date", value: appt.to, onchange: change("to") }))),
    list, pager)];
}

async function servicesView() {
  const fields = [["name", "Service name", "text", { required: true }], ["description", "Short description", "textarea", { max: 240 }],
    ["price", "Price in ₹ (empty means free)", "number"], ["sort", "Order", "number"], ["active", "Customers can book this", "bool"]];
  return listScreen("appt_services", "Services customers can book", fields,
    (r) => [h("b", {}, r.name), h("div", { class: "muted" }, r.price ? `₹${r.price}` : "Free"), !r.active && h("span", { class: "badge warn" }, "Hidden")],
    null, { active: 1 });
}

async function hoursView() {
  const cfg = await api("/api/admin/appointments/config");
  const submit = h("button", { class: "btn primary", type: "submit" }, "Save changes");
  const num = (name, label, min, max, hint) => h("label", { class: "field" }, label, h("input", { name, type: "number", min, max, value: cfg[name], required: true }), hint && h("small", {}, hint));
  const days = cfg.days.map((d, i) => {
    const time = (key, label) => h("label", { class: "field" }, label, h("input", { type: "time", name: `${key}-${i}`, value: d[key] }));
    const box = h("div", { class: "hours" }, time("start", "Opens"), time("end", "Closes"), time("break_start", "Break from"), time("break_end", "Break to"));
    const open = h("input", { type: "checkbox", name: `open-${i}`, checked: d.open, onchange: () => { box.hidden = !open.checked; } });
    box.hidden = !d.open;
    return h("div", { class: "day" }, h("label", { class: "check" }, open, h("b", {}, WEEK[i])), box);
  });
  return [h("form", { class: "card", oninput: () => { dirty = true; }, onsubmit: (e) => {
    e.preventDefault();
    const f = e.target.elements;
    busy(submit, async () => {
      const data = { title: f.title.value, note: f.note.value, auto_confirm: f.auto_confirm.checked,
        days: WEEK.map((_, i) => ({ open: f[`open-${i}`].checked, ...Object.fromEntries(["start", "end", "break_start", "break_end"].map((k) => [k, f[`${k}-${i}`].value])) })) };
      for (const k of ["slot_minutes", "capacity", "days_ahead", "lead_minutes", "cancel_hours"]) data[k] = f[k].value;
      await api("/api/admin/appointments/config", "PUT", data);
      dirty = false; toast("Saved");
    });
  } }, h("h2", {}, "Hours and booking rules"),
    h("div", { class: "grid formgap" },
      h("label", { class: "field wide" }, "Heading on the website", h("input", { name: "title", value: cfg.title, maxLength: 80, required: true })),
      h("label", { class: "field wide" }, "Message to customers", h("textarea", { name: "note", value: cfg.note, rows: 2, maxLength: 300 })),
      num("slot_minutes", "Minutes per appointment", 5, 240), num("capacity", "Customers per time slot", 1, 50),
      num("days_ahead", "Days open for booking", 1, 90), num("lead_minutes", "Minimum notice (minutes)", 0, 10080),
      num("cancel_hours", "Online cancel allowed until (hours before)", 0, 168),
      h("label", { class: "check wide" }, h("input", { type: "checkbox", name: "auto_confirm", checked: cfg.auto_confirm }), "Confirm online bookings automatically")),
    h("h3", {}, "Weekly hours"), h("div", { class: "week" }, days), h("div", { class: "row end" }, submit))];
}

async function closedView() {
  const rows = await api("/api/admin/appointments/closed");
  const add = h("button", { class: "btn primary", type: "submit" }, "Mark closed");
  const months = h("select", { "aria-label": "Delete records older than" }, [6, 12, 24].map((m) => h("option", { value: m }, `${m} months`)));
  return [h("form", { class: "card", onsubmit: (e) => {
    e.preventDefault();
    const f = e.target.elements;
    busy(add, async () => { await api("/api/admin/appointments/closed", "POST", { date: f.date.value, until: f.until.value, reason: f.reason.value }); toast("Saved"); render(); });
  } }, h("h2", {}, "Holidays and closed days"), h("p", { class: "muted" }, "Customers cannot book these dates. Existing appointments stay, so move or cancel them yourself."),
    h("div", { class: "grid formgap" }, h("label", { class: "field" }, "From", h("input", { type: "date", name: "date", min: isoToday(), required: true })),
      h("label", { class: "field" }, "To (optional)", h("input", { type: "date", name: "until", min: isoToday() })),
      h("label", { class: "field" }, "Reason (optional)", h("input", { name: "reason", maxLength: 120 }))),
    add, h("div", { class: "list formgap" }, rows.map((r) => h("div", { class: "item" }, h("div", { class: "grow" }, h("b", {}, niceDay(r.date, { weekday: "long", day: "numeric", month: "long" })), h("div", { class: "muted" }, r.reason)),
      h("button", { class: "btn sm", type: "button", onclick: (e) => busy(e.target, async () => { await api(`/api/admin/appointments/closed/${r.date}`, "DELETE"); render(); }) }, "Reopen"))))),
    h("div", { class: "card" }, h("h2", {}, "Customer data"), h("p", { class: "muted" }, "Names and phone numbers are personal data. Remove old records you no longer need."),
      h("div", { class: "row formgap" }, months, h("button", { class: "btn danger", type: "button", onclick: (e) => confirm(`Permanently delete appointments older than ${months.value} months?`) && busy(e.target, async () => {
        const d = await api("/api/admin/appointments/purge", "POST", { months: Number(months.value) });
        toast(`${d.deleted} records deleted`); render();
      }) }, "Delete old records")))];
}

SCREENS.appointments = async () => {
  const on = !!settings.appointments_enabled;
  const toggle = h("input", { type: "checkbox", role: "switch", checked: on, "aria-label": "Online appointment booking", onchange: () => {
    const next = toggle.checked;
    if (!confirm(next ? "Switch on appointment booking on your website?" : "Switch off booking? All appointment features disappear from the website. Saved records are kept.")) { toggle.checked = !next; return; }
    busy(toggle, async () => {
      try { await api("/api/admin/appointments/toggle", "POST", { enabled: next }); }
      catch (e) { toggle.checked = !next; throw e; }
      toast(next ? "Booking is now live on your website" : "Booking is switched off");
      render();
    });
  } });
  const hero = h("div", { class: `switchcard ${on ? "on" : ""}` }, h("div", { class: "grow" }, h("h2", {}, on ? "Online booking is on" : "Online booking is off"),
    h("p", {}, on ? "Customers can book, check and cancel appointments on your website." : "Your website does not mention appointments. Switch on to start taking bookings.")),
    h("label", { class: "switch" }, toggle, h("span", {})));
  if (!on) {
    const any = await api("/api/admin/appointments");
    if (!any.total) return [hero];
  }
  const views = [["schedule", "Schedule"], ["all", "All"], ["services", "Services"], ["hours", "Hours"], ["closed", "Holidays"]];
  const tabs = h("div", { class: "segmented", role: "tablist" }, views.map(([id, label]) => h("button", { type: "button", role: "tab", "aria-selected": String(appt.view === id), onclick: () => {
    if (dirty && !confirm("You have unsaved changes. Leave anyway?")) return;
    dirty = false; appt.view = id; render();
  } }, label)));
  const build = { schedule: scheduleView, all: allView, services: servicesView, hours: hoursView, closed: closedView }[appt.view];
  return [hero, h("div", { class: "row end" }, h("button", { class: "btn primary", type: "button", onclick: (e) => busy(e.currentTarget, () => newBooking(appt.view === "schedule" ? appt.date : null)) }, icon("plus", 18), "New appointment")), tabs, ...await build()];
};
