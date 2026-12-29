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
    return [name, type === "bool" ? el.checked : el.value];
  }));
}

async function compress(file, maxSide = 900) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => { throw new Error("Yeh image khul nahi rahi (JPG/PNG use karein)"); });
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const canvas = h("canvas", { width: Math.round(bmp.width * scale), height: Math.round(bmp.height * scale) });
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.82));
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
      if (image && file.files[0]) {
        const fd = new FormData();
        fd.append("file", await compress(file.files[0]), "photo.jpg");
        imageId = (await api("/api/admin/upload-image", "POST", fd)).id;
      }
      await save({ ...values(form, fields), ...(image ? { [image[0]]: imageId } : {}) });
      dialog.close(); toast("Save ho gaya"); render();
    });
  } },
    h("h2", {}, title), h("div", { class: "grid", style: "margin:16px 0" }, fields.map((f) => field(f, record[f[0]])),
      image && h("div", { class: "field wide" }, h("label", { class: "field" }, image[1], file),
        h("div", { class: "row" }, preview, imageId && h("button", { class: "btn sm danger", type: "button", onclick: (e) => { imageId = null; preview.hidden = true; e.target.remove(); } }, "Image hatayein")))),
    h("div", { class: "row end" }, h("button", { class: "btn", type: "button", onclick: () => dialog.close() }, "Cancel"), submit));
  dialog.replaceChildren(form);
  dialog.showModal();
}

/* ---- screens ---- */
function showLogin() {
  const submit = h("button", { class: "btn primary", type: "submit" }, "Login");
  app.replaceChildren(h("form", { class: "login card", onsubmit: (e) => {
    e.preventDefault();
    const f = e.target.elements;
    busy(submit, async () => {
      const d = await api("/api/auth/login", "POST", { username: f.username.value, password: f.password.value });
      csrf = d.csrf; await boot();
    });
  } }, h("h2", {}, "Admin login"),
    h("label", { class: "field" }, "Username", h("input", { name: "username", autocomplete: "username", required: true })),
    h("label", { class: "field" }, "Password", h("input", { name: "password", type: "password", autocomplete: "current-password", required: true })),
    submit, h("a", { href: "/" }, "← Website")));
}

const TABS = [["dashboard", "Dashboard"], ["profile", "Store profile"], ["licences", "Licences"], ["pharmacists", "Pharmacists"],
  ["stock", "Medicine stock"], ["blocks", "Page content"], ["design", "Design & sections"], ["security", "Security & backup"]];

function go(next) {
  if (dirty && !confirm("Changes save nahi hue. Phir bhi aage badhein?")) return;
  tab = next; dirty = false; render();
}

async function render() {
  const main = h("div", { class: "main" }, h("div", { class: "card" }, h("span", { class: "sk" }), h("br"), h("span", { class: "sk", style: "width:60%" })));
  const current = tab;
  app.replaceChildren(h("div", { class: "layout" },
    h("aside", {}, TABS.map(([id, label]) => h("button", { class: "tab", "aria-current": id === tab ? "page" : null, onclick: () => go(id) }, label)),
      h("div", { class: "foot" }, h("a", { class: "btn sm", href: "/", target: "_blank" }, "Website dekhein"),
        h("button", { class: "btn sm", onclick: toggleTheme }, "Theme"),
        h("button", { class: "btn sm danger", onclick: (e) => busy(e.target, async () => { await api("/api/admin/logout", "POST"); showLogin(); }) }, "Logout"))),
    main));
  try {
    settings = await api("/api/admin/settings");
    document.documentElement.style.setProperty("--accent", settings.accent);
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
    busy(submit, async () => {
      settings = await api("/api/admin/settings", "PUT", values(e.target, fields));
      dirty = false; document.documentElement.style.setProperty("--accent", settings.accent); toast("Save ho gaya");
    });
  } }, h("h2", {}, title), hint && h("p", { class: "muted" }, hint),
    h("div", { class: "grid", style: "margin:18px 0" }, fields.map((f) => field(f, settings[f[0]]))), h("div", { class: "row end" }, submit));
}

async function listScreen(res, title, fields, line, image, defaults = {}, hint = "") {
  const rows = await api(`/api/admin/${res}`);
  const open = (r) => edit(r.id ? "Edit" : "Naya jodein", fields, r, (data) => api(`/api/admin/${res}${r.id ? "/" + r.id : ""}`, r.id ? "PUT" : "POST", data), image);
  return [h("div", { class: "card" },
    h("div", { class: "row" }, h("h2", { class: "grow" }, title), h("button", { class: "btn primary", onclick: () => open({ ...defaults }) }, "+ Add")),
    hint && h("p", { class: "muted" }, hint),
    h("div", { class: "list", style: "margin-top:16px" }, rows.length ? rows.map((r) => h("div", { class: "row" },
      r.photo_id && h("img", { class: "thumb", src: `/api/public/files/${r.photo_id}`, alt: "" }),
      h("div", { class: "grow" }, line(r)),
      h("button", { class: "btn sm", onclick: () => open(r) }, "Edit"),
      h("button", { class: "btn sm danger", onclick: (e) => confirm("Pakka delete karein?") && busy(e.target, async () => { await api(`/api/admin/${res}/${r.id}`, "DELETE"); toast("Delete ho gaya"); render(); }) }, "Delete")))
      : h("p", { class: "muted" }, "Abhi kuch nahi hai.")))];
}

