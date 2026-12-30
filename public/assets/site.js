const T = {
  en: { licensed: "Licensed pharmacy", stock: "Medicine stock", licence: "Licence & address", pharmacist: "Registered pharmacist",
    contact: "Contact & timings", holder: "Licence holder", address: "Shop address", lic: "Drug licence", valid: "valid up to",
    reg: "Registration no.", qual: "Qualification", duty: "Duty hours", updated: "Last Updated", notyet: "Not updated yet",
    stale: "Weekly update pending: please confirm availability at the counter", search: "Search brand, salt or company…",
    all: "All", available: "Available", out: "Out of stock", rx: "Prescription (H/H1/X)", medicine: "Medicine", status: "Status",
    qty: "Quantity", none: "No medicine found.", retry: "Retry", prev: "Previous", next: "Next", call: "Call", whatsapp: "WhatsApp",
    directions: "Directions", email: "Email", hours: "Timings", listed: "Medicines listed", pharm: "Pharmacists", notices: "Notices",
    services: "Our services", gallery: "Our store", demo: "DEMO DATA: sample content for preview only. Not a real medical store, licence or pharmacist.", faq: "Common questions", details: "Information", soon: "Details are being added.",
    qr: "Scan to open this website", poster: "Print counter poster", cctv: "This premises is under CCTV surveillance.",
    manas: "MANAS: National Narcotics Helpline", manasText: "Toll-free help and reporting for drug abuse.", complaint: "Medicine complaint portal",
    rxNote: "Schedule H, H1 and X medicines are sold only on a valid prescription.",
    disclaimer: "This website is for public information. Medicines are not sold online here. Availability can change; confirm at the counter.",
    results: "medicines", error: "Could not load. Check your internet connection." },
  hi: { licensed: "लाइसेंस प्राप्त मेडिकल स्टोर", stock: "दवा स्टॉक", licence: "लाइसेंस और पता", pharmacist: "पंजीकृत फार्मासिस्ट",
    contact: "संपर्क और समय", holder: "लाइसेंस धारक", address: "दुकान का पता", lic: "ड्रग लाइसेंस", valid: "वैधता",
    reg: "पंजीकरण संख्या", qual: "योग्यता", duty: "ड्यूटी समय", updated: "अंतिम अपडेट", notyet: "अभी अपडेट नहीं हुआ",
    stale: "साप्ताहिक अपडेट बाकी है: उपलब्धता काउंटर पर पूछ लें", search: "ब्रांड, साल्ट या कंपनी खोजें…",
    all: "सभी", available: "उपलब्ध", out: "स्टॉक में नहीं", rx: "पर्ची वाली (H/H1/X)", medicine: "दवा", status: "स्थिति",
    qty: "मात्रा", none: "कोई दवा नहीं मिली।", retry: "फिर कोशिश करें", prev: "पिछला", next: "अगला", call: "कॉल करें", whatsapp: "व्हाट्सऐप",
    directions: "रास्ता", email: "ईमेल", hours: "खुलने का समय", listed: "सूची में दवाएं", pharm: "फार्मासिस्ट", notices: "सूचनाएं",
    services: "हमारी सेवाएं", gallery: "हमारी दुकान", demo: "डेमो डेटा: केवल दिखाने के लिए। यह असली दुकान, लाइसेंस या फार्मासिस्ट नहीं है।", faq: "आम सवाल", details: "जानकारी", soon: "जानकारी जोड़ी जा रही है।",
    qr: "वेबसाइट खोलने के लिए स्कैन करें", poster: "काउंटर पोस्टर प्रिंट करें", cctv: "यह परिसर CCTV निगरानी में है।",
    manas: "मानस: राष्ट्रीय नारकोटिक्स हेल्पलाइन", manasText: "नशे से जुड़ी मदद और सूचना के लिए टोल-फ्री।", complaint: "दवा शिकायत पोर्टल",
    rxNote: "शेड्यूल H, H1 और X दवाएं केवल डॉक्टर की पर्ची पर मिलती हैं।",
    disclaimer: "यह वेबसाइट सार्वजनिक जानकारी के लिए है। यहां दवाओं की ऑनलाइन बिक्री नहीं होती। उपलब्धता बदल सकती है; काउंटर पर पुष्टि करें।",
    results: "दवाएं", error: "लोड नहीं हुआ। इंटरनेट जांचें।" },
};
let lang = "en";
let site = null;
const view = { q: "", filter: "", page: 1, seq: 0 };
const t = (k) => T[lang][k];
const tx = (o, k) => (lang === "hi" && o[`${k}_hi`]) || o[k];
const fileUrl = (id) => `/api/public/files/${id}`;

