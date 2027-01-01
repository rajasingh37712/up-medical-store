let csrf = "";
let settings = {};
let tab = "dashboard";
let dirty = false;
const app = $("#app");
const dialog = $("#dialog");
dialog.addEventListener("close", () => dialog.replaceChildren());

function toast(msg, bad = false) {
  const el = h("div", { class: "toast" + (bad ? " bad" : "") }, msg);
  $("#toasts").append(el);
  setTimeout(() => el.remove(), bad ? 7000 : 3500);
}

async function api(path, method = "GET", data) {
  const headers = { "X-Requested-With": "fetch", "X-CSRF-Token": csrf };
  let body = data;
  if (data && !(data instanceof FormData)) { headers["Content-Type"] = "application/json"; body = JSON.stringify(data); }
  try {
    return await request(path, { method, headers, body });
  } catch (e) {
    if (e.status === 401 && !path.startsWith("/api/auth/")) { dialog.close(); showLogin(); }
    throw e;
  }
}

/* Disable the control while working, so a double click cannot submit twice. */
async function busy(btn, fn) {
  if (btn) btn.disabled = true;
  try { await fn(); } catch (e) { toast(e.message, true); } finally { if (btn) btn.disabled = false; }
}

/* ---- form builder ---- */
function field([name, label, type = "text", opts = {}], value) {
  if (type === "image") {
    const hidden = h("input", { type: "hidden", name, value: value ?? "" });
    const preview = h("img", { class: "thumb", alt: "", hidden: !value, src: value ? `/api/public/files/${value}` : "" });
    const file = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", "data-for": name, "aria-label": label });
    const remove = h("button", { class: "btn sm danger", type: "button", hidden: !value, onclick: () => { hidden.value = ""; file.value = ""; preview.hidden = remove.hidden = true; dirty = true; } }, "Remove");
    return h("div", { class: "field" }, h("label", { class: "field" }, label, file), hidden, h("div", { class: "row" }, preview, remove), opts.hint && h("small", {}, opts.hint));
  }
  if (type === "bool") return h("label", { class: "check" }, h("input", { type: "checkbox", name, checked: !!value }), label);
  let input;
  if (type === "textarea") input = h("textarea", { name, rows: 4, value: value ?? "", maxLength: opts.max || 3000 });
  else if (type === "select") {
    input = h("select", { name }, opts.options.map(([v, l]) => h("option", { value: v }, l)));
    input.value = value ?? opts.options[0][0];
  } else input = h("input", { name, type, value: value ?? "", required: !!opts.required, step: type === "number" ? "any" : null, min: type === "number" && name !== "sort" ? 0 : null });
  return h("label", { class: "field" + (type === "textarea" ? " wide" : "") }, label, input, opts.hint && h("small", {}, opts.hint));
}
function values(form, fields) {
  return Object.fromEntries(fields.map(([name, , type]) => {
    const el = form.elements.namedItem(name);
    return [name, type === "bool" ? el.checked : type === "image" ? (el.value ? Number(el.value) : null) : el.value];
  }));
}

async function compress(file, maxSide = 900) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => { throw new Error("This image could not be opened (use JPG or PNG)"); });
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const canvas = h("canvas", { width: Math.round(bmp.width * scale), height: Math.round(bmp.height * scale) });
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.82));
}

async function uploadImage(file) {
  const fd = new FormData();
  fd.append("file", await compress(file), "photo.jpg");
  return (await api("/api/admin/upload-image", "POST", fd)).id;
}

