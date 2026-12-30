$("#print").addEventListener("click", () => window.print());
request("/api/public/site").then((d) => {
  $("#name").textContent = d.settings.store_name || "Medical Store";
  $("#url").textContent = d.url;
  $("#demo").hidden = !d.settings.demo_mode;
  $("#hi").hidden = !d.settings.show_hindi;
  if (d.settings.logo_id) { $("#logo").src = `/api/public/files/${d.settings.logo_id}`; $("#logo").hidden = false; }
  document.documentElement.style.setProperty("--accent", d.settings.accent);
}).catch(() => { $("#url").textContent = location.origin; });