const reveal = new IntersectionObserver((es) => es.forEach((e) => {
  if (e.isIntersecting) { e.target.classList.add("in"); reveal.unobserve(e.target); }
}), { threshold: 0.05 });

function section(id, title, ...kids) {
  const el = h("section", { id, class: "reveal" }, h("div", { class: "wrap" }, title && h("h2", {}, title), ...kids));
  reveal.observe(el);
  return el;
}
const cardTitle = (ic, text) => h("h3", {}, icon(ic), text);
const pair = (label, value) => value && h("div", {}, h("dt", {}, label), h("dd", {}, value));
const link = (cls, href, ic, label) => h("a", { class: cls, href, target: href.startsWith("http") ? "_blank" : null, rel: "noopener" }, icon(ic, 18), label);

function contactLinks(s, primaryFirst) {
  const digits = s.whatsapp.replace(/\D/g, "").replace(/^0+/, "");
  return [
    s.phone && link(primaryFirst ? "btn primary" : "btn", `tel:${s.phone.replace(/[^+\d]/g, "")}`, "phone", t("call")),
    digits && link("btn", `https://wa.me/${digits.length === 10 ? "91" + digits : digits}`, "chat", t("whatsapp")),
    s.map_url && link("btn", s.map_url, "pin", t("directions")),
  ].filter(Boolean);
}

function hero() {
  const s = site.settings;
  const name = tx(s, "store_name") || t("soon");
  const logo = s.logo_id ? fileUrl(s.logo_id) : "/assets/favicon.svg";
  $(".brand img").src = logo;
  $('link[rel="icon"]').href = logo;
  if (s.hero_id) $(".art").replaceChildren(h("img", { class: "heroimg", src: fileUrl(s.hero_id), alt: name }));
  document.title = s.store_name || "Medical Store";
  $("#brand").textContent = tx(s, "store_name") || "Medical Store";
  $("#eyebrow").replaceChildren(icon("shield", 14), t("licensed"));
  $("#eyebrow").hidden = !site.licences.length;
  $("#title").textContent = name;
  $("#tagline").textContent = tx(s, "tagline");
  $("#actions").replaceChildren(...[s.show_stock && link("btn primary", "#stock", "search", t("stock")), ...contactLinks(s)].filter(Boolean));
  $("#mobilebar").replaceChildren(...[...contactLinks(s, true).slice(0, 2), s.show_stock && link("btn", "#stock", "search", t("stock"))].filter(Boolean));
  const u = site.stock.updated_at;
  const stat = (value, label) => h("div", { class: "card stat" }, h("b", {}, value), h("span", { class: "muted" }, label));
  $("#stats").replaceChildren(
    stat(site.stock.count.toLocaleString("en-IN"), t("listed")),
    stat(u ? new Intl.DateTimeFormat(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(u)) : "—", t("updated")),
    stat(String(site.pharmacists.length), t("pharm")));
  $("#nav").replaceChildren(...[s.show_stock && ["#stock", t("stock")], ["#licence", t("licence")], ["#pharmacist", t("pharmacist")], ["#contact", t("contact")]]
    .filter(Boolean).map(([href, label]) => h("a", { href }, label)));
}

function infoCards() {
  const s = site.settings;
  const licence = h("div", { class: "card", id: "licence" }, cardTitle("shield", t("licence")), h("dl", {},
    pair(t("holder"), s.licence_holder),
    site.licences.map((l) => pair(`${t("lic")} · ${l.form}`, l.number + (l.valid_upto ? ` (${t("valid")} ${fmtDate(l.valid_upto, lang)})` : ""))),
    pair(t("address"), s.address),
    !s.licence_holder && !site.licences.length && !s.address && h("p", { class: "muted" }, t("soon"))));
  const people = h("div", { class: "card", id: "pharmacist" }, cardTitle("user", t("pharmacist")),
    site.pharmacists.length ? site.pharmacists.map((p, i) => h("div", { class: "person", style: i ? "margin-top:18px" : null },
      p.photo_id ? h("img", { class: "avatar", src: fileUrl(p.photo_id), alt: p.name, loading: "lazy" }) : h("div", { class: "avatar" }, icon("user", 40)),
      h("dl", {}, h("div", {}, h("dd", {}, p.name)), pair(t("reg"), p.reg_no), pair(t("qual"), p.qualification), pair(t("duty"), p.timing))))
      : h("p", { class: "muted" }, t("soon")));
  const contact = h("div", { class: "card", id: "contact" }, cardTitle("clock", t("contact")), h("dl", {},
    pair(t("hours"), s.hours), pair(t("call"), s.phone), pair(t("email"), s.email)),
    h("div", { class: "actions" }, contactLinks(s), s.email && link("btn", `mailto:${s.email}`, "mail", t("email"))));
  return section("info", null, h("div", { class: "bento" }, licence, people, contact));
}