/* Edit dialog used by every list. `image` = [field name, label] */
function edit(title, fields, record, save, image) {
  let imageId = image ? record[image[0]] || null : null;
  const preview = h("img", { class: "thumb", alt: "", hidden: !imageId, src: imageId ? `/api/public/files/${imageId}` : "" });
  const file = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp" });
  const submit = h("button", { class: "btn primary", type: "submit" }, "Save");
  const form = h("form", { onsubmit: (e) => {
    e.preventDefault();
    busy(submit, async () => {
      if (image && file.files[0]) imageId = await uploadImage(file.files[0]);
      await save({ ...values(form, fields), ...(image ? { [image[0]]: imageId } : {}) });
      dialog.close(); toast("Saved"); render();
    });
  } },
    h("h2", {}, title), h("div", { class: "grid", style: "margin:16px 0" }, fields.map((f) => field(f, record[f[0]])),
      image && h("div", { class: "field wide" }, h("label", { class: "field" }, image[1], file),
        h("div", { class: "row" }, preview, imageId && h("button", { class: "btn sm danger", type: "button", onclick: (e) => { imageId = null; preview.hidden = true; e.target.remove(); } }, "Remove image")))),
    h("div", { class: "row end" }, h("button", { class: "btn", type: "button", onclick: () => dialog.close() }, "Cancel"), submit));
  dialog.replaceChildren(h("div", { class: "sheet-body" }, form));
  dialog.showModal();
}

/* ---- screens ---- */
function showLogin() {
  clearInterval(poller); lastId = null; pending = 0;
  const submit = h("button", { class: "btn primary", type: "submit" }, "Login");
  app.replaceChildren(h("form", { class: "login card", onsubmit: (e) => {
    e.preventDefault();
    const f = e.target.elements;
    busy(submit, async () => {
      const d = await api("/api/auth/login", "POST", { username: f.username.value, password: f.password.value });
      csrf = d.csrf; await boot();
    });
  } }, brand({}), h("h2", {}, "Admin login"), h("p", { class: "muted" }, "Manage your store website."),
    h("label", { class: "field" }, "Username", h("input", { name: "username", autocomplete: "username", required: true })),
    h("label", { class: "field" }, "Password", h("input", { name: "password", type: "password", autocomplete: "current-password", required: true })),
    submit, h("a", { href: "/" }, "Back to website")));
  request("/api/public/site").then((d) => $(".login .abrand")?.replaceWith(brand(d.settings))).catch(() => {});
}

const TABS = [["dashboard", "Home", "home"], ["appointments", "Appointments", "calendar"], ["stock", "Medicines", "pill"],
  ["blocks", "Page content", "layers"], ["profile", "Store profile", "grid"], ["licences", "Licences", "shield"], ["pharmacists", "Pharmacists", "user"],
  ["design", "Design and sections", "brush"], ["security", "Security and backup", "lock"]];
const MAIN_TABS = 4;
let pending = 0;
let poller = null;
let lastId = null;

const title = (id) => TABS.find((x) => x[0] === id)[1];
function paintBadges() {
  for (const b of $$("[data-badge]")) { b.textContent = pending > 99 ? "99+" : pending; b.hidden = !pending; }
}
async function checkBookings() {
  if (document.hidden) return;
  try {
    const d = await api("/api/admin/appointments/summary");
    pending = d.pending;
    paintBadges();
    if (lastId !== null && d.last_id > lastId && d.enabled) {
      toast("New appointment request");
      if (tab === "appointments" && !dirty && !$("dialog[open]")) render();
    }
    lastId = d.last_id;
  } catch { /* try again on the next round */ }
}

async function logout() { await api("/api/admin/logout", "POST"); showLogin(); }

function navButton([id, label, ic], cls = "tab") {
  return h("button", { class: cls, type: "button", "aria-current": id === tab ? "page" : null, onclick: () => go(id) },
    icon(ic, 20), h("span", {}, cls === "dock" && id === "appointments" ? "Bookings" : label),
    id === "appointments" && h("em", { class: "count", "data-badge": "1", hidden: !pending }, pending));
}

function moreMenu() {
  let sheet;
  const item = (ic, label, run, cls = "") => h("button", { class: "menu-item " + cls, type: "button", onclick: () => { sheet.close(); setTimeout(run, 60); } }, icon(ic), label);
  sheet = openSheet("More", h("div", { class: "menu" },
    TABS.slice(MAIN_TABS).map(([id, label, ic]) => item(ic, label, () => go(id))),
    item("external", "View website", () => window.open("/", "_blank", "noopener")),
    item("sun", "Light or dark theme", toggleTheme),
    item("logout", "Log out", () => busy(null, logout), "danger")));
}

