const T = {
  en: { licensed: "Licensed pharmacy", stock: "Medicine stock", licence: "Drug licence", pharmacist: "Our pharmacists",
    contact: "Visit and contact", holder: "Licence holder", address: "Shop address", valid: "Valid up to",
    reg: "Registration", qual: "Qualification", duty: "Duty hours", updated: "Last Updated", notyet: "Not updated yet",
    stale: "Weekly update pending. Please confirm availability at the counter.", search: "Search brand, salt or company",
    all: "All", available: "Available", out: "Out of stock", rx: "Prescription only", status: "Status", generic: "Generic name", maker: "Manufacturer",
    strength: "Strength", form: "Form", pack: "Pack", schedule: "Schedule", qty: "Quantity", none: "No medicine found. Try another name or ask at the counter.", retry: "Try again",
    more: "Show more", of: "of", call: "Call", whatsapp: "WhatsApp", directions: "Directions", email: "Email", hours: "Opening hours", listed: "medicines listed",
    notices: "Notices", services: "Services at the counter", gallery: "Inside the store", faq: "Questions people ask", details: "More from our store", tab_stock: "Stock", tab_licence: "Licence",
    demo: "Demo data for preview only. Not a real store, licence or pharmacist.", soon: "Details are being added.", home: "Home", visit: "Contact",
    copy: "Copy licence number", copied: "Copied", ask: "Ask on WhatsApp", call_store: "Call the store", askText: "Hello, is this medicine available?",
    qr: "Share this website", scan: "Scan the code to open it on another phone.", poster: "Counter poster", cctv: "This premises is under CCTV surveillance.",
    manas: "MANAS, the national narcotics helpline", manasText: "Toll-free help and reporting for drug abuse.", complaint: "Medicine complaint portal",
    rxNote: "Schedule H, H1 and X medicines are sold only on a valid prescription.", close: "Close", prev: "Previous", next: "Next",
    disclaimer: "This website is for public information. Medicines are not sold online here. Availability can change, so confirm at the counter.",
    error: "Could not load. Check your internet connection." },
  hi: { licensed: "लाइसेंस प्राप्त मेडिकल स्टोर", stock: "दवा स्टॉक", licence: "ड्रग लाइसेंस", pharmacist: "हमारे फार्मासिस्ट",
    contact: "पता और संपर्क", holder: "लाइसेंस धारक", address: "दुकान का पता", valid: "वैधता",
    reg: "पंजीकरण", qual: "योग्यता", duty: "ड्यूटी समय", updated: "अंतिम अपडेट", notyet: "अभी अपडेट नहीं हुआ",
    stale: "साप्ताहिक अपडेट बाकी है। उपलब्धता काउंटर पर पूछ लें।", search: "ब्रांड, साल्ट या कंपनी खोजें",
    all: "सभी", available: "उपलब्ध", out: "स्टॉक में नहीं", rx: "पर्ची वाली", status: "स्थिति", generic: "जेनेरिक नाम", maker: "निर्माता",
    strength: "मात्रा (पावर)", form: "प्रकार", pack: "पैक", schedule: "शेड्यूल", qty: "संख्या", none: "कोई दवा नहीं मिली। दूसरा नाम खोजें या काउंटर पर पूछें।", retry: "फिर कोशिश करें",
    more: "और दिखाएं", of: "में से", call: "कॉल", whatsapp: "व्हाट्सऐप", directions: "रास्ता", email: "ईमेल", hours: "खुलने का समय", listed: "दवाएं सूची में",
    notices: "सूचनाएं", services: "काउंटर पर सेवाएं", gallery: "दुकान के अंदर", faq: "लोग अक्सर पूछते हैं", details: "हमारी दुकान से और", tab_stock: "स्टॉक", tab_licence: "लाइसेंस",
    demo: "केवल दिखाने के लिए डेमो डेटा। यह असली दुकान, लाइसेंस या फार्मासिस्ट नहीं है।", soon: "जानकारी जोड़ी जा रही है।", home: "होम", visit: "संपर्क",
    copy: "लाइसेंस नंबर कॉपी करें", copied: "कॉपी हो गया", ask: "व्हाट्सऐप पर पूछें", call_store: "दुकान पर कॉल करें", askText: "नमस्ते, क्या यह दवा उपलब्ध है?",
    qr: "यह वेबसाइट शेयर करें", scan: "दूसरे फोन पर खोलने के लिए कोड स्कैन करें।", poster: "काउंटर पोस्टर", cctv: "यह परिसर CCTV निगरानी में है।",
    manas: "मानस, राष्ट्रीय नारकोटिक्स हेल्पलाइन", manasText: "नशे से जुड़ी मदद और सूचना के लिए टोल-फ्री।", complaint: "दवा शिकायत पोर्टल",
    rxNote: "शेड्यूल H, H1 और X दवाएं केवल डॉक्टर की पर्ची पर मिलती हैं।", close: "बंद करें", prev: "पिछला", next: "अगला",
    disclaimer: "यह वेबसाइट सार्वजनिक जानकारी के लिए है। यहां दवाओं की ऑनलाइन बिक्री नहीं होती। उपलब्धता बदल सकती है, काउंटर पर पुष्टि करें।",
    error: "लोड नहीं हुआ। इंटरनेट जांचें।" },
};
let lang = "en";
let site = null;
let bookingApi = null;
const view = { q: "", filter: "", form: "", page: 1, seq: 0 };
const timers = new Set();
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const t = (k) => T[lang][k];
const tx = (o, k) => (lang === "hi" && o[`${k}_hi`]) || o[k];
const fileUrl = (id) => `/api/public/files/${id}`;
const money = (v) => (v === null || v === undefined ? null : "₹" + v.toLocaleString("en-IN", { maximumFractionDigits: 2 }));
const link = (cls, href, ic, label) => h("a", { class: cls, href, target: href.startsWith("http") ? "_blank" : null, rel: "noopener" }, ic && icon(ic, 18), label);