function blockCard(b) {
  return h("article", { class: "card" + (b.type === "notice" ? " notice" : "") },
    b.image_id && h("img", { class: "blockimg", src: fileUrl(b.image_id), alt: "", loading: "lazy" }),
    h("h3", {}, b.type === "service" && icon("check"), b.type === "notice" && icon("alert"), tx(b, "title")),
    h("p", { class: "pre muted" }, tx(b, "body")),
    b.link && h("p", { style: "margin-top:14px" }, h("a", { class: "btn sm", href: b.link, target: "_blank", rel: "noopener" }, b.link_label || b.link)));
}
function blockSection(type, title) {
  const list = site.blocks.filter((b) => b.type === type);
  if (!list.length) return null;
  if (type === "faq") return section("faq", title, h("div", { class: "card" }, list.map((b) => h("details", {}, h("summary", {}, tx(b, "title")), h("p", { class: "pre" }, tx(b, "body"))))));
  return section(type, title, h("div", { class: "bento" }, list.map(blockCard)));
}

function gallerySection() {
  const list = site.blocks.filter((b) => b.type === "gallery" && b.image_id);
  if (!list.length) return null;
  return section("gallery", t("gallery"), h("div", { class: "gallery" }, list.map((b) => h("figure", { class: "card" },
    h("img", { src: fileUrl(b.image_id), alt: tx(b, "title"), loading: "lazy" }), h("figcaption", {}, tx(b, "title"))))));
}

function skeletonRows(cols) {
  return Array.from({ length: 6 }, () => h("tr", {}, Array.from({ length: cols }, () => h("td", {}, h("span", { class: "sk" })))));
}

function columns() {
  const s = site.settings;
  return [
    [t("medicine"), (m) => h("div", { class: "medrow" }, m.image_id && h("img", { class: "medimg", src: fileUrl(m.image_id), alt: "", loading: "lazy" }), h("div", { class: "med" }, h("b", {}, m.name, " ", m.strength), h("small", {}, m.generic),
      h("small", {}, [m.manufacturer, m.form, m.pack].filter(Boolean).join(" · ")), m.schedule && h("span", { class: "badge warn" }, `Schedule ${m.schedule}`)))],
    s.show_qty && [t("qty"), (m) => m.qty ?? "—", true],
    s.show_mrp && ["MRP", (m) => money(m.mrp), true],
    s.hospital_mode && ["PTR", (m) => money(m.ptr), true],
    s.hospital_mode && ["PTC", (m) => money(m.ptc), true],
    [t("status"), (m) => h("span", { class: `badge ${m.in_stock ? "ok" : "bad"}` }, m.in_stock ? t("available") : t("out"))],
  ].filter(Boolean);
}
const money = (v) => (v === null || v === undefined ? "—" : "₹" + v.toLocaleString("en-IN", { maximumFractionDigits: 2 }));

async function loadStock() {
  const body = $("#rows");
  if (!body) return;
  const cols = columns();
  const seq = ++view.seq;
  body.replaceChildren(...skeletonRows(cols.length));
  $("#pager").replaceChildren();
  try {
    const d = await request(`/api/public/medicines?${new URLSearchParams({ q: view.q, filter: view.filter, page: view.page })}`);
    if (seq !== view.seq) return; // a newer search is already running
    body.replaceChildren(...d.items.map((m) => h("tr", {}, cols.map(([label, cell, num], i) =>
      h("td", { class: num ? "num" : null, "data-l": i && num ? label : null }, cell(m))))));
    if (!d.items.length) body.replaceChildren(h("tr", {}, h("td", { colSpan: cols.length }, t("none"))));
    $("#count").textContent = `${d.total.toLocaleString("en-IN")} ${t("results")}`;
    const go = (p) => () => { view.page = p; loadStock(); $("#stock").scrollIntoView(); };
    if (d.pages > 1) $("#pager").replaceChildren(
      h("button", { class: "btn sm", disabled: d.page <= 1, onclick: go(d.page - 1) }, t("prev")),
      h("span", { class: "muted" }, `${d.page} / ${d.pages}`),
      h("button", { class: "btn sm", disabled: d.page >= d.pages, onclick: go(d.page + 1) }, t("next")));
  } catch {
    if (seq !== view.seq) return;
    body.replaceChildren(h("tr", {}, h("td", { colSpan: cols.length }, t("error"), " ", h("button", { class: "btn sm", onclick: loadStock }, t("retry")))));
  }
}