const MED_FIELDS = [["name", "Brand name", "text", { required: true }], ["generic", "Generic name"], ["manufacturer", "Manufacturer"],
  ["strength", "Strength"], ["form", "Form"], ["pack", "Pack"],
  ["schedule", "Schedule", "select", { options: [["", "OTC / none"], ["G", "G"], ["H", "H"], ["H1", "H1"], ["X", "X"]] }],
  ["qty", "Quantity", "number"], ["mrp", "MRP", "number"], ["ptr", "PTR", "number"], ["ptc", "PTC", "number"]];

function importCard() {
  const file = h("input", { type: "file", accept: ".csv,.xlsx" });
  const mode = h("select", { "aria-label": "Import mode" }, h("option", { value: "replace" }, "Replace: yeh poori stock list hai (weekly update)"),
    h("option", { value: "merge" }, "Merge: sirf in medicines ko add/update karein"));
  const out = h("div", {});
  const send = async (commit) => {
    if (!file.files[0]) throw new Error("Pehle CSV ya Excel file chunein");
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
        if (mode.value === "replace" && !confirm(`Purani poori list hatkar ${d.valid} medicines aa jayengi. Theek hai?`)) return;
        await send(true); toast("Stock update ho gaya"); render();
      }) }, "Confirm & publish");
    out.replaceChildren(h("p", {}, h("span", { class: "badge ok" }, `${d.valid} sahi`), " ", h("span", { class: d.error_count ? "badge bad" : "badge" }, `${d.error_count} galti`), " ",
      d.combined ? h("span", { class: "badge" }, `${d.combined} duplicate/batch rows joda`) : ""),
      d.ignored.length ? h("p", { class: "muted" }, "Ye columns ignore honge: " + d.ignored.join(", ")) : "",
      ...d.errors.map((x) => h("p", { class: "muted" }, `Row ${x.row}: ${x.error}`)),
      h("div", { class: "table-wrap" }, h("table", {}, h("thead", {}, h("tr", {}, ["Brand", "Generic", "Qty", "MRP"].map((c) => h("th", {}, c)))),
        h("tbody", {}, d.sample.map((m) => h("tr", {}, [m.name, m.generic, m.qty ?? "—", m.mrp ?? "—"].map((c) => h("td", {}, c))))))),
      h("div", { class: "row end", style: "margin-top:12px" }, apply));
  }) }, "Preview");
  return h("div", { class: "card" }, h("h2", {}, "Weekly stock upload (Excel / CSV)"),
    h("p", { class: "muted" }, "Sirf stock columns padhe jate hain. Patient, bill ya prescription wale columns waali file reject hoti hai."),
    h("div", { class: "row", style: "margin:14px 0" }, h("a", { class: "btn sm", href: "/api/admin/stock/template.xlsx" }, "Excel template"),
      h("a", { class: "btn sm", href: "/api/admin/stock/template.csv" }, "CSV template"), h("a", { class: "btn sm", href: "/api/admin/stock/export.xlsx" }, "Current stock export")),
    h("div", { class: "grid" }, file, mode), h("div", { class: "row end", style: "margin:12px 0" }, preview), out);
}

