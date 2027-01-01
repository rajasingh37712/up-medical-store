/* Shared helpers. All user content goes through textContent, never innerHTML. */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k in el && k !== "list" && k !== "form") el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

const ICONS = {
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm9 16-4-4",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z",
  pin: "M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 4v5l3 2",
  shield: "M12 3l8 3v5c0 5-3.500 8.500-8 10-4.500-1.500-8-5-8-10V6zm-3.500 9 2.500 2.500 4.500-5",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0",
  chat: "M4 5h16v11H9l-5 4z",
  mail: "M3 6h18v12H3zm0 1 9 6 9-6",
  moon: "M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z",
  check: "M5 12.500l4.500 4.500L19 7.500",
  alert: "M12 4 2.500 20h19zm0 6v4m0 3v.100",
  star: "M12 3l2.700 5.600 6.100.900-4.400 4.300 1 6.100L12 17l-5.400 2.900 1-6.100L3.200 9.500l6.100-.900z",
  home: "M3 11 12 3l9 8v10h-6v-6H9v6H3z",
  calendar: "M4 5h16v16H4zM4 10h16M8 3v4m8-4v4",
  pill: "M10.5 3.800a4.600 4.600 0 0 1 6.500 6.500l-6.700 6.700a4.600 4.600 0 0 1-6.500-6.500zM7.200 7.200l6.600 6.600",
  grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6 6 18",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  heart: "M12 20s-8-5-8-11a4.500 4.500 0 0 1 8-2.800A4.500 4.500 0 0 1 20 9c0 6-8 11-8 11z",
  truck: "M3 6h11v10H3zm11 4h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  drop: "M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z",
  plus: "M12 5v14M5 12h14",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0-6v2m0 16v2M2 12h2m16 0h2M5 5l1.500 1.500m11 11L19 19M5 19l1.500-1.500m11-11L19 5",
  list: "M9 6h11M9 12h11M9 18h11M4 6h.100M4 12h.100M4 18h.100",
  layers: "M12 3 2 8l10 5 10-5zM2 13l10 5 10-5",
  brush: "M14 4l6 6-8 8-6-6zM6 12l-2 6 2 2 6-2",
  lock: "M6 11h12v10H6zm2 0V7a4 4 0 0 1 8 0v4",
  external: "M14 4h6v6m0-6-9 9M18 14v6H4V6h6",
  logout: "M15 4H5v16h10M11 12h10m-4-4 4 4-4 4",
  download: "M12 3v12m-5-5 5 5 5-5M4 21h16",
  camera: "M4 8h3l2-3h6l2 3h3v11H4zm8 9a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z",
};
function icon(name, size = 20) {
  const ns = "http://www.w3.org/2000/svg";
  const s = document.createElementNS(ns, "svg");
  for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", width: size, height: size, fill: "none",
    stroke: "currentColor", "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round",
    "aria-hidden": "true", class: "ico" })) s.setAttribute(k, v);
  const p = document.createElementNS(ns, "path");
  p.setAttribute("d", ICONS[name]);
  s.append(p);
  return s;
}

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

const fmtDate = (iso, lang = "en") => new Intl.DateTimeFormat(lang === "hi" ? "hi-IN" : "en-IN",
  { dateStyle: "medium", timeStyle: iso.length > 10 ? "short" : undefined, timeZone: "Asia/Kolkata" }).format(new Date(iso));

function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

async function request(url, opts = {}) {
  const res = await fetch(url, { credentials: "same-origin", ...opts });
  let data = {};
  try { data = await res.json(); } catch { /* non-JSON error page */ }
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { status: res.status });
  return data;
}

(function theme() {
  const saved = store.get("theme");
  document.documentElement.dataset.theme =
    saved || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
})();
function toggleTheme() {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  store.set("theme", next);
}

/* A sheet that the phone's back button can close. */
function openSheet(title, content, { onClose, label = "Close" } = {}) {
  const dlg = h("dialog", { class: "sheet", "aria-label": title });
  const head = h("h2", {}, title);
  const body = h("div", { class: "sheet-body" }, content);
  const close = () => dlg.open && dlg.close();
  dlg.append(h("div", { class: "sheet-head" }, head,
    h("button", { class: "btn icon", type: "button", "aria-label": label, onclick: close }, icon("close"))), body);
  dlg.addEventListener("click", (e) => { if (e.target === dlg) close(); });
  const onPop = () => close();
  dlg.addEventListener("close", () => {
    window.removeEventListener("popstate", onPop);
    dlg.remove();
    if (history.state?.sheet === dlg.dataset.key) history.back();
    onClose?.();
  });
  document.body.append(dlg);
  dlg.showModal();
  dlg.dataset.key = String(Math.random());
  history.pushState({ sheet: dlg.dataset.key }, "");
  window.addEventListener("popstate", onPop);
  return { dlg, body, close, title: (v) => { head.textContent = v; } };
}