function phones() {
  const s = site.settings;
  const digits = s.whatsapp.replace(/\D/g, "").replace(/^0+/, "");
  return {
    tel: s.phone && `tel:${s.phone.replace(/[^+\d]/g, "")}`,
    wa: digits && `https://wa.me/${digits.length === 10 ? "91" + digits : digits}`,
  };
}

/* ---- carousel ---- */
function carousel(cards, { auto = 0 } = {}) {
  const rail = h("div", { class: "rail", tabIndex: 0 }, cards);
  const dots = h("div", { class: "dots" });
  const step = () => (rail.children[1] ? rail.children[1].offsetLeft - rail.children[0].offsetLeft : rail.clientWidth);
  const perView = () => Math.max(1, Math.round(rail.clientWidth / step()));
  const count = () => Math.max(1, rail.children.length - perView() + 1);
  const index = () => Math.min(count() - 1, Math.round(rail.scrollLeft / step()));
  const goTo = (i) => rail.scrollTo({ left: i * step(), behavior: calm.matches ? "auto" : "smooth" });
  const prev = h("button", { class: "btn icon", type: "button", "aria-label": t("prev"), onclick: () => goTo(index() - 1) }, icon("left"));
  const next = h("button", { class: "btn icon", type: "button", "aria-label": t("next"), onclick: () => goTo(index() + 1) }, icon("right"));
  const arrows = h("div", { class: "arrows" }, prev, next);
  const sync = () => {
    const n = count(), i = index();
    if (dots.children.length !== n) dots.replaceChildren(...Array.from({ length: n }, (_, k) => h("button", { type: "button", "aria-label": `${k + 1}`, onclick: () => goTo(k) })));
    [...dots.children].forEach((d, k) => d.setAttribute("aria-current", String(k === i)));
    dots.hidden = n < 2;
    arrows.hidden = n < 2;
    prev.disabled = i <= 0; next.disabled = i >= n - 1;
  };
  rail.addEventListener("scroll", debounce(sync, 60), { passive: true });
  new ResizeObserver(sync).observe(rail);
  if (auto && !calm.matches) {
    let held = false, seen = false;
    for (const ev of ["pointerdown", "focusin", "wheel"]) rail.addEventListener(ev, () => { held = true; }, { passive: true });
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; }, { threshold: 0.6 }).observe(rail);
    timers.add(setInterval(() => { if (!held && seen && !document.hidden && count() > 1) goTo((index() + 1) % count()); }, auto));
  }
  return { rail, dots, arrows };
}

