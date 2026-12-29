$("#print").addEventListener("click", () => window.print());
request("/api/public/site").then((d) => {
  $("#name").textContent = d.settings.store_name || "Medical Store";
  $("#url").textContent = d.url;
  document.documentElement.style.setProperty("--accent", d.settings.accent);
}).catch(() => { $("#url").textContent = location.origin; });