function medicineList() {
  const view = { q: "", page: 1, seq: 0 };
  const body = h("tbody", {});
  const pager = h("div", { class: "pager" });
  const save = (id) => (data) => api(`/api/admin/medicines${id ? "/" + id : ""}`, id ? "PUT" : "POST", data);
  async function load() {
    const seq = ++view.seq;
    body.replaceChildren(h("tr", {}, h("td", { colSpan: 4 }, h("span", { class: "sk" }))));
    try {
      const d = await api(`/api/admin/medicines?${new URLSearchParams({ q: view.q, page: view.page })}`);
      if (seq !== view.seq) return;
      body.replaceChildren(...d.items.map((m) => h("tr", {}, h("td", {}, h("b", {}, m.name, " ", m.strength), h("div", { class: "muted" }, [m.generic, m.manufacturer, m.schedule].filter(Boolean).join(" · "))),
        h("td", { class: "num" }, m.qty ?? "—"), h("td", { class: "num" }, m.mrp ?? "—"),
        h("td", { class: "num" }, h("button", { class: "btn sm", onclick: () => edit("Medicine edit", MED_FIELDS, m, save(m.id)) }, "Edit"), " ",
          h("button", { class: "btn sm danger", onclick: (e) => confirm(`${m.name} delete karein?`) && busy(e.target, async () => { await api(`/api/admin/medicines/${m.id}`, "DELETE"); load(); }) }, "Delete")))));
      if (!d.items.length) body.replaceChildren(h("tr", {}, h("td", { colSpan: 4 }, "Koi medicine nahi.")));
      pager.replaceChildren(h("button", { class: "btn sm", disabled: d.page <= 1, onclick: () => { view.page--; load(); } }, "Previous"),
        h("span", { class: "muted" }, `${d.page} / ${d.pages} (${d.total})`),
        h("button", { class: "btn sm", disabled: d.page >= d.pages, onclick: () => { view.page++; load(); } }, "Next"));
    } catch (e) { toast(e.message, true); }
  }
  load();
  const search = debounce((q) => { view.q = q; view.page = 1; load(); }, 300);
  return h("div", { class: "card" },
    h("div", { class: "row" }, h("h2", { class: "grow" }, "Medicines"), h("button", { class: "btn", onclick: () => edit("Nayi medicine", MED_FIELDS, {}, save()) }, "+ Add"),
      h("button", { class: "btn primary", onclick: (e) => confirm("Kya aapne poori list check kar li hai aur yeh aaj sahi hai? 'Last Updated' aaj ka ho jayega.") && busy(e.target, async () => { await api("/api/admin/stock/confirm", "POST"); toast("Confirm ho gaya"); }) }, "Poori list confirm karein")),
    h("p", { class: "muted" }, "Single edit se public 'Last Updated' nahi badalta. Poori list check karke Confirm dabayein, ya Replace upload karein."),
    h("input", { type: "search", placeholder: "Search…", "aria-label": "Search medicines", style: "margin:14px 0", oninput: (e) => search(e.target.value) }),
    h("div", { class: "table-wrap" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, "Medicine"), h("th", { class: "num" }, "Qty"), h("th", { class: "num" }, "MRP"), h("th", {}, ""))), body)), pager);
}