function brand(s = settings) {
  return h("div", { class: "abrand" }, h("img", { src: s.logo_id ? `/api/public/files/${s.logo_id}` : "/assets/favicon.svg", alt: "", width: 32, height: 32 }), h("b", {}, s.store_name || "Admin panel"));
}

function go(next) {
  if (dirty && !confirm("You have unsaved changes. Leave anyway?")) return;
  tab = next; dirty = false; render();
}

async function render() {
  const main = h("main", { class: "main" }, h("div", { class: "card" }, h("span", { class: "sk" }), h("br"), h("span", { class: "sk", style: "width:60%" })));
  const current = tab;
  app.replaceChildren(h("div", { class: "layout" },
    h("aside", {}, brand(), TABS.map((x) => navButton(x)),
      h("div", { class: "foot" }, h("a", { class: "btn sm", href: "/", target: "_blank" }, icon("external", 16), "View website"),
        h("button", { class: "btn sm", type: "button", onclick: toggleTheme }, icon("sun", 16), "Theme"),
        h("button", { class: "btn sm danger", type: "button", onclick: (e) => busy(e.currentTarget, logout) }, icon("logout", 16), "Log out"))),
    h("header", { class: "appbar" }, brand(), h("h1", {}, title(current))),
    main,
    h("nav", { class: "dockbar", "aria-label": "Admin sections" }, TABS.slice(0, MAIN_TABS).map((x) => navButton(x, "dock")),
      h("button", { class: "dock", type: "button", "aria-current": TABS.findIndex((x) => x[0] === current) >= MAIN_TABS ? "page" : null, onclick: moreMenu }, icon("menu", 20), h("span", {}, "More")))));
  try {
    settings = await api("/api/admin/settings");
    document.documentElement.style.setProperty("--accent", settings.accent);
    for (const el of $$(".abrand")) el.replaceWith(brand());
    const parts = await SCREENS[current]();
    if (current === tab) main.replaceChildren(...parts.filter(Boolean));
  } catch (e) {
    if (e.status !== 401) main.replaceChildren(h("div", { class: "card" }, e.message, " ", h("button", { class: "btn sm", onclick: render }, "Retry")));
  }
}

function settingsForm(title, fields, hint) {
  const submit = h("button", { class: "btn primary", type: "submit" }, "Save changes");
  return h("form", { class: "card", oninput: () => { dirty = true; }, onsubmit: (e) => {
    e.preventDefault();
    const form = e.target;
    busy(submit, async () => {
      for (const input of $$("input[data-for]", form)) {
        if (input.files[0]) form.elements.namedItem(input.dataset.for).value = await uploadImage(input.files[0]);
      }
      settings = await api("/api/admin/settings", "PUT", values(form, fields));
      dirty = false; document.documentElement.style.setProperty("--accent", settings.accent); toast("Saved"); render();
    });
  } }, h("h2", {}, title), hint && h("p", { class: "muted" }, hint),
    h("div", { class: "grid", style: "margin:18px 0" }, fields.map((f) => field(f, settings[f[0]]))), h("div", { class: "row end" }, submit));
}

async function listScreen(res, title, fields, line, image, defaults = {}, hint = "") {
  const rows = await api(`/api/admin/${res}`);
  const open = (r) => edit(r.id ? "Edit" : "Add new", fields, r, (data) => api(`/api/admin/${res}${r.id ? "/" + r.id : ""}`, r.id ? "PUT" : "POST", data), image);
  return [h("div", { class: "card" },
    h("div", { class: "row" }, h("h2", { class: "grow" }, title), h("button", { class: "btn primary", onclick: () => open({ ...defaults }) }, "+ Add")),
    hint && h("p", { class: "muted" }, hint),
    h("div", { class: "list", style: "margin-top:16px" }, rows.length ? rows.map((r) => h("div", { class: "item" },
      (r.photo_id || r.image_id) && h("img", { class: "thumb", src: `/api/public/files/${r.photo_id || r.image_id}`, alt: "" }),
      h("div", { class: "grow" }, line(r)),
      h("div", { class: "acts" }, h("button", { class: "btn sm", onclick: () => open(r) }, "Edit"),
        h("button", { class: "btn sm danger", onclick: (e) => confirm("Delete this item?") && busy(e.target, async () => { await api(`/api/admin/${res}/${r.id}`, "DELETE"); toast("Deleted"); render(); }) }, "Delete"))))
      : h("p", { class: "muted" }, "Nothing here yet.")))];
}