function section(id, title, sub, extra, ...kids) {
  return h("section", { id }, h("div", { class: "wrap" },
    h("div", { class: "head" }, h("div", {}, h("h2", {}, title), sub && h("p", {}, sub)), extra), ...kids));
}
function railSection(id, title, cards, opts, sub) {
  if (!cards.length) return null;
  const c = carousel(cards, opts);
  return section(id, title, sub, c.arrows, c.rail, c.dots);
}
const blocks = (type) => site.blocks.filter((b) => b.type === type);
const blockLink = (b, cls = "btn sm") => b.link && h("a", { class: cls, href: b.link, target: "_blank", rel: "noopener" }, b.link_label || b.link);

/* ---- hero ---- */
function hero() {
  const s = site.settings;
  const name = tx(s, "store_name") || t("soon");
  const logo = s.logo_id ? fileUrl(s.logo_id) : "/assets/favicon.svg";
  $(".brand img").src = logo;
  $('link[rel="icon"]').href = logo;
  document.title = s.store_name || "Medical Store";
  $("#brand").textContent = tx(s, "store_name") || "Medical Store";
  $("#trust").hidden = !site.licences.length;
  $("#trust").replaceChildren(icon("shield", 16), t("licensed"));
  $("#title").textContent = name;
  $("#tagline").textContent = tx(s, "tagline");
  $("#arch").replaceChildren(h("img", { src: s.hero_id ? fileUrl(s.hero_id) : "/assets/shopfront.svg", alt: name }));
  const u = site.stock.updated_at;
  const chip = (id, ic, big, small) => { $(id).hidden = false; $(id).replaceChildren(icon(ic, 22), h("div", {}, h("b", {}, big), small)); };
  if (s.show_stock && site.stock.count) chip("#floatOne", "pill", site.stock.count.toLocaleString("en-IN"), t("listed")); else $("#floatOne").hidden = true;
  if (s.show_stock && u) chip("#floatTwo", "check", new Intl.DateTimeFormat(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(u)), t("updated")); else $("#floatTwo").hidden = true;
  const { tel, wa } = phones();
  $("#actions").replaceChildren(...[
    bookingApi && h("button", { class: "btn lamp", type: "button", onclick: () => bookingApi.open() }, icon("calendar", 18), bookingApi.label()),
    s.show_stock && link(bookingApi ? "btn" : "btn lamp", "#stock", "search", t("stock")),
    !bookingApi && tel && link("btn", tel, "phone", t("call")),
  ].filter(Boolean));
  const tile = (href, ic, label) => h("a", { href, target: href.startsWith("http") ? "_blank" : null, rel: "noopener" }, h("span", {}, icon(ic, 24)), label);
  $("#quick").replaceChildren(...[tel && tile(tel, "phone", t("call")), wa && tile(wa, "chat", t("whatsapp")),
    s.map_url && tile(s.map_url, "pin", t("directions")), site.licences.length && tile("#licence", "shield", t("licence"))].filter(Boolean));
  if ($("#quick").children.length) $("#quick").style.gridTemplateColumns = `repeat(${$("#quick").children.length},1fr)`;
  $("#nav").replaceChildren(...[s.show_stock && ["#stock", t("stock")], ["#licence", t("licence")], ["#pharmacist", t("pharmacist")], ["#contact", t("visit")]]
    .filter(Boolean).map(([href, label]) => h("a", { href }, label)));
}

function tabbar() {
  const s = site.settings;
  const { tel } = phones();
  const tab = (href, ic, label) => h("a", { href, "data-to": href.startsWith("#") ? href.slice(1) : null }, icon(ic, 22), label);
  const cta = bookingApi && h("button", { class: "cta", type: "button", onclick: () => bookingApi.open() }, h("span", {}, icon("calendar", 26)), bookingApi.short());
  $("#tabbar").replaceChildren(...[tab("#top", "home", t("home")), s.show_stock && tab("#stock", "pill", t("tab_stock")), cta,
    tab("#licence", "shield", t("tab_licence")), bookingApi ? tab("#contact", "pin", t("visit")) : tel ? tab(tel, "phone", t("call")) : tab("#contact", "pin", t("visit"))].filter(Boolean));
  spy();
}