const SCREENS = {
  async dashboard() {
    const d = await api("/api/admin/overview");
    const done = d.checklist.filter((c) => c.done).length;
    const stat = (v, l) => h("div", { class: "card stat" }, h("b", {}, v), h("span", { class: "muted" }, l));
    return [
      (d.age_days === null || d.age_days > 7) && h("div", { class: "card", style: "border-color:var(--warn)" }, h("b", {}, d.age_days === null ? "Stock list abhi publish nahi hui." : `Stock ${d.age_days} din se update nahi hua. Weekly update zaroori hai.`), " ", h("button", { class: "btn sm", onclick: () => go("stock") }, "Update karein")),
      h("div", { class: "grid" }, stat(d.stats.total, "Total medicines"), stat(d.stats.available, "Available"), stat(d.stats.rx, "Schedule H / H1 / X"), stat(d.updated_at ? fmtDate(d.updated_at.slice(0, 10)) : "—", "Last stock update")),
      h("div", { class: "card" }, h("h2", {}, `Compliance checklist: ${done}/${d.checklist.length}`),
        h("div", { class: "progress", style: "margin:12px 0" }, h("i", { style: `width:${(done / d.checklist.length) * 100}%` })),
        h("div", { class: "list" }, d.checklist.map((c) => h("div", { class: "row" }, h("span", { class: `badge ${c.done ? "ok" : "bad"}` }, c.done ? "Done" : "Baaki"), h("span", { class: "grow" }, c.label), !c.done && h("button", { class: "btn sm", onclick: () => go(c.tab) }, "Theek karein")))),
        h("p", { class: "muted", style: "margin-top:12px" }, "Yeh checklist aapke bhare hue data ko dekhti hai; legal certificate nahi hai. Final requirement apne Drug Inspector se confirm karein.")),
      h("div", { class: "card" }, h("h2", {}, "Counter QR code"), h("p", { class: "muted" }, d.url),
        h("div", { class: "row", style: "margin-top:10px" }, h("img", { src: "/api/public/qr.svg", width: 130, height: 130, alt: "QR code" }), h("a", { class: "btn primary", href: "/poster", target: "_blank" }, "Poster print karein"), h("a", { class: "btn", href: "/api/public/qr.svg?download=1" }, "QR download"))),
      h("div", { class: "card" }, h("h2", {}, "Recent activity"), h("div", { class: "table-wrap" }, h("table", {}, h("tbody", {}, d.audit.map((a) => h("tr", {}, h("td", {}, fmtDate(a.ts)), h("td", {}, a.actor), h("td", {}, a.action), h("td", {}, a.detail))))))),
    ];
  },
  profile: async () => [settingsForm("Store profile", [
    ["store_name", "Registered store name (licence jaisa)"], ["store_name_hi", "Store naam (Hindi)"], ["licence_holder", "Licence holder ka naam"],
    ["address", "Poora shop address", "textarea", { max: 400 }], ["phone", "Phone", "tel"], ["whatsapp", "WhatsApp", "tel"], ["email", "Email", "email"],
    ["map_url", "Google Maps link", "url"], ["hours", "Timings", "textarea", { max: 500 }], ["tagline", "Tagline"], ["tagline_hi", "Tagline (Hindi)"],
    ["gstin", "GSTIN (sirf record, public nahi)"], ["site_url", "Website address (QR isi ko kholega)", "url", { hint: "Khali chhodein to Vercel ka address" }]])],
  licences: () => listScreen("licences", "Drug licences", [["form", "Form", "text", { required: true, hint: "jaise Form 20, Form 21" }], ["number", "Licence number", "text", { required: true }], ["valid_upto", "Valid upto", "date"], ["sort", "Order", "number"]],
    (r) => [h("b", {}, r.form), ` · ${r.number}`, r.valid_upto && h("div", { class: "muted" }, "Valid upto " + fmtDate(r.valid_upto))], null),
  pharmacists: () => listScreen("pharmacists", "Registered pharmacists", [["name", "Naam", "text", { required: true }], ["reg_no", "Registration number", "text", { required: true }], ["qualification", "Qualification"], ["timing", "Duty timing"], ["sort", "Order", "number"]],
    (r) => [h("b", {}, r.name), h("div", { class: "muted" }, "Reg. " + r.reg_no)], ["photo_id", "Saaf photo"]),
  stock: async () => [importCard(), medicineList()],
  blocks: () => listScreen("blocks", "Page content", [["type", "Type", "select", { options: [["notice", "Notice (upar dikhega)"], ["section", "Custom section / feature"], ["service", "Service"], ["faq", "FAQ"]] }],
    ["title", "Title", "text", { required: true }], ["body", "Details", "textarea"], ["title_hi", "Title (Hindi)"], ["body_hi", "Details (Hindi)", "textarea"],
    ["link", "Link (https://…)", "url"], ["link_label", "Link button text"], ["sort", "Order", "number"], ["visible", "Website par dikhayein", "bool"]],
    (r) => [h("b", {}, r.title), " ", h("span", { class: "badge" }, r.type), " ", !r.visible && h("span", { class: "badge warn" }, "Hidden")], ["image_id", "Image (optional)"], { visible: 1, type: "notice" },
    "Yahan se notices, services, FAQ aur apne naye sections website par jodein."),
  design: async () => [settingsForm("Design & sections", [
    ["accent", "Theme colour", "color"], ["show_stock", "Medicine stock section dikhayein", "bool"], ["show_qty", "Stock ki quantity public dikhayein", "bool"],
    ["show_mrp", "MRP dikhayein", "bool"], ["hospital_mode", "Hospital pharmacy mode (PTR + PTC public)", "bool"], ["show_manas", "MANAS 1933 helpline", "bool"],
    ["show_cctv", "CCTV surveillance notice", "bool"], ["complaint_url", "Medicine complaint portal link", "url", { hint: "Official link hi daalein" }]],
    "Retail store ke liye Hospital mode band rakhein, warna aapka purchase price (PTR) public ho jayega.")],
  async security() {
    const submit = h("button", { class: "btn primary", type: "submit" }, "Password badlein");
    return [h("form", { class: "card", onsubmit: (e) => {
      e.preventDefault();
      const f = e.target;
      busy(submit, async () => {
        csrf = (await api("/api/admin/password", "POST", { current: f.elements.current.value, new: f.elements.new.value })).csrf;
        f.reset(); toast("Password badal gaya");
      });
    } }, h("h2", {}, "Password"), h("div", { class: "grid", style: "margin:16px 0" },
      h("label", { class: "field" }, "Purana password", h("input", { name: "current", type: "password", required: true, autocomplete: "current-password" })),
      h("label", { class: "field" }, "Naya password (10+)", h("input", { name: "new", type: "password", required: true, minLength: 10, autocomplete: "new-password" }))), submit),
      h("div", { class: "card" }, h("h2", {}, "Backup"), h("p", { class: "muted" }, "Poora data ek JSON file mein. Mahine mein ek baar download karke surakshit rakhein."), h("a", { class: "btn", style: "margin-top:12px", href: "/api/admin/backup.json" }, "Backup download"))];
  },
};

async function boot() { tab = "dashboard"; dirty = false; await render(); }
window.addEventListener("beforeunload", (e) => { if (dirty) e.preventDefault(); });
(async () => {
  try { csrf = (await api("/api/auth/me")).csrf; await boot(); }
  catch (e) { showLogin(); if (e.status !== 401) toast(e.message, true); }
})();