const MED_FIELDS = [["name", "Brand name", "text", { required: true }], ["generic", "Generic name"], ["manufacturer", "Manufacturer"],
  ["strength", "Strength"], ["form", "Form"], ["pack", "Pack"],
  ["schedule", "Schedule", "select", { options: [["", "OTC / none"], ["G", "G"], ["H", "H"], ["H1", "H1"], ["X", "X"]] }],
  ["qty", "Quantity", "number"], ["mrp", "MRP", "number"], ["ptr", "PTR", "number"], ["ptc", "PTC", "number"]];

const MED_IMAGE = ["image_id", "Medicine photo (optional)"];

function importCard() {
  const file = h("input", { type: "file", accept: ".csv,.xlsx" });
  const mode = h("select", { "aria-label": "Import mode" }, h("option", { value: "replace" }, "Replace: this is the full stock list (weekly update)"),
    h("option", { value: "merge" }, "Merge: only add or update these medicines"));
  const out = h("div", {});
  const send = async (commit) => {
    if (!file.files[0]) throw new Error("Choose a CSV or Excel file first");
    const fd = new FormData();
    fd.append("file", file.files[0]); fd.append("mode", mode.value); fd.append("commit", commit ? "1" : "0");
    return api("/api/admin/stock/import", "POST", fd);
  };
  const reset = () => out.replaceChildren();
  file.addEventListener("change", reset); mode.addEventListener("change", reset);
  const preview = h("button", { class: "btn primary", onclick: (e) => busy(e.target, async () => {
    reset();
    const d = await send(false);
    const apply = h("button", { class: "btn primary", disabled: !d.valid || (mode.value === "replace" && d.error_count > 0),
      onclick: () => busy(apply, async () => {
        if (mode.value === "replace" && !confirm(`The old list will be replaced by ${d.valid} medicines. Continue?`)) return;
        await send(true); toast("Stock updated"); render();
      }) }, "Confirm & publish");
    out.replaceChildren(h("p", {}, h("span", { class: "badge ok" }, `${d.valid} valid`), " ", h("span", { class: d.error_count ? "badge bad" : "badge" }, `${d.error_count} errors`), " ",
      d.combined ? h("span", { class: "badge" }, `${d.combined} duplicate/batch rows combined`) : ""),
      d.ignored.length ? h("p", { class: "muted" }, "These columns will be ignored: " + d.ignored.join(", ")) : "",
      ...d.errors.map((x) => h("p", { class: "muted" }, `Row ${x.row}: ${x.error}`)),
      h("div", { class: "table-wrap" }, h("table", {}, h("thead", {}, h("tr", {}, ["Brand", "Generic", "Qty", "MRP"].map((c) => h("th", {}, c)))),
        h("tbody", {}, d.sample.map((m) => h("tr", {}, [m.name, m.generic, m.qty ?? "—", m.mrp ?? "—"].map((c) => h("td", {}, c))))))),
      h("div", { class: "row end", style: "margin-top:12px" }, apply));
  }) }, "Preview");
  return h("div", { class: "card" }, h("h2", {}, "Weekly stock upload (Excel / CSV)"),
    h("p", { class: "muted" }, "Only stock columns are read. Files with patient, bill or prescription columns are rejected."),
    h("div", { class: "row", style: "margin:14px 0" }, h("a", { class: "btn sm", href: "/api/admin/stock/template.xlsx" }, "Excel template"),
      h("a", { class: "btn sm", href: "/api/admin/stock/template.csv" }, "CSV template"), h("a", { class: "btn sm", href: "/api/admin/stock/export.xlsx" }, "Current stock export")),
    h("div", { class: "grid" }, file, mode), h("div", { class: "row end", style: "margin:12px 0" }, preview), out);
}