function stockSection() {
  if (!site.settings.show_stock) return null;
  const u = site.stock.updated_at;
  const search = debounce((v) => { view.q = v; view.page = 1; loadStock(); }, 300);
  const chips = [["", "all"], ["available", "available"], ["out", "out"], ["rx", "rx"]].map(([value, key]) =>
    h("button", { class: "chip", type: "button", "aria-pressed": String(view.filter === value), onclick: (e) => {
      view.filter = value; view.page = 1;
      $$(".chip").forEach((c) => c.setAttribute("aria-pressed", "false"));
      e.currentTarget.setAttribute("aria-pressed", "true"); loadStock();
    } }, t(key)));
  return section("stock", t("stock"),
    h("div", { class: "updated" },
      h("span", { class: `badge ${site.stock.stale ? "warn" : "ok"}` }, icon("clock", 13), `${t("updated")}: ${u ? fmtDate(u, lang) : t("notyet")}`),
      site.stock.stale && h("span", { class: "muted" }, t("stale"))),
    h("div", { class: "tools" },
      h("div", { class: "searchbox" }, icon("search"), h("input", { type: "search", value: view.q, placeholder: t("search"), "aria-label": t("search"), maxLength: 80, oninput: (e) => search(e.target.value) })),
      h("div", { class: "chips" }, chips)),
    h("div", { class: "card" }, h("div", { class: "table-wrap" }, h("table", { class: "stocktable" },
      h("thead", {}, h("tr", {}, columns().map(([label, , num]) => h("th", { class: num ? "num" : null }, label)))),
      h("tbody", { id: "rows", "aria-live": "polite" }))),
      h("div", { class: "muted", id: "count" }), h("div", { class: "pager", id: "pager" })),
    h("p", { class: "muted", style: "margin-top:10px" }, t("rxNote")));
}

function render() {
  const s = site.settings;
  lang = s.show_hindi && store.get("lang") === "hi" ? "hi" : "en";
  $("#lang").hidden = !s.show_hindi;
  $("#demo").hidden = !s.demo_mode;
  $("#demo").textContent = t("demo");
  if (s.demo_mode && !$('meta[name="robots"]')) document.head.append(h("meta", { name: "robots", content: "noindex" }));
  document.documentElement.lang = lang;
  document.documentElement.style.setProperty("--accent", s.accent);
  $("#lang").textContent = lang === "hi" ? "English" : "हिंदी";
  hero();
  const safety = (s.show_manas || s.complaint_url || s.show_cctv) && section("safety", null, h("div", { class: "card manas" },
    h("div", {}, s.show_manas && [h("h3", {}, icon("phone"), `${t("manas")} 1933`), h("p", { class: "muted" }, t("manasText"))],
      s.show_cctv && h("p", {}, icon("camera", 16), " ", t("cctv"))),
    h("div", { class: "actions", style: "margin:0" }, s.show_manas && link("btn primary", "tel:1933", "phone", "1933"),
      s.complaint_url && link("btn", s.complaint_url, "alert", t("complaint")))));
  const qr = section("qr", null, h("div", { class: "card qr" },
    h("img", { src: "/api/public/qr.svg", alt: "QR code", loading: "lazy" }),
    h("div", {}, h("h3", {}, t("qr")), h("p", { class: "muted" }, site.url), h("div", { class: "actions" }, h("a", { class: "btn", href: "/poster" }, t("poster"))))));
  $("#content").replaceChildren(...[blockSection("notice", t("notices")), stockSection(), infoCards(), blockSection("service", t("services")),
    blockSection("section", t("details")), gallerySection(), blockSection("faq", t("faq")), safety, qr].filter(Boolean));
  $("#foot").replaceChildren(h("p", {}, t("disclaimer")), h("p", {}, `© ${new Date().getFullYear()} ${tx(s, "store_name") || ""} · `, h("a", { href: "/admin", rel: "nofollow" }, "Admin")));
  loadStock();
}

async function start() {
  try {
    site = await request("/api/public/site");
    render();
    if (location.hash) $(location.hash.replace(/[^#\w-]/g, ""))?.scrollIntoView();
  } catch {
    $("#title").textContent = "—";
    $("#tagline").textContent = "";
    $("#stats").replaceChildren();
    $("#content").replaceChildren(h("div", { class: "wrap card" }, h("p", {}, t("error")), h("button", { class: "btn primary", onclick: () => location.reload() }, t("retry"))));
  }
}
$("#theme").append(icon("moon", 18));
$("#theme").addEventListener("click", toggleTheme);
$("#lang").addEventListener("click", () => { store.set("lang", lang === "hi" ? "en" : "hi"); if (site) render(); });
start();