function spy() {
  let current = "top";
  for (const a of $$("#tabbar [data-to]")) {
    const el = document.getElementById(a.dataset.to);
    if (el && el.getBoundingClientRect().top < innerHeight * 0.45) current = a.dataset.to;
  }
  for (const a of $$("#tabbar [data-to]")) a.setAttribute("aria-current", String(a.dataset.to === current));
}

/* ---- notices, services, features ---- */
function noticeSection() {
  return railSection("notices", t("notices"), blocks("notice").map((b) => h("article", { class: "slip" },
    b.image_id && h("img", { src: fileUrl(b.image_id), alt: "", loading: "lazy" }),
    h("h3", {}, icon("alert"), tx(b, "title")), h("p", { class: "pre" }, tx(b, "body")), blockLink(b))), { auto: 5000 });
}

function serviceIcon(title) {
  const s = title.toLowerCase();
  return [[/deliver|डिलीवरी/, "truck"], [/pressure|bp|heart|प्रेशर/, "heart"], [/sugar|blood|glucose|शुगर/, "drop"],
    [/counsel|advice|pharmacist|सलाह/, "chat"], [/medicine|pill|दवा/, "pill"]].find(([re]) => re.test(s))?.[1] || "plus";
}
function serviceSection() {
  return railSection("services", t("services"), blocks("service").map((b) => h("article", { class: "tile" },
    b.image_id ? h("img", { src: fileUrl(b.image_id), alt: "", loading: "lazy" }) : h("div", { class: "orb" }, icon(serviceIcon(b.title), 28)),
    h("h3", {}, tx(b, "title")), h("p", { class: "pre" }, tx(b, "body")), blockLink(b))));
}

function featureSection() {
  return railSection("details", t("details"), blocks("section").map((b) => h("article", { class: "feature" },
    b.image_id && h("img", { src: fileUrl(b.image_id), alt: "", loading: "lazy" }),
    h("div", {}, h("h3", {}, tx(b, "title")), h("p", { class: "pre" }, tx(b, "body")), blockLink(b, "btn sm lamp")))));
}

/* ---- stock ---- */
const picture = (m, cls = "pic") => (m.image_id ? h("img", { class: cls, src: fileUrl(m.image_id), alt: "", loading: "lazy" }) : h("div", { class: cls }, icon("pill", 30)));
const status = (m) => h("span", { class: `badge ${m.in_stock ? "ok" : "bad"}` }, m.in_stock ? t("available") : t("out"));
const rxBadge = (m) => m.schedule && h("span", { class: "badge warn" }, `${t("schedule")} ${m.schedule}`);
const hospital = (m) => site.settings.hospital_mode && [["PTR", money(m.ptr) || "-"], ["PTC", money(m.ptc) || "-"]];

function medDetail(m) {
  const s = site.settings;
  const rows = [[t("generic"), m.generic], [t("maker"), m.manufacturer], [t("strength"), m.strength], [t("form"), m.form], [t("pack"), m.pack],
    s.show_qty && [t("qty"), m.qty ?? "-"], s.show_mrp && ["MRP", money(m.mrp) || "-"], ...(hospital(m) || [])].filter((r) => r && r[1] !== "" && r[1] !== null);
  const { tel, wa } = phones();
  openSheet(`${m.name} ${m.strength}`.trim(), h("div", {},
    m.image_id && picture(m, "detail-pic"),
    h("div", { class: "stamp" }, status(m), rxBadge(m)),
    h("dl", { class: "facts" }, rows.map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, v)))),
    m.schedule && ["H", "H1", "X"].includes(m.schedule) && h("p", { class: "muted" }, t("rxNote")),
    h("div", { class: "btns" }, wa && link("btn primary", `${wa}?text=${encodeURIComponent(`${t("askText")} ${m.name} ${m.strength}`)}`, "chat", t("ask")),
      tel && link("btn", tel, "phone", t("call_store")))), { label: t("close") });
}

function medCard(m) {
  return h("button", { class: "med", type: "button", onclick: () => medDetail(m) }, picture(m),
    h("div", { class: "info" }, h("b", {}, m.name, " ", m.strength), h("small", {}, m.generic), h("small", {}, m.manufacturer),
      h("div", { class: "tags" }, status(m), rxBadge(m)),
      site.settings.hospital_mode && h("small", {}, `PTR ${money(m.ptr) || "-"}, PTC ${money(m.ptc) || "-"}`)),
    site.settings.show_mrp && h("div", { class: "price" }, money(m.mrp) || ""));
}