function medicineList() {
  const view = { q: "", page: 1, seq: 0 };
  const body = h("div", { class: "list" });
  const pager = h("div", { class: "pager" });
  const save = (id) => (data) => api(`/api/admin/medicines${id ? "/" + id : ""}`, id ? "PUT" : "POST", data);
  async function load() {
    const seq = ++view.seq;
    body.replaceChildren(h("span", { class: "sk", style: "height:64px" }), h("span", { class: "sk", style: "height:64px" }));
    try {
      const d = await api(`/api/admin/medicines?${new URLSearchParams({ q: view.q, page: view.page })}`);
      if (seq !== view.seq) return;
      body.replaceChildren(...d.items.map((m) => h("div", { class: "item" },
        m.image_id ? h("img", { class: "thumb", src: `/api/public/files/${m.image_id}`, alt: "" }) : h("div", { class: "thumb ph" }, icon("pill")),
        h("div", { class: "grow" }, h("b", {}, m.name, " ", m.strength), h("div", { class: "muted" }, [m.generic, m.manufacturer].filter(Boolean).join(", ")),
          h("div", { class: "tags" }, h("span", { class: `badge ${m.in_stock ? "ok" : "bad"}` }, m.in_stock ? "In stock" : "Out of stock"),
            m.schedule && h("span", { class: "badge warn" }, `Schedule ${m.schedule}`), m.qty !== null && h("span", { class: "badge" }, `Qty ${m.qty}`), m.mrp !== null && h("span", { class: "badge" }, `MRP ₹${m.mrp}`))),
        h("div", { class: "acts" }, h("button", { class: "btn sm", onclick: () => edit("Edit medicine", MED_FIELDS, m, save(m.id), MED_IMAGE) }, "Edit"),
          h("button", { class: "btn sm danger", onclick: (e) => confirm(`Delete ${m.name}?`) && busy(e.target, async () => { await api(`/api/admin/medicines/${m.id}`, "DELETE"); load(); }) }, "Delete")))));
      if (!d.items.length) body.replaceChildren(h("p", { class: "muted" }, "No medicines found."));
      pager.replaceChildren(h("button", { class: "btn sm", disabled: d.page <= 1, onclick: () => { view.page--; load(); } }, "Previous"),
        h("span", { class: "muted" }, `Page ${d.page} of ${d.pages} (${d.total})`),
        h("button", { class: "btn sm", disabled: d.page >= d.pages, onclick: () => { view.page++; load(); } }, "Next"));
    } catch (e) { toast(e.message, true); }
  }
  load();
  const search = debounce((q) => { view.q = q; view.page = 1; load(); }, 300);
  return h("div", { class: "card" },
    h("div", { class: "row" }, h("h2", { class: "grow" }, "Medicines"), h("button", { class: "btn", onclick: () => edit("New medicine", MED_FIELDS, {}, save(), MED_IMAGE) }, "+ Add"),
      h("button", { class: "btn primary", onclick: (e) => confirm("Have you checked the full list and is it correct today? 'Last Updated' will change to today.") && busy(e.target, async () => { await api("/api/admin/stock/confirm", "POST"); toast("Confirmed"); }) }, "Confirm full list")),
    h("p", { class: "muted" }, "Editing one medicine does not change the public 'Last Updated' date. Check the full list and press Confirm, or upload with Replace."),
    h("input", { type: "search", placeholder: "Search…", "aria-label": "Search medicines", style: "margin:14px 0", oninput: (e) => search(e.target.value) }),
    body, pager);
}

const ACTIVITY = { "booking.add": "Appointment added", "booking.update": "Appointment updated", "booking.delete": "Appointment deleted", "booking.on": "Online booking switched on",
  "booking.off": "Online booking switched off", "booking.settings": "Booking hours changed", "booking.closed": "Days marked closed", "booking.reopen": "Day reopened", "booking.purge": "Old appointments removed" };
const activity = (a) => ACTIVITY[a] || a.replace(/[._]/g, " ").replace(/^./, (c) => c.toUpperCase());

