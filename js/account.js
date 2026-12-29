/* Зграя — вхід дорослих і Pro від батьків (20.12.2026).
   Хто входить: дорослі — батьки, репетитори, повнолітні учні. Google або Telegram, без пароля.
   Сервер не зберігає ні пошти, ні імені (лише хеш ідентифікатора). Дитина не входить:
   дорослий показує їй QR/6 цифр, і пристрій дитини бере Pro дорослого.
   Пробний період 14 днів — один раз на обліковий запис, тож очищення браузера чи інший браузер його не повторять. */
(function () {
  const ZG = window.ZG; if (!ZG || !ZG.pro) return;
  const E = ZG.esc, T = ZG.t;
  const dateStr = (ts) => { try { return new Date(ts).toLocaleDateString(ZG.lang === "en" ? "en-GB" : ZG.lang === "ru" ? "ru" : "uk-UA", { day: "numeric", month: "long" }); } catch (e) { return new Date(ts).toISOString().slice(0, 10); } };
  const inTelegram = () => { try { const w = window.Telegram && window.Telegram.WebApp; return !!(w && w.initData); } catch (e) { return false; } };
  const loadScript = (src, attrs) => new Promise((ok, bad) => {
    const s = document.createElement("script"); s.src = src; s.async = true;
    Object.entries(attrs || {}).forEach(([k, v]) => s.setAttribute(k, v));
    s.onload = () => ok(s); s.onerror = bad; (attrs && attrs.__into ? attrs.__into : document.head).appendChild(s);
  });
  const ROLES = [["parent", "Я з батьків"], ["tutor", "Я репетитор"], ["student", "Я повнолітній учень"]];

  /* ---------- блок входу й стану для дорослих ---------- */
  function panel(id) {
    id = id || "ac" + Math.random().toString(36).slice(2, 7);
    return `<div class="zc-acct" id="${id}"><p class="mute">${E(T("Завантажую…"))}</p></div>`;
  }

  async function render(id, onChange) {
    const box = document.getElementById(id); if (!box) return;
    const who = ZG.pro.who(), st = ZG.pro.state(), now = ZG.now();
    const changed = () => { if (onChange) onChange(); else render(id, onChange); };

    if (who === "adult") {
      const tl = ZG.pro.trialLeft(), used = ZG.pro.trialUsed();
      const status = st.until > now ? T("Pro активний до {0}", dateStr(st.until)) : tl > 0 ? T("Пробний період: залишилось днів — {0}", tl) : used ? T("Пробний період уже використано") : T("Ви увійшли. Pro ще не відкрито.");
      box.innerHTML = `<p class="${ZG.pro.isPro() ? "ok" : "mute"}"><b>${E(status)}</b></p>
        ${!used && !(st.until > now) ? `<button class="btn alt" data-a="trial">${E(T("Почати 14 днів безкоштовно"))}</button><p class="mute zc-small">${E(T("Без картки й без автоматичного списання. Один раз на обліковий запис і на пристрій."))}</p>` : ""}
        <div class="zc-acct-kids">
          <p><b>${E(T("Пристрої дітей"))}</b></p>
          <p class="mute small">${E(T("Pro цього облікового запису працює й на телефонах ваших дітей чи учнів. Дитина нічого не вводить про себе: ви показуєте їй QR або 6 цифр."))}</p>
          <button class="btn ghost sm" data-a="add">${E(T("Додати пристрій дитини"))}</button>
          <div class="zc-acct-join" hidden></div>
          <ul class="zc-acct-list"></ul>
        </div>
        <p class="mute small">${E(T("Ми не зберігаємо ні вашої пошти, ні імені."))} <button class="linkbtn" data-a="out">${E(T("Вийти"))}</button></p>`;
      const q = (k) => box.querySelector('[data-a="' + k + '"]');
      const tb = q("trial");
      if (tb) tb.onclick = async () => {
        tb.disabled = true;
        const r = await ZG.pro.startTrial();
        if (r && r.ok) { ZG.haptic("success"); ZG.toast(r.already ? T("Пробний період уже використано") : T("Пробний період почався: 14 днів Pro")); changed(); }
        else { tb.disabled = false; ZG.toast(ZG.pro.errText(r), true); }
      };
      q("out").onclick = () => { ZG.pro.signOut(); changed(); };
      const list = box.querySelector(".zc-acct-list");
      const loadKids = async () => {
        const f = await ZG.pro.family();
        if (!f || f.error) { list.innerHTML = ""; return; }
        list.innerHTML = f.devices.length ? f.devices.map((d) => `<li><span>📱 ${E(d.label || T("Пристрій дитини"))}</span> <span class="mute small">${E(T("з {0}", dateStr(d.created)))}</span>
            <button class="linkbtn" data-rm="${E(d.ref)}">${E(T("Від'єднати"))}</button></li>`).join("") + `<li class="mute small">${E(T("{0} з {1}", f.devices.length, f.max))}</li>` + (f.pro && f.max < f.pro ? `<li class="mute small">${E(T("Безкоштовно до {0} пристроїв, з Pro до {1}.", f.max, f.pro))}</li>` : "")
          : `<li class="mute small">${E(T("Ще немає під'єднаних пристроїв. Можна до {0}.", f.max))}</li>`;
        list.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = async () => { b.disabled = true; await ZG.pro.familyRemove(b.dataset.rm); loadKids(); }));
      };
      loadKids();
      q("add").onclick = async () => {
        if (q("add").disabled) return; q("add").disabled = true; /* подвійний тап не створює два коди (26.12) */
        try { await addKid(); } finally { const ab = q("add"); if (ab) ab.disabled = false; }
      };
      const addKid = async () => {
        const jb = box.querySelector(".zc-acct-join"); jb.hidden = false; jb.innerHTML = `<p class="mute">${E(T("Завантажую…"))}</p>`;
        const r = await ZG.pro.familyCode();
        if (!r || !r.code) { jb.innerHTML = `<p class="bad">${E(ZG.pro.errText(r))}</p>`; return; }
        const url = ZG.pro.joinLink(r.code), qr = ZG.qr ? ZG.qr(url, 4) : "";
        jb.innerHTML = `<p>${E(T("Відскануйте камерою телефона дитини або введіть код у Зграї на її телефоні: «Pro» → «Код від батьків»."))}</p>
          ${qr ? `<img class="zc-par-qr" src="${qr}" alt="${E(T("QR-код для пристрою дитини"))}">` : ""}
          <p class="zc-joincode"><b>${E(r.code.slice(0, 3) + " " + r.code.slice(3))}</b></p>
          <p class="mute small">${E(T("Код діє 15 хвилин і лише для одного пристрою."))}</p>
          <button class="btn ghost sm" data-a="done">${E(T("Готово"))}</button>`;
        jb.querySelector('[data-a="done"]').onclick = () => { jb.hidden = true; loadKids(); };
      };
      return;
    }

    /* пристрій дитини або раніше ввімкнений Pro без входу */
    const kidNote = who === "kid" ? `<p class="ok"><b>${E(ZG.pro.isPro() ? T("Pro від батьків працює на цьому пристрої") : T("Цей пристрій під'єднано до батьків"))}</b></p>`
      : who === "dev" && st.until > now ? `<p class="ok"><b>${E(T("Pro активний до {0}", dateStr(st.until)))}</b></p>` : "";

    const cfg = await ZG.pro.config();
    if (!document.getElementById(id)) return;
    if (!cfg) {
      /* сервер не відповів — це не «скоро запрацює», а тимчасова несправність: пропонуємо повторити (26.12) */
      box.innerHTML = kidNote + `<p class="bad">${E(T("Немає зв'язку з сервером, тому вхід зараз не відкривається."))}</p><button type="button" class="btn ghost sm" data-a="again">${E(T("Спробувати ще раз"))}</button>`;
      box.querySelector('[data-a="again"]').onclick = () => { box.innerHTML = `<p class="mute">${E(T("Завантажую…"))}</p>`; render(id, onChange); };
      return;
    }
    if (!cfg.ready || (!cfg.google && !cfg.tg)) {
      box.innerHTML = kidNote + `<p class="mute">${E(T("Вхід для дорослих скоро запрацює."))}</p>`;
      return;
    }
    const tgApp = inTelegram();
    box.innerHTML = kidNote + `<p><b>${E(T("Для дорослих: увійти без пароля"))}</b></p>
      <p class="mute small">${E(T("Батьки, репетитори й повнолітні учні. Після входу можна відкрити 14 днів Pro і під'єднати телефони дітей. Дитині входити не треба."))}</p>
      <div class="seg zc-roles" role="group" aria-label="${E(T("Хто ви"))}">${ROLES.map(([k, l], i) => `<button data-r="${k}" aria-pressed="${i === 0}">${E(T(l))}</button>`).join("")}</div>
      <label class="zc-adult"><input type="checkbox" data-a="adult"> ${E(T("Мені виповнилося 18 років"))}</label>
      <div class="zc-signin" aria-disabled="true">
        ${tgApp && cfg.tg ? `<button class="btn" data-a="tgapp">${E(T("Увійти через Telegram"))}</button>` : ""}
        ${!tgApp && cfg.google ? `<div class="zc-g" data-a="g"></div>` : ""}
        ${!tgApp && cfg.tg ? `<a class="btn zc-tgbot" data-a="tgbot" href="#" target="_blank" rel="noopener">${E(T("Увійти через Telegram"))}</a>
          <p class="mute small zc-tghint" hidden>${E(T("Відкрився бот @{0}: натисніть «Start» і поверніться сюди. Номер телефону не потрібен.", cfg.tg))}</p>
          <div class="zc-tg" data-a="tg" hidden></div>` : ""}
      </div>
      <p class="mute small">${E(T("Ми не зберігаємо ні пошти, ні імені, ні номера телефону. Умови:"))} <a href="#legal">${E(T("політика конфіденційності"))}</a></p>`;
    const pr0 = (ZG.profile.get().role || ""), r0 = pr0 === "teacher" ? "tutor" : ROLES.some((x) => x[0] === pr0) ? pr0 : "parent";
    box.querySelectorAll("[data-r]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.r === r0));
    let role = r0;
    /* телефон: вхід Google у тій самій вкладці (ux_mode redirect), бо вікно-вкладка popup на Android повертає не на ту вкладку (20.12).
       Роль, 18+ і nonce чекають у sessionStorage, nonce потрапляє в ID-токен і перевіряється сервером. */
    const redirect = !!(window.matchMedia && matchMedia("(pointer:coarse)").matches);
    const nonce = redirect ? Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join("") : "";
    const savePend = () => { if (redirect) try { sessionStorage.setItem("zg:gpend", JSON.stringify({ n: nonce, r: role, a: !!adult.checked, t: Date.now(), h: location.hash, q: location.search })); } catch (e) {} };
    box.querySelectorAll("[data-r]").forEach((b) => (b.onclick = () => { role = b.dataset.r; box.querySelectorAll("[data-r]").forEach((x) => x.setAttribute("aria-pressed", x === b)); savePend(); }));
    const adult = box.querySelector('[data-a="adult"]'), area = box.querySelector(".zc-signin");
    const sync = () => { area.setAttribute("aria-disabled", adult.checked ? "false" : "true"); savePend(); };
    adult.onchange = sync; sync();
    /* кнопки ще закриті: дотик до них пояснює, що спершу треба позначити 18+ (26.12) */
    area.addEventListener("click", (e) => { if (adult.checked || e.target !== area) return; ZG.toast(T("Вхід лише для дорослих: позначте, що вам виповнилося 18."), true); adult.focus(); const l = adult.closest("label"); if (l) { l.classList.remove("shake"); void l.offsetWidth; l.classList.add("shake"); } });
    const finish = async (prov, data) => {
      if (!adult.checked) { ZG.toast(T("Вхід лише для дорослих: позначте, що вам виповнилося 18."), true); return; }
      const r = await ZG.pro.signIn(prov, data, role);
      if (r && r.ok) { ZG.haptic("success"); ZG.toast(T("Ви увійшли")); changed(); }
      else ZG.toast(ZG.pro.errText(r), true);
    };
    const ta = box.querySelector('[data-a="tgapp"]');
    if (ta) ta.onclick = () => finish("telegram", { init: window.Telegram.WebApp.initData });
    const g = box.querySelector('[data-a="g"]');
    if (g) {
      try {
        if (!(window.google && google.accounts && google.accounts.id)) await loadScript("https://accounts.google.com/gsi/client");
        google.accounts.id.initialize(redirect
          ? { client_id: cfg.google, ux_mode: "redirect", login_uri: ZG.API + "/api/auth/google/redirect", nonce, context: "signin", auto_select: false }
          : { client_id: cfg.google, callback: (resp) => finish("google", { cred: resp.credential }), ux_mode: "popup", context: "signin", auto_select: false, itp_support: true });
        google.accounts.id.renderButton(g, { theme: "outline", size: "large", text: "continue_with", shape: "pill", locale: ZG.lang || "uk" });
      } catch (e) { g.innerHTML = `<p class="mute small">${E(T("Кнопка Google не завантажилася."))}</p>`; }
    }
    /* Telegram через бота (20.12, рішення власника): посилання t.me/<бот>?start=L<токен>, людина тисне «Start», сайт чекає підтвердження.
       Віджет Telegram (з номером телефону) лишається запасним, лише якщо бот недоступний. */
    const tg = box.querySelector('[data-a="tg"]'), tb = box.querySelector('[data-a="tgbot"]'), hint = box.querySelector(".zc-tghint");
    const widget = () => {
      if (!tg || tg.dataset.on) return; tg.dataset.on = "1"; tg.hidden = false; if (tb) tb.hidden = true; if (hint) hint.hidden = true;
      window.__zgTgAuth = (user) => finish("telegram", { widget: user });
      loadScript("https://telegram.org/js/telegram-widget.js?22", { "data-telegram-login": cfg.tg, "data-size": "large", "data-radius": "20", "data-onauth": "__zgTgAuth(user)", "data-request-access": "", __into: tg })
        .catch(() => { tg.innerHTML = `<p class="mute small">${E(T("Кнопка Telegram не завантажилася."))}</p>`; });
    };
    if (tb) {
      let tok = null, busy = false, timer = 0, until = 0;
      const fresh = async () => {
        if (busy) return; busy = true;
        const r = await ZG.pro.api("/api/auth/tg/start", { did: ZG.pro.did(), adult: true });
        busy = false;
        if (r && r.ok && r.link) { tok = r.token; tb.href = r.link; }
        else if (r && r.status === 503) widget();
      };
      const stop = () => { clearInterval(timer); timer = 0; document.removeEventListener("visibilitychange", poll); };
      const poll = async () => {
        if (!tok || !document.getElementById(id)) return stop();
        if (Date.now() > until) { stop(); return; }
        const r = await ZG.pro.api("/api/auth/tg/poll", { token: tok, did: ZG.pro.did(), adult: true, role });
        if (r && r.ok && r.ticket) { stop(); tok = null; ZG.haptic("success"); ZG.toast(T("Ви увійшли")); changed(); }
        else if (r && r.status === 410) { stop(); tok = null; tb.href = "#"; if (adult.checked) fresh(); }
      };
      tb.onclick = (e) => {
        if (!adult.checked) { e.preventDefault(); ZG.toast(T("Вхід лише для дорослих: позначте, що вам виповнилося 18."), true); return; }
        if (!tok) { e.preventDefault(); ZG.toast(T("Зачекайте секунду і натисніть ще раз")); fresh(); return; }
        if (hint) hint.hidden = false;
        until = Date.now() + 10 * 60000;
        if (!timer) { timer = setInterval(poll, 2500); document.addEventListener("visibilitychange", poll); }
      };
      adult.addEventListener("change", () => { if (adult.checked && !tok) fresh(); });
      if (adult.checked) fresh();
    }
  }

  /** Кнопка «Спробувати 14 днів»: дорослий, що увійшов, — одразу; інакше — на сторінку для дорослих до входу. */
  async function tryTrial(after) {
    if (ZG.pro.who() === "adult") {
      const r = await ZG.pro.startTrial();
      if (r && r.ok) { ZG.haptic("success"); ZG.toast(r.already ? T("Пробний період уже використано") : T("Пробний період почався: 14 днів Pro")); if (after) after(); }
      else ZG.toast(ZG.pro.errText(r), true);
      return;
    }
    sessionStorage.setItem("zg:acct-focus", "1");
    if (ZG.creator && ZG.creator.nav) ZG.creator.nav("pro"); else { location.hash = "#pro"; ZG.go("pro"); }
  }

  /* ---------- вхід обов'язковий для дорослих (20.12.2026, рішення власника) ----------
     Батьки, репетитори й дорослі учні без входу бачать налаштування, «Як це працює» і пробні ігри; решта веде сюди. */
  function gateHTML(id) {
    return `<section class="panel zc-kidgate" id="h-kid"><button type="button" class="btn wide s-big" data-kidplay="1">🎮 ${E(T("Грає дитина"))}</button>
      <p class="mute small">${E(T("Дитині входити не треба: гра відкриється одразу."))}</p><div class="zc-kidage" hidden></div></section>
      <section class="panel zc-gate" id="h-gate"><h2>${E(T("Увійдіть, щоб продовжити"))}</h2>
      <p class="mute">${E(T("Без входу відкриті налаштування, «Як це працює» і пробні ігри. Робити свої ігри, збирати додаток, вести учнів і відкрити Pro можна після входу через Google або Telegram."))}</p>
      ${panel(id)}</section>`;
  }
  /* «Грає дитина» (28.12.2026): телефон у руках дитини, хоч в анкеті обрали «Батьки». Роль стає «Учень», вік 4–17 лишається; якщо віку немає або «Дорослі» — питаємо. */
  let kidNext = null; /* куди йти після вибору: зі сторінки входу — у розділ, який відкривали */
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-kidplay],[data-kidage]"); if (!b) return;
    const age = b.dataset.kidage || ZG.profile.get().age;
    if (!ZG.AGES[age] || age === "a") {
      const box = b.closest(".zc-kidgate").querySelector(".zc-kidage");
      box.innerHTML = `<p><b>${E(T("Скільки років дитині?"))}</b></p><div class="seg" role="group" aria-label="${E(T("Скільки років дитині?"))}">${Object.keys(ZG.AGES).filter((k) => k !== "a").map((k) => `<button type="button" data-kidage="${k}">${E(ZG.AGES[k].replace(/[^0-9–]/g, ""))}</button>`).join("")}</div>`;
      box.hidden = false; box.querySelector("button").focus(); return;
    }
    if (ZG.creator && ZG.creator.setWho) ZG.creator.setWho("student", age); else ZG.profile.set({ role: "student", age });
    ZG.haptic && ZG.haptic("success");
    if (ZG.curRoute === "signin" && kidNext) kidNext(); else ZG.go("home");
  });
  ZG.route("signin", (o) => {
    if (ZG.myTheme) ZG.setTheme(ZG.myTheme());
    const id = "zc-gacct";
    ZG.$("#app").innerHTML = `<div class="zc-gatepage" data-route="signin">${gateHTML(id)}<p><button type="button" class="btn ghost" data-a="home">← ${E(T("На головну"))}</button></p></div>`;
    ZG.$('#app [data-a="home"]').onclick = () => { if (ZG.creator && ZG.creator.nav) ZG.creator.nav("home"); else { location.href = ZG.base; } };
    const after = () => { if (ZG.needSignIn()) return render(id, after); if (o && o.to === "reload") return location.reload(); ZG.go((o && o.to) || "home", o && o.arg); };
    kidNext = after;
    render(id, after);
  });

  ZG.acctUI = { panel, render, tryTrial, gateHTML };
})();