async function loadStock(append = false) {
  const list = $("#meds"), more = $("#more");
  if (!list) return;
  const seq = ++view.seq;
  if (!append) { view.page = 1; list.replaceChildren(...Array.from({ length: 6 }, () => h("span", { class: "sk", style: "height:90px;border-radius:18px" }))); }
  more.replaceChildren(append ? h("span", { class: "sk", style: "width:140px" }) : "");
  try {
    const d = await request(`/api/public/medicines?${new URLSearchParams({ q: view.q, filter: view.filter, form: view.form, page: view.page })}`);
    if (seq !== view.seq) return; // a newer search is already running
    const cards = d.items.map(medCard);
    if (append) list.append(...cards); else list.replaceChildren(...cards);
    if (!d.total) list.replaceChildren(h("p", { class: "muted" }, t("none")));
    const shown = list.querySelectorAll(".med").length;
    more.replaceChildren(...[d.total && h("span", { class: "muted" }, `${shown.toLocaleString("en-IN")} ${t("of")} ${d.total.toLocaleString("en-IN")}`),
      d.page < d.pages && h("button", { class: "btn", type: "button", onclick: () => { view.page++; loadStock(true); } }, t("more"))].filter(Boolean));
  } catch {
    if (seq !== view.seq) return;
    if (append) view.page--;
    const retry = h("button", { class: "btn", type: "button", onclick: () => loadStock(append) }, t("retry"));
    if (append) more.replaceChildren(h("p", { class: "muted" }, t("error")), retry);
    else { list.replaceChildren(h("p", { class: "muted" }, t("error"))); more.replaceChildren(retry); }
  }
}

function stockSection() {
  if (!site.settings.show_stock) return null;
  const u = site.stock.updated_at;
  const search = debounce((v) => { view.q = v; loadStock(); }, 300);
  const chips = [["filter", "", t("all")], ["filter", "available", t("available")], ["filter", "rx", t("rx")], ["filter", "out", t("out")],
    ...site.stock.forms.map((f) => ["form", f, f])];
  const bar = h("div", { class: "chips" }, chips.map(([key, value, label]) => h("button", { class: "chip", type: "button",
    "aria-pressed": String(key === "filter" ? view.filter === value && !view.form : view.form === value),
    onclick: (e) => {
      view.filter = ""; view.form = ""; view[key] = value;
      for (const c of bar.children) c.setAttribute("aria-pressed", String(c === e.currentTarget));
      loadStock();
    } }, label)));
  const el = section("stock", t("stock"), null, null,
    h("div", { class: "stamp" },
      h("span", { class: `badge ${site.stock.stale ? "warn" : "ok"}` }, icon("clock", 13), `${t("updated")}: ${u ? fmtDate(u, lang) : t("notyet")}`),
      site.stock.stale && h("span", { class: "muted" }, t("stale"))),
    h("div", { class: "finder" }, h("div", { class: "searchbox" }, icon("search"),
      h("input", { type: "search", value: view.q, placeholder: t("search"), "aria-label": t("search"), maxLength: 80, enterKeyHint: "search", oninput: (e) => search(e.target.value) })), bar),
    h("div", { class: "meds", id: "meds", "aria-live": "polite" }), h("div", { class: "more", id: "more" }),
    h("p", { class: "muted", style: "margin-top:14px" }, t("rxNote")));
  el.className = "stockband";
  return el;
}