const SCREENS = {
  async dashboard() {
    const d = await api("/api/admin/overview");
    const done = d.checklist.filter((c) => c.done).length;
    const stat = (v, l) => h("div", { class: "card stat" }, h("b", {}, v), h("span", { class: "muted" }, l));
    const act = (action, data) => (e) => busy(e.target, async () => { await api(`/api/admin/content/${action}`, "POST", data); toast("Done"); render(); });
    return [
      settings.demo_mode && h("div", { class: "card", style: "border-color:var(--warn)" }, h("h2", {}, "Demo data is showing"),
        h("p", { class: "muted" }, "The website shows a DEMO banner. Before entering real details, clear all content. This removes store details, licences, pharmacists, medicines, page content and images."),
        h("button", { class: "btn danger", style: "margin-top:10px", onclick: (e) => confirm("Delete ALL website content? This cannot be undone.") && act("clear", { confirm: "CLEAR" })(e) }, "Clear all content and start fresh")),
      !settings.demo_mode && !settings.store_name && !d.stats.total && h("div", { class: "card" }, h("p", {}, "The website is empty. "), h("button", { class: "btn", onclick: act("demo", {}) }, "Load demo data")),
      (d.age_days === null || d.age_days > 7) && h("div", { class: "card", style: "border-color:var(--warn)" }, h("b", {}, d.age_days === null ? "The stock list is not published yet." : `Stock ${d.age_days} days old. A weekly update is required.`), " ", h("button", { class: "btn sm", onclick: () => go("stock") }, "Update now")),
      h("div", { class: "grid two" }, stat(d.stats.total, "Total medicines"), stat(d.stats.available, "Available"), stat(d.stats.rx, "Schedule H / H1 / X"), stat(d.updated_at ? fmtDate(d.updated_at.slice(0, 10)) : "—", "Last stock update")),
      h("div", { class: "card" }, h("h2", {}, `Compliance checklist: ${done}/${d.checklist.length}`),
        h("div", { class: "progress", style: "margin:12px 0" }, h("i", { style: `width:${(done / d.checklist.length) * 100}%` })),
        h("div", { class: "list" }, d.checklist.map((c) => h("div", { class: "row" }, h("span", { class: `badge ${c.done ? "ok" : "bad"}` }, c.done ? "Done" : "Pending"), h("span", { class: "grow" }, c.label), !c.done && h("button", { class: "btn sm", onclick: () => go(c.tab) }, "Fix")))),
        h("p", { class: "muted", style: "margin-top:12px" }, "This checklist only looks at the data you entered; it is not a legal certificate. Confirm requirements with your Drug Inspector.")),
      h("div", { class: "card" }, h("h2", {}, "Counter QR code"), h("p", { class: "muted" }, d.url),
        h("div", { class: "row", style: "margin-top:10px" }, h("img", { src: "/api/public/qr.svg", width: 130, height: 130, alt: "QR code" }), h("a", { class: "btn primary", href: "/poster", target: "_blank" }, "Print poster"), h("a", { class: "btn", href: "/api/public/qr.svg?download=1" }, "Download QR"))),
      h("div", { class: "card" }, h("h2", {}, "Recent activity"), h("div", { class: "list" }, d.audit.map((a) => h("div", { class: "log" }, h("b", {}, activity(a.action)), h("span", { class: "muted" }, [a.detail, fmtDate(a.ts)].filter(Boolean).join(", ")))))),
    ];
  },
  profile: async () => [settingsForm("Store profile", [
    ["logo_id", "Store logo", "image", { hint: "Square image works best" }], ["hero_id", "Main store photo", "image", { hint: "Shown at the top of the website" }],
    ["store_name", "Registered store name (as on licence)"], ["store_name_hi", "Store name (Hindi, optional)"], ["licence_holder", "Licence holder name"],
    ["address", "Full shop address", "textarea", { max: 400 }], ["phone", "Phone", "tel"], ["whatsapp", "WhatsApp", "tel"], ["email", "Email", "email"],
    ["map_url", "Google Maps link", "url"], ["hours", "Timings", "textarea", { max: 500 }], ["tagline", "Tagline"], ["tagline_hi", "Tagline (Hindi)"],
    ["gstin", "GSTIN (record only, not public)"], ["site_url", "Website address (the QR code opens this)", "url", { hint: "Leave empty to use the Vercel address" }]])],
  licences: () => listScreen("licences", "Drug licences", [["form", "Form", "text", { required: true, hint: "For example: Form 20, Form 21" }], ["number", "Licence number", "text", { required: true }], ["valid_upto", "Valid up to", "date"], ["sort", "Order", "number"]],
    (r) => [h("b", {}, r.form), ` · ${r.number}`, r.valid_upto && h("div", { class: "muted" }, "Valid up to " + fmtDate(r.valid_upto))], null),
  pharmacists: () => listScreen("pharmacists", "Registered pharmacists", [["name", "Full name", "text", { required: true }], ["reg_no", "Registration number", "text", { required: true }], ["qualification", "Qualification"], ["timing", "Duty timing"], ["sort", "Order", "number"]],
    (r) => [h("b", {}, r.name), h("div", { class: "muted" }, "Reg. " + r.reg_no)], ["photo_id", "Clear photo of the pharmacist"]),
  stock: async () => [importCard(), medicineList()],
  blocks: () => listScreen("blocks", "Page content", [["type", "Type", "select", { options: [["notice", "Notice (shown at the top)"], ["section", "Custom section / feature"], ["service", "Service"], ["faq", "FAQ"], ["gallery", "Store photo (gallery)"]] }],
    ["title", "Title", "text", { required: true }], ["body", "Details", "textarea"], ["title_hi", "Title (Hindi)"], ["body_hi", "Details (Hindi)", "textarea"],
    ["link", "Link (https://…)", "url"], ["link_label", "Link button text"], ["sort", "Order", "number"], ["visible", "Show on website", "bool"]],
    (r) => [h("b", {}, r.title), " ", h("span", { class: "badge" }, r.type), " ", !r.visible && h("span", { class: "badge warn" }, "Hidden")], ["image_id", "Image (required for store photos)"], { visible: 1, type: "notice" },
    "Add notices, services, FAQs, photos and your own sections to the website."),
  design: async () => [settingsForm("Design & sections", [
    ["accent", "Theme colour", "color"], ["show_stock", "Show medicine stock section", "bool"], ["show_qty", "Show stock quantity to public", "bool"],
    ["show_mrp", "Show MRP", "bool"], ["hospital_mode", "Hospital pharmacy mode (PTR + PTC public)", "bool"], ["show_manas", "MANAS 1933 helpline", "bool"],
    ["show_cctv", "CCTV surveillance notice", "bool"], ["show_hindi", "Offer a Hindi language button", "bool"], ["complaint_url", "Medicine complaint portal link", "url", { hint: "Use only the official link" }]],
    "Keep Hospital mode off for a retail store, otherwise your purchase price (PTR) becomes public.")],
  async security() {
    const submit = h("button", { class: "btn primary", type: "submit" }, "Change password");
    return [h("form", { class: "card", onsubmit: (e) => {
      e.preventDefault();
      const f = e.target;
      busy(submit, async () => {
        csrf = (await api("/api/admin/password", "POST", { current: f.elements.current.value, new: f.elements.new.value })).csrf;
        f.reset(); toast("Password changed");
      });
    } }, h("h2", {}, "Password"), h("div", { class: "grid", style: "margin:16px 0" },
      h("label", { class: "field" }, "Current password", h("input", { name: "current", type: "password", required: true, autocomplete: "current-password" })),
      h("label", { class: "field" }, "New password (10+)", h("input", { name: "new", type: "password", required: true, minLength: 10, autocomplete: "new-password" }))), submit),
      h("div", { class: "card" }, h("h2", {}, "Backup"), h("p", { class: "muted" }, "All data in one JSON file. Download it once a month and keep it safe."), h("a", { class: "btn", style: "margin-top:12px", href: "/api/admin/backup.json" }, "Download backup"))];
  },
};

async function boot() {
  tab = "dashboard"; dirty = false;
  await render();
  clearInterval(poller);
  checkBookings();
  poller = setInterval(checkBookings, 45000);
}
window.addEventListener("beforeunload", (e) => { if (dirty) e.preventDefault(); });
document.addEventListener("DOMContentLoaded", async () => {
  try { csrf = (await api("/api/auth/me")).csrf; await boot(); }
  catch (e) { showLogin(); if (e.status !== 401) toast(e.message, true); }
});
