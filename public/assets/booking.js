/* Loaded only when the store has switched appointment booking on. */
window.Booking = ({ site, lang, phones }) => {
  const B = {
    en: { book: "Book appointment", short: "Book", mine: "My booking", step: "Step", of: "of", service: "What do you need?", date: "Pick a day", time: "Pick a time",
      details: "Your details", name: "Full name", phone: "Mobile number", age: "Age (optional)", note: "Anything we should know? (optional)",
      consent: "You may contact me about this appointment.", confirm: "Confirm booking", back: "Back", free: "Free", closed: "Closed", slots: "open", full: "Full",
      morning: "Morning", afternoon: "Afternoon", evening: "Evening", noslots: "No times left on this day. Pick another day.", noservice: "Online booking is not available right now. Please call the store.",
      pending: "Request sent. The store will confirm it.", confirmed: "Your appointment is confirmed.", code: "Booking code", keep: "Save this code. You need it with your mobile number to check or cancel.",
      cal: "Add to calendar", share: "Send to store on WhatsApp", done: "Done", find: "Find booking", cancel: "Cancel booking", sure: "Cancel this appointment?", yes: "Yes, cancel it", no: "Keep it",
      cannot: "To change this booking, please call the store.", retry: "Try again", recent: "Your last booking", copy: "Copy code", copied: "Copied", close: "Close",
      sub: "Choose a day and time that suits you.", st_pending: "Waiting for confirmation", st_confirmed: "Confirmed", st_completed: "Completed", st_cancelled: "Cancelled", st_no_show: "Missed",
      choose: "Choose", min: "minutes", call: "Call the store" },
    hi: { book: "अपॉइंटमेंट बुक करें", short: "बुक करें", mine: "मेरी बुकिंग", step: "चरण", of: "में से", service: "आपको क्या चाहिए?", date: "दिन चुनें", time: "समय चुनें",
      details: "आपकी जानकारी", name: "पूरा नाम", phone: "मोबाइल नंबर", age: "उम्र (वैकल्पिक)", note: "कुछ बताना चाहें? (वैकल्पिक)",
      consent: "इस अपॉइंटमेंट के बारे में मुझसे संपर्क किया जा सकता है।", confirm: "बुकिंग पक्की करें", back: "पीछे", free: "निःशुल्क", closed: "बंद", slots: "खाली", full: "भरा",
      morning: "सुबह", afternoon: "दोपहर", evening: "शाम", noslots: "इस दिन कोई समय खाली नहीं है। दूसरा दिन चुनें।", noservice: "अभी ऑनलाइन बुकिंग उपलब्ध नहीं है। कृपया दुकान पर कॉल करें।",
      pending: "अनुरोध भेज दिया गया। दुकान इसे पक्का करेगी।", confirmed: "आपका अपॉइंटमेंट पक्का हो गया।", code: "बुकिंग कोड", keep: "यह कोड संभाल कर रखें। बुकिंग देखने या रद्द करने के लिए मोबाइल नंबर के साथ चाहिए।",
      cal: "कैलेंडर में जोड़ें", share: "दुकान को व्हाट्सऐप करें", done: "ठीक है", find: "बुकिंग खोजें", cancel: "बुकिंग रद्द करें", sure: "यह अपॉइंटमेंट रद्द करें?", yes: "हां, रद्द करें", no: "रहने दें",
      cannot: "इस बुकिंग में बदलाव के लिए दुकान पर कॉल करें।", retry: "फिर कोशिश करें", recent: "आपकी पिछली बुकिंग", copy: "कोड कॉपी करें", copied: "कॉपी हो गया", close: "बंद करें",
      sub: "अपनी सुविधा का दिन और समय चुनें।", st_pending: "पुष्टि बाकी", st_confirmed: "पक्का", st_completed: "पूरा हुआ", st_cancelled: "रद्द", st_no_show: "नहीं पहुंचे",
      choose: "चुनें", min: "मिनट", call: "दुकान पर कॉल करें" },
  };
  const t = (k) => B[lang()][k];
  const locale = () => (lang() === "hi" ? "hi-IN" : "en-IN");
  const day = (iso, opts) => new Intl.DateTimeFormat(locale(), { timeZone: "Asia/Kolkata", ...opts }).format(new Date(`${iso}T12:00:00+05:30`));
  const clock = (hm) => new Intl.DateTimeFormat(locale(), { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(`2030-01-01T${hm}:00+05:30`));
  const post = (url, data) => request(url, { method: "POST", headers: { "Content-Type": "application/json", "X-Requested-With": "fetch" }, body: JSON.stringify(data) });
  const skeleton = () => h("div", { class: "bk-stack" }, [1, 2, 3].map(() => h("span", { class: "sk", style: "height:58px;border-radius:16px" })));

  function calendarFile(b, minutes) {
    const stamp = (d) => d.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
    const start = new Date(`${b.date}T${b.time}:00+05:30`);
    const clean = (v) => String(v).replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
    const s = site().settings;
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//store//booking//EN", "BEGIN:VEVENT", `UID:${b.code}@booking`,
      `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(new Date(start.getTime() + minutes * 60000))}`,
      `SUMMARY:${clean(`${b.service} at ${s.store_name}`)}`, `LOCATION:${clean(s.address)}`, `DESCRIPTION:${clean(`${t("code")}: ${b.code}`)}`,
      "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const a = h("a", { href: URL.createObjectURL(new Blob([ics], { type: "text/calendar" })), download: `appointment-${b.code}.ics` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  function ticket(b, ...actions) {
    return h("div", { class: "bk-ticket" },
      h("div", { class: "bk-ticket-top" }, h("span", {}, b.service), h("b", {}, day(b.date, { weekday: "long", day: "numeric", month: "long" })), h("strong", {}, clock(b.time))),
      h("div", { class: "bk-ticket-bottom" }, h("span", {}, t("code")), h("code", {}, b.code),
        h("span", { class: `badge ${b.status === "confirmed" ? "ok" : b.status === "cancelled" ? "bad" : "warn"}` }, t(`st_${b.status}`)),
        ...actions));
  }

  function wizard(preset) {
    const sheet = openSheet(t("book"), skeleton(), { label: t("close") });
    const pick = { service: null, date: null, time: null, fields: {} };
    let info = null, step = 0, seq = 0;
    const steps = [chooseService, chooseDay, chooseTime, enterDetails];

    function show(content, nav) {
      sheet.body.replaceChildren(h("div", { class: "bk-bar", role: "progressbar", "aria-valuemin": 1, "aria-valuemax": 4, "aria-valuenow": step + 1 },
        steps.map((_, i) => h("i", { class: i <= step ? "on" : null }))), content, nav || "");
      sheet.body.scrollTop = 0;
    }
    const goTo = (n) => { step = n; seq++; steps[n](); };
    const back = () => h("button", { class: "btn bk-back", type: "button", onclick: () => goTo(step - 1) }, icon("left", 18), t("back"));
    const retry = (err, again) => show(h("div", { class: "bk-stack" }, h("p", { class: "bk-error", role: "alert" }, err.message),
      h("button", { class: "btn primary", type: "button", onclick: again }, t("retry"))), step ? back() : null);

    async function load() {
      try { info = await request("/api/public/booking"); }
      catch (e) { return retry(e, load); }
      pick.service = info.services.find((s) => s.id === preset) || null;
      goTo(pick.service ? 1 : 0);
    }

    function chooseService() {
      sheet.title(info.title);
      if (!info.services.length) {
        const { tel } = phones();
        return show(h("div", { class: "bk-stack" }, h("p", {}, t("noservice")), tel && h("a", { class: "btn primary", href: tel }, icon("phone", 18), t("call"))));
      }
      show(h("div", { class: "bk-stack" }, h("h3", {}, t("service")), info.services.map((s) => h("button", {
        class: "bk-option", type: "button", "aria-pressed": String(pick.service?.id === s.id), onclick: () => { pick.service = s; goTo(1); } },
        h("div", {}, h("b", {}, s.name), h("small", {}, s.description)), h("span", {}, s.price ? `₹${s.price.toLocaleString("en-IN")}` : t("free"))))));
    }

    function chooseDay() {
      show(h("div", { class: "bk-stack" }, h("h3", {}, t("date")), h("div", { class: "bk-days" }, info.days.map((d) => h("button", {
        class: "bk-day", type: "button", disabled: !d.free, "aria-pressed": String(pick.date === d.date),
        onclick: () => { pick.date = d.date; pick.time = null; goTo(2); } },
        h("small", {}, day(d.date, { weekday: "short" })), h("b", {}, day(d.date, { day: "numeric" })), h("small", {}, day(d.date, { month: "short" })),
        h("em", {}, d.free ? `${d.free} ${t("slots")}` : t("closed")))))), back());
    }

    async function chooseTime(message) {
      const mine = seq;
      show(skeleton(), back());
      let data;
      try { data = await request(`/api/public/booking/slots?date=${pick.date}`); }
      catch (e) { return mine === seq && retry(e, () => goTo(2)); }
      if (mine !== seq) return;
      const groups = [["morning", (h0) => h0 < 12], ["afternoon", (h0) => h0 >= 12 && h0 < 17], ["evening", (h0) => h0 >= 17]];
      show(h("div", { class: "bk-stack" }, h("h3", {}, `${t("time")}, ${day(pick.date, { day: "numeric", month: "short" })}`),
        message && h("p", { class: "bk-error", role: "alert" }, message),
        data.slots.some((s) => s.left) ? groups.map(([key, test]) => {
          const list = data.slots.filter((s) => test(Number(s.time.slice(0, 2))));
          return list.length && h("div", {}, h("h4", {}, t(key)), h("div", { class: "bk-times" }, list.map((s) => h("button", {
            type: "button", class: "bk-time", disabled: !s.left, "aria-pressed": String(pick.time === s.time),
            onclick: () => { pick.time = s.time; goTo(3); } }, clock(s.time), !s.left && h("small", {}, t("full"))))));
        }) : h("p", { class: "muted" }, t("noslots"))), back());
    }

    function enterDetails() {
      const error = h("p", { class: "bk-error", role: "alert", hidden: true });
      const submit = h("button", { class: "btn primary", type: "submit" }, t("confirm"));
      const input = (name, label, props) => h("label", { class: "bk-field" }, label,
        h(props.rows ? "textarea" : "input", { name, value: pick.fields[name] || "", ...props, oninput: (e) => { pick.fields[name] = e.target.value; } }));
      const form = h("form", { class: "bk-stack", onsubmit: async (e) => {
        e.preventDefault();
        const f = e.target.elements;
        submit.disabled = true; error.hidden = true;
        try {
          const b = await post("/api/public/booking", { service_id: pick.service.id, date: pick.date, time: pick.time,
            name: f.name.value, phone: f.phone.value, age: f.age.value, note: f.note.value, consent: f.consent.checked, website: f.website.value });
          store.set("booking", JSON.stringify({ code: b.code, phone: f.phone.value }));
          success(b);
        } catch (err) {
          if (err.status === 409 && /no longer available/.test(err.message)) { pick.time = null; step = 2; seq++; return chooseTime(err.message); }
          error.textContent = err.message; error.hidden = false; submit.disabled = false;
          error.scrollIntoView({ block: "nearest" });
        }
      } },
        h("div", { class: "bk-summary" }, h("b", {}, pick.service.name), h("span", {}, `${day(pick.date, { weekday: "short", day: "numeric", month: "short" })}, ${clock(pick.time)}`)),
        input("name", t("name"), { required: true, minLength: 2, maxLength: 80, autocomplete: "name" }),
        input("phone", t("phone"), { required: true, type: "tel", inputMode: "tel", maxLength: 16, autocomplete: "tel", pattern: "[0-9+ \\-]{10,16}" }),
        input("age", t("age"), { type: "number", min: 0, max: 120, inputMode: "numeric" }),
        input("note", t("note"), { rows: 3, maxLength: 300 }),
        h("input", { name: "website", class: "bk-trap", tabIndex: -1, autocomplete: "off", "aria-hidden": "true" }),
        h("label", { class: "bk-consent" }, h("input", { type: "checkbox", name: "consent", required: true }), t("consent")),
        info.note && h("p", { class: "muted pre" }, info.note), error, submit);
      show(form, back());
    }

    function success(b) {
      const { wa } = phones();
      const text = `${t("code")}: ${b.code}\n${b.name}, ${b.service}\n${day(b.date, { day: "numeric", month: "long" })}, ${clock(b.time)}`;
      sheet.body.replaceChildren(h("div", { class: "bk-stack bk-success" },
        h("div", { class: "bk-tick" }, icon("check", 44)), h("h3", { role: "status" }, t(b.status)),
        ticket(b), h("p", { class: "muted" }, t("keep")),
        h("button", { class: "btn", type: "button", onclick: () => calendarFile(b, info.slot_minutes) }, icon("calendar", 18), t("cal")),
        wa && h("a", { class: "btn", href: `${wa}?text=${encodeURIComponent(text)}`, target: "_blank", rel: "noopener" }, icon("chat", 18), t("share")),
        h("button", { class: "btn primary", type: "button", onclick: sheet.close }, t("done"))));
      sheet.body.scrollTop = 0;
    }
    load();
  }

  function lookup() {
    let saved = {};
    try { saved = JSON.parse(store.get("booking")) || {}; } catch { /* ignore bad storage */ }
    const result = h("div", { class: "bk-stack", "aria-live": "polite" });
    const error = h("p", { class: "bk-error", role: "alert", hidden: true });
    const submit = h("button", { class: "btn primary", type: "submit" }, t("find"));
    const creds = {};
    const fail = (e) => { error.textContent = e.message; error.hidden = false; };
    function render(b, asking) {
      const { tel } = phones();
      result.replaceChildren(ticket(b), ...[
        b.can_cancel && !asking && h("button", { class: "btn danger", type: "button", onclick: () => render(b, true) }, t("cancel")),
        asking && h("p", {}, t("sure")),
        asking && h("div", { class: "btns" }, h("button", { class: "btn", type: "button", onclick: () => render(b) }, t("no")),
          h("button", { class: "btn danger", type: "button", onclick: async (e) => {
            e.target.disabled = true; error.hidden = true;
            try { render(await post("/api/public/booking/cancel", creds)); }
            catch (err) { fail(err); e.target.disabled = false; }
          } }, t("yes"))),
        !b.can_cancel && ["pending", "confirmed"].includes(b.status) && h("p", { class: "muted" }, t("cannot")),
        !b.can_cancel && tel && ["pending", "confirmed"].includes(b.status) && h("a", { class: "btn", href: tel }, icon("phone", 18), t("call")),
      ].filter(Boolean));
    }
    const form = h("form", { class: "bk-stack", onsubmit: async (e) => {
      e.preventDefault();
      submit.disabled = true; error.hidden = true; result.replaceChildren();
      creds.code = e.target.elements.code.value; creds.phone = e.target.elements.phone.value;
      try { render(await post("/api/public/booking/find", creds)); }
      catch (err) { fail(err); }
      submit.disabled = false;
    } },
      h("label", { class: "bk-field" }, t("code"), h("input", { name: "code", value: saved.code || "", required: true, maxLength: 12, autocapitalize: "characters", autocomplete: "off" })),
      h("label", { class: "bk-field" }, t("phone"), h("input", { name: "phone", type: "tel", value: saved.phone || "", required: true, maxLength: 16, autocomplete: "tel" })),
      submit, error);
    openSheet(t("mine"), h("div", { class: "bk-stack" }, form, result), { label: t("close") });
  }

  return {
    label: () => t("book"),
    short: () => t("short"),
    open: wizard,
    section() {
      const rail = h("div", { class: "bk-quick" });
      request("/api/public/booking").then((info) => rail.replaceChildren(...info.services.slice(0, 6).map((s) =>
        h("button", { type: "button", onclick: () => wizard(s.id) }, h("span", {}, s.name), icon("right", 16))))).catch(() => {});
      return h("section", { id: "appointment" }, h("div", { class: "wrap" }, h("div", { class: "bk-card" },
        h("div", { class: "bk-leaf", "aria-hidden": "true" }, h("span", {}, new Intl.DateTimeFormat(locale(), { month: "short", timeZone: "Asia/Kolkata" }).format(new Date())),
          h("b", {}, new Intl.DateTimeFormat(locale(), { day: "numeric", timeZone: "Asia/Kolkata" }).format(new Date()))),
        h("h2", {}, site().booking.title), h("p", {}, t("sub")), rail,
        h("div", { class: "btns" }, h("button", { class: "btn lamp", type: "button", onclick: () => wizard() }, icon("calendar", 18), t("book")),
          h("button", { class: "btn bk-ghost", type: "button", onclick: lookup }, t("mine"))))));
    },
  };
};