/* ---- licence and pharmacists ---- */
function seal() {
  const ns = "http://www.w3.org/2000/svg";
  const el = (tag, attrs) => { const n = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
  const svg = el("svg", { viewBox: "0 0 100 100", class: "seal", "aria-hidden": "true", fill: "none", stroke: "currentColor" });
  svg.append(el("circle", { cx: 50, cy: 50, r: 45, "stroke-width": 3 }), el("circle", { cx: 50, cy: 50, r: 37, "stroke-width": 1.5, "stroke-dasharray": "3 4" }),
    el("path", { d: "M43 28h14v15h15v14H57v15H43V57H28V43h15z", "stroke-width": 3, "stroke-linejoin": "round" }));
  return svg;
}

function licenceSection() {
  const s = site.settings;
  const row = (k, v) => v && h("div", {}, h("dt", {}, k), h("dd", {}, v));
  const lic = (l) => h("div", { class: "licno" }, h("div", {}, h("dt", {}, l.form), h("dd", {}, l.number),
    l.valid_upto && h("dt", {}, `${t("valid")} ${fmtDate(l.valid_upto, lang)}`)),
    navigator.clipboard && h("button", { type: "button", "aria-label": `${t("copy")} ${l.number}`, onclick: async (e) => {
      const b = e.currentTarget;
      try { await navigator.clipboard.writeText(l.number); } catch { return; }
      b.replaceChildren(icon("check", 18)); b.title = t("copied");
      setTimeout(() => b.replaceChildren(icon("copy", 18)), 1600);
    } }, icon("copy", 18)));
  const card = h("div", { class: "cert" }, seal(), h("div", { class: "cert-in" },
    h("h3", {}, tx(s, "store_name") || ""), h("dl", {}, row(t("holder"), s.licence_holder), site.licences.map(lic), row(t("address"), s.address)),
    !s.licence_holder && !site.licences.length && !s.address && h("p", {}, t("soon"))));
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { card.classList.add("seen"); o.disconnect(); } }, { threshold: 0.3 }).observe(card);
  return section("licence", t("licence"), null, null, card);
}

function pharmacistSection() {
  const cards = site.pharmacists.map((p) => h("article", { class: "idcard" }, h("div", { class: "band" }),
    p.photo_id ? h("img", { class: "face", src: fileUrl(p.photo_id), alt: p.name, loading: "lazy" }) : h("div", { class: "face" }, icon("user", 48)),
    h("h3", {}, p.name), h("dl", {}, [[t("reg"), p.reg_no], [t("qual"), p.qualification], [t("duty"), p.timing]].filter(([, v]) => v)
      .map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, v))))));
  return railSection("pharmacist", t("pharmacist"), cards) || section("pharmacist", t("pharmacist"), null, null, h("p", { class: "muted" }, t("soon")));
}

/* ---- gallery, faq, contact ---- */
function lightbox(list, i) {
  const img = h("img", {}), cap = h("b", {});
  const show = (k) => { i = (k + list.length) % list.length; img.src = fileUrl(list[i].image_id); img.alt = cap.textContent = tx(list[i], "title"); };
  const box = h("div", { class: "viewer" }, img, h("div", { class: "row" },
    h("button", { class: "btn icon", type: "button", "aria-label": t("prev"), onclick: () => show(i - 1) }, icon("left")), cap,
    h("button", { class: "btn icon", type: "button", "aria-label": t("next"), onclick: () => show(i + 1) }, icon("right"))));
  let x = null;
  img.addEventListener("pointerdown", (e) => { x = e.clientX; });
  img.addEventListener("pointerup", (e) => { if (x !== null && Math.abs(e.clientX - x) > 40) show(i + (e.clientX < x ? 1 : -1)); x = null; });
  img.style.touchAction = "pan-y"; img.draggable = false;
  show(i);
  const sheet = openSheet(t("gallery"), box, { label: t("close") });
  sheet.dlg.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") show(i + 1); if (e.key === "ArrowLeft") show(i - 1); });
}
function gallerySection() {
  const list = blocks("gallery").filter((b) => b.image_id);
  return railSection("gallery", t("gallery"), list.map((b, i) => h("button", { class: "shot", type: "button", onclick: () => lightbox(list, i) },
    h("img", { src: fileUrl(b.image_id), alt: tx(b, "title"), loading: "lazy" }), h("span", {}, tx(b, "title")))));
}

function faqSection() {
  const list = blocks("faq");
  if (!list.length) return null;
  return section("faq", t("faq"), null, null, h("div", { class: "faq" }, list.map((b) => h("details", { name: "faq" },
    h("summary", {}, tx(b, "title"), icon("plus")), h("p", { class: "pre" }, tx(b, "body"))))));
}

function contactSection() {
  const s = site.settings;
  const { tel, wa } = phones();
  const info = (ic, text) => text && h("div", { class: "line" }, icon(ic), h("div", { class: "pre" }, text));
  const contact = h("div", { class: "panel" }, h("h3", {}, tx(s, "store_name") || t("visit")),
    info("pin", s.address), info("clock", s.hours), info("phone", s.phone), info("mail", s.email),
    s.show_cctv && info("camera", t("cctv")),
    h("div", { class: "btns" }, tel && link("btn primary", tel, "phone", t("call")), wa && link("btn", wa, "chat", t("whatsapp")),
      s.map_url && link("btn", s.map_url, "pin", t("directions")), s.email && link("btn", `mailto:${s.email}`, "mail", t("email"))));
  const help = (s.show_manas || s.complaint_url) && h("div", { class: "panel helpline" },
    s.show_manas && [h("h3", {}, t("manas")), h("span", { class: "num" }, "1933"), h("p", {}, t("manasText"))],
    h("div", { class: "btns" }, s.show_manas && link("btn lamp", "tel:1933", "phone", "1933"), s.complaint_url && link("btn", s.complaint_url, "alert", t("complaint"))));
  const share = h("div", { class: "panel" }, h("h3", {}, t("qr")), h("div", { class: "qr" },
    h("img", { src: "/api/public/qr.svg", alt: "QR code", loading: "lazy" }),
    h("div", {}, h("p", {}, t("scan")), h("p", { class: "muted" }, site.url), h("div", { class: "btns" }, link("btn sm", "/poster", null, t("poster"))))));
  return section("contact", t("contact"), null, null, h("div", { class: "visit" }, contact, help, share));
}

/* ---- page ---- */
function render() {
  const s = site.settings;
  lang = s.show_hindi && store.get("lang") === "hi" ? "hi" : "en";
  for (const id of timers) clearInterval(id);
  timers.clear();
  $("#lang").hidden = !s.show_hindi;
  $("#lang").textContent = lang === "hi" ? "English" : "हिंदी";
  $("#demo").hidden = !s.demo_mode;
  $("#demo").textContent = t("demo");
  if (s.demo_mode && !$('meta[name="robots"]')) document.head.append(h("meta", { name: "robots", content: "noindex" }));
  document.documentElement.lang = lang;
  document.documentElement.style.setProperty("--accent", s.accent);
  hero();
  const people = h("div", { class: "duo" }, licenceSection(), pharmacistSection());
  $("#content").replaceChildren(...[noticeSection(), bookingApi?.section(), serviceSection(), stockSection(), people,
    featureSection(), gallerySection(), faqSection(), contactSection()].filter(Boolean));
  $("#foot").replaceChildren(h("p", {}, t("disclaimer")), h("p", {}, `© ${new Date().getFullYear()} ${tx(s, "store_name") || ""}. `, h("a", { href: "/admin", rel: "nofollow" }, "Admin")));
  tabbar();
  loadStock();
}

function loadAsset(tag, props) {
  return new Promise((ok, fail) => document.head.append(h(tag, { ...props, onload: ok, onerror: fail })));
}

async function start() {
  try {
    site = await request("/api/public/site");
    // Booking code is fetched only when the store has switched the feature on.
    if (site.booking) {
      try {
        await Promise.all([loadAsset("link", { rel: "stylesheet", href: "/assets/booking.css" }), loadAsset("script", { src: "/assets/booking.js" })]);
        bookingApi = window.Booking({ site: () => site, lang: () => lang, phones });
      } catch { bookingApi = null; }
    }
    render();
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  } catch {
    $("#title").textContent = "";
    $("#tagline").textContent = t("error");
    $("#actions").replaceChildren(h("button", { class: "btn lamp", type: "button", onclick: () => location.reload() }, t("retry")));
    $("#content").replaceChildren();
  }
}

let ticking = false;
addEventListener("scroll", () => {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    const max = document.documentElement.scrollHeight - innerHeight;
    $("#progress").style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
    $("header.top").classList.toggle("stuck", scrollY > 8);
    spy();
    ticking = false;
  });
}, { passive: true });
/* The shop doorway leans toward the pointer on desktops. */
$("#hero").addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse" || calm.matches) return;
  const a = $("#arch");
  a.style.setProperty("--ry", `${(e.clientX / innerWidth - 0.5) * 10}deg`);
  a.style.setProperty("--rx", `${(0.5 - e.clientY / innerHeight) * 6}deg`);
});
$("#theme").append(icon("moon", 20));
$("#theme").addEventListener("click", toggleTheme);
$("#lang").addEventListener("click", () => { store.set("lang", lang === "hi" ? "en" : "hi"); if (site) render(); });
start();
