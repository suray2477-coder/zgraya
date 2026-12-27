/* Зграя — офлайн-додаток (PWA): встановлення, оновлення, «Розробник додатку» (дитина/батьки/вчитель),
   «Зграя для вчителя» (ігри класу, режим уроку), перенесення ігор і прогресу між пристроями без сервера.
   Маршрути: "app" (#app) — розробник, "transfer" (#transfer) — перенесення, "apphome" — стартовий екран додатка,
   "classgames" — ігри класу. Конфіг додатка: localStorage "zg2:app" = {v:1, type:"kid"|"teacher", name, emo, bg, theme, games:[id], ts}.
   Ім'я з пристрою (zg2:myname) нікуди не переноситься й не потрапляє в додаток. */
(function () {
  "use strict";
  const ZG = window.ZG;
  if (!ZG) return;
  const E = ZG.esc, T = ZG.t;
  const $ = (s, r) => ZG.$(s, r), $$ = (s, r) => ZG.$$(s, r);
  const APP = "zg2:app", DRAFT = "zg2:appdraft", LAUNCHED = "zg2:app:launched";
  const ROOT = new URL("./", location.href).href;
  const track = (t, p) => { try { if (ZG.track) ZG.track(t, p); } catch (e) {} };
  const play = (ev) => { try { if (ZG.sound) ZG.sound.play(ev); } catch (e) {} };
  const nav = (n) => (ZG.creator ? ZG.creator.nav(n) : ZG.go(n));
  const ss = { get: (k) => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) {} } };

  /* ================= середовище ================= */
  const UA = navigator.userAgent || "";
  const isIOS = /iPad|iPhone|iPod/.test(UA) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(UA);
  const inAppBrowser = /FBAN|FBAV|Instagram|Line\/|Telegram|Viber|WhatsApp|; wv\)/i.test(UA) || (isIOS && !/Safari/i.test(UA));
  const standalone = () => { try { return ["standalone", "fullscreen", "minimal-ui"].some((m) => matchMedia("(display-mode: " + m + ")").matches) || navigator.standalone === true; } catch (e) { return false; } };
  const platform = () => (isIOS ? "ios" : isAndroid ? "android" : "desktop");
  if (ZG.params.get("source") === "app") ss.set("zg:src", "app");
  /** Режим додатка: запущено з іконки (або start_url ?source=app). У Telegram — ніколи. */
  const appMode = () => !ZG.tg && (standalone() || ss.get("zg:src") === "app");
  const fullHome = () => ss.get("zg:full") === "1";
  const online = () => navigator.onLine !== false;
  const age = () => ZG.profile.get().age || "";
  const little = () => age() === "k";
  /** Тема як на головній: обрана в профілі, інакше за віком. */
  const myTheme = () => ZG.myTheme();

  /* ================= конфіг додатка ================= */
  const HEROES = ["🐺", "🦊", "🐱", "🐶", "🦄", "🐉", "🦖", "🐼", "🦁", "🐸", "🐙", "🦋", "🚀", "⚽", "🎮", "🌈", "⭐", "🏎️"];
  const SCHOOL = ["📚", "🧪", "🌍", "🧮", "🎨", "🎵", "🔬", "✏️", "📐", "🏛️"];
  const BGS = [["#ff7a1a", "#ffd23f"], ["#7b5cff", "#ff4fd8"], ["#12a150", "#c6ff3d"], ["#0a84ff", "#7cf7ff"], ["#e5364f", "#ff9a8b"], ["#0a0e1a", "#3d4f86"], ["#ff4fd8", "#ffb547"], ["#00a99d", "#3d7bff"]];
  const getCfg = () => { const c = ZG.store.get(APP, null); return c && c.v === 1 && c.name && (c.type === "kid" || c.type === "teacher") ? c : null; };
  const blank = (type) => ({ v: 1, type, name: "", emo: type === "teacher" ? "📚" : "🐺", bg: type === "teacher" ? 3 : 1, theme: "", games: [], ts: 0 });

  /* фільтр слів у назві (uk/en/ru, простий список коренів) */
  /* 26.12: слово шукаємо як слово, а не як шматок («Секстант», «Essex», «Сучкова» — можна), латинські й цифрові двійники літер зводимо до кирилиці.
     HARD — корені, яких у звичайних словах немає; SOFT — лише на початку слова; WORD — лише ціле слово. */
  const HARD = /ху[йїиеєюя](?!р)|х\*+[йїеєюя]|п[иіеї]зд|п\*+зд|бл[яьi]+[дт](?!к)|б\*+[яд]|зал[уy]п|г[іао]вн|шлюх|г[ао]ндон|й[оеё]б|дол[бп]о[йеє]б|м[уy]дак|м[уy]дил|порн[оуі]|нацист|г[іи]тлер|f[\W_]*u[\W_]*c[\W_]*k|f\*+c?k|fck|shit(?!a(?!s)|o)|nahu[iy]|naxu[iy]|bitch|whore|asshole|nigg|porn|hitler|blya[dt]|bliat|pizd|pidar|pidor|zalup|mudak|gandon/;
  const SOFT = /^(?:п[іи]д[аоіи]р(?:$|[аиуі]$|[аоие]?[сщкч])|[єеёй]б(?!оніт|онит|ігейл)[аиіуло]|(?:за|ви|вы|на|про|по|у|в|об|до|від|от|роз|раз)[йьъ]?[єеё]б[аиіул]|сучар|сучон|сучк[аиоу]$|дроч|срак|жоп|педик(?!юр)|деб[іи]л|секс(?!т|[оа]фон)|лошар|ебат|cunt|pussy(?!cat)|slut|bastard|nazi(?![rm])|dickhead|faggot|ebat|eban(?!k)|ebla|zhop|dolbo)/;
  const WORD = new Set("сука суки суко суку сучий курва курви курво курву лох лоха лохи лохи чмо тупий тупа тупиця тупой тупая тупица ідіот идиот кретин дебил дебіл пеніс пенис penis sex sexy sexi dick dicks cock cocks fag fags suka suki cyka huy hui xuy kys".split(" "));
  const LAT = { a: "а", b: "в", c: "с", e: "е", h: "н", i: "і", k: "к", m: "м", o: "о", p: "р", t: "т", x: "х", y: "у", s: "с", u: "у", z: "з" };
  /* звичайні слова, у яких корінь збігся випадково, і приставки, за якими лайку ховають («суперкурва», «megadick») */
  const SAFE = /^(?:(?:за|під|пере|об|по|роз|на)?(?:страх|псих|мах)у(?:й|ю|є|еш|єш|ем|ємо|ют|ють|йся|юсь|юся|ється|ються)|snigger(?:s|ing|ed)?)$/;
  const PRE = /^(?:супер|мега|ультра|гіпер|моя|мій|мой|твоя|твій|твой|super|mega|ultra|big|my)(?=.{3})/;
  const DIG = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", "@": "a", $: "s", "!": "i" };
  const isBad = (s) => {
    const raw = String(s).replace(/([a-zа-яіїєґ])([A-ZА-ЯІЇЄҐ])/g, "$1 $2");
    const forms = (t) => { t = t.toLowerCase(); const l = t.replace(/[01345@$!]/g, (c) => DIG[c]); return [t.replace(/\d+/g, " "), l].flatMap((x) => [x, x.replace(/[a-z]/g, (c) => LAT[c] || c)]); };
    return forms(raw).concat(forms(String(s))).some((x) => {
      const ws = x.split(/[^a-zа-яіїєґё]+/).filter(Boolean);
      if (HARD.test(x.split(/[\s\-_.]+/).filter((w) => !SAFE.test(w)).join(""))) return true;
      return ws.concat(ws.length > 1 && ws.every((w) => w.length === 1) ? ws.join("") : []).some((w) => [w, w.replace(PRE, "")].some((y) => WORD.has(y) || SOFT.test(y)));
    });
  };
  ZG.isBad = isBad;
  const cleanName = (s, max) => String(s || "").replace(/https?:\S+|www\.\S+|@\S+|\d{5,}/gi, "").replace(/[<>"]/g, "").replace(/\s+/g, " ").trim().slice(0, max);

  /* ================= іконка ================= */
  const EMO_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Twemoji Mozilla",sans-serif';
  function rrect(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
  /** shape: "any" — заокруглена; "full" — квадрат на весь кадр (iOS сам заокруглює); "maskable" — з безпечною зоною. */
  function iconCanvas(cfg, size, shape) {
    const c = document.createElement("canvas"); c.width = c.height = size;
    const x = c.getContext("2d"), bg = BGS[cfg.bg] || BGS[0];
    const g = x.createLinearGradient(0, 0, size, size); g.addColorStop(0, bg[0]); g.addColorStop(1, bg[1]);
    x.fillStyle = g;
    if (shape === "any") { rrect(x, 0, 0, size, size, size * 0.22); x.fill(); } else x.fillRect(0, 0, size, size);
    const hl = x.createRadialGradient(size * 0.3, size * 0.2, 0, size * 0.3, size * 0.2, size * 0.8);
    hl.addColorStop(0, "rgba(255,255,255,.28)"); hl.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = hl; if (shape === "any") { rrect(x, 0, 0, size, size, size * 0.22); x.fill(); } else x.fillRect(0, 0, size, size);
    x.font = Math.round(size * (shape === "maskable" ? 0.44 : 0.58)) + "px " + EMO_FONT;
    x.textAlign = "center"; x.textBaseline = "middle";
    x.shadowColor = "rgba(0,0,0,.25)"; x.shadowBlur = size * 0.04; x.shadowOffsetY = size * 0.02;
    x.fillText(cfg.emo || "🐺", size / 2, size / 2 + size * 0.04);
    return c;
  }
  const iconURL = (cfg, size, shape) => { try { return iconCanvas(cfg, size || 192, shape || "any").toDataURL("image/png"); } catch (e) { return ROOT + "icons/icon-192.png"; } };
  const toBlob = (c) => new Promise((res) => { try { c.toBlob((b) => res(b), "image/png"); } catch (e) { res(null); } });

  /** Мета-теги для iPhone (назва й іконка беруться з них у момент «На початковий екран»). */
  function applyHead(cfg) {
    const head = document.head;
    const meta = (n) => head.querySelector('meta[name="' + n + '"]') || head.appendChild(Object.assign(document.createElement("meta"), { name: n }));
    const link = (rel) => head.querySelector('link[rel="' + rel + '"]') || head.appendChild(Object.assign(document.createElement("link"), { rel }));
    meta("apple-mobile-web-app-title").content = cfg ? cfg.name : "Зграя";
    link("apple-touch-icon").href = cfg ? iconURL(cfg, 180, "full") : ROOT + "icons/apple-touch-icon.png";
    if (cfg && appMode()) meta("theme-color").content = (BGS[cfg.bg] || BGS[0])[0];
  }
  /* має збігатися з manifest.webmanifest */
  const RELATED = [{ platform: "webapp", url: "https://zgraya.org/manifest.webmanifest" }];
  const SHARE_TARGET = { action: "/?zgshare=1", method: "GET", params: { title: "zgt", text: "zgx", url: "zgu" } };
  function bumpManifest(v) { const l = document.head.querySelector('link[rel="manifest"]'); if (l) l.href = ROOT + "manifest.webmanifest?v=" + (v || Date.now()); }
  /** Особистий маніфест і іконки кладемо в кеш — Service Worker віддає їх замість стандартних. */
  async function publishCfg(cfg) {
    applyHead(cfg);
    if (!("caches" in window)) return;
    try {
      if (!cfg) { await caches.delete("zg-app"); bumpManifest(); return; }
      const c = await caches.open("zg-app"), bg = BGS[cfg.bg] || BGS[0];
      const man = {
        id: "/", name: cfg.name, short_name: cfg.name, description: T("Мій додаток у «Зграї». Працює без інтернету."),
        lang: ZG.lang === "custom" ? "uk" : ZG.lang, start_url: cfg.type === "teacher" ? "/?source=app#teacher" : "/?source=app", scope: "/",
        display: "standalone", background_color: bg[0], theme_color: bg[0],
        related_applications: RELATED, share_target: SHARE_TARGET, launch_handler: { client_mode: ["navigate-existing", "auto"] }, handle_links: "preferred",
        icons: [
          { src: "/icons/app-192.png?v=" + cfg.ts, sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icons/app-512.png?v=" + cfg.ts, sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/icons/app-maskable-512.png?v=" + cfg.ts, sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      };
      await c.put(new URL("__app/manifest.json", ROOT).href, new Response(JSON.stringify(man), { headers: { "content-type": "application/manifest+json" } }));
      for (const [name, size, shape] of [["app-192", 192, "any"], ["app-512", 512, "any"], ["app-maskable-512", 512, "maskable"]]) {
        const b = await toBlob(iconCanvas(cfg, size, shape));
        if (b) await c.put(new URL("__app/" + name + ".png", ROOT).href, new Response(b, { headers: { "content-type": "image/png" } }));
      }
      bumpManifest(cfg.ts);
    } catch (e) {}
  }
  function saveCfg(cfg) { cfg.ts = ZG.now(); ZG.store.set(APP, cfg); publishCfg(cfg); applyChrome(); }

  /** Шапка в режимі додатка: власна іконка й назва замість «Зграя». */
  function applyChrome() {
    const cfg = getCfg(), logo = $(".topbar .logo");
    if (!logo) return;
    if (cfg && appMode()) {
      const bg = BGS[cfg.bg] || BGS[0];
      logo.innerHTML = `<i class="ap-logo" style="background:linear-gradient(135deg,${bg[0]},${bg[1]})">${E(cfg.emo)}</i>${E(cfg.name)}`;
      if (appMode()) document.body.classList.add("ap-mode");
    }
  }

  /* ================= встановлення ================= */
  let deferred = null, installedNow = false;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; refreshInstall(); });
  window.addEventListener("appinstalled", () => { installedNow = true; deferred = null; refreshInstall(); ZG.toast(T("Додаток встановлено! Шукай іконку на екрані.")); play("level_up"); });

  const SHARE_SVG = '<svg class="ap-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  function installHTML() {
    let h;
    if (ZG.tg) h = `<p>${E(T("У Telegram додаток не встановлюється. Відкрий zgraya.org у браузері телефона й встанови звідти — ігри перенеси кнопкою нижче."))}</p><button class="btn ghost sm" data-ap="copysite">${E(T("Копіювати адресу сайту"))}</button>`;
    else if (standalone()) h = `<p class="ap-okline">✅ ${E(T("Ти вже в додатку."))}</p><p class="mute small">${E(T("Нова іконка чи назва не з'явилися на екрані? Перенеси ігри, видали додаток і встанови знову."))}</p>`;
    else if (installedNow) h = `<p class="ap-okline">✅ ${E(T("Встановлено! Шукай іконку на екрані."))}</p>`;
    else if (deferred) h = `<button class="btn wide ap-big" data-ap="install">📲 ${E(platform() === "desktop" ? T("Встановити на комп'ютер") : T("Встановити на телефон"))}</button>`;
    else if (isIOS && inAppBrowser) h = `<p>${E(T("Цей браузер не вміє встановлювати додатки. Відкрий zgraya.org у Safari."))}</p><button class="btn ghost sm" data-ap="copysite">${E(T("Копіювати адресу сайту"))}</button>`;
    else if (isIOS) h = `<ol class="ap-ios">
        <li><span class="ap-key">•••</span> ${E(T("Натисни три крапки або кнопку «Поділитися»"))} <span class="ap-key">${SHARE_SVG}</span></li>
        <li>${E(T("Обери «На початковий екран»"))} <span class="ap-key">＋</span></li>
        <li>${E(T("Залиш увімкненим «Відкривати як вебпрограму» і натисни «Додати»"))}</li></ol>
        <p class="mute small">${E(T("На iPhone додаток має окреме сховище: після встановлення перенеси в нього ігри (кнопка нижче)."))}</p>`;
    else if (hasApp) h = `<p class="ap-okline">✅ ${E(T("У тебе вже є додаток «Зграї» на цьому пристрої — відкрий його з іконки на екрані."))}</p><p class="mute small">${E(T("Нові назва й іконка з'являться на екрані самі після кількох запусків додатка."))}</p>`;
    else {
      const mac = /Macintosh/.test(UA) && !isIOS;
      h = `<p>${E(T("Відкрий меню браузера (⋮ або ☰) і обери «Встановити додаток» або «Додати на головний екран»."))}</p>`
        + (isAndroid ? `<p class="mute small">${E(T("Немає такого пункту? Можливо, додаток уже стоїть: шукай його іконку на екрані."))}</p>` : "")
        + (mac ? `<p class="mute small">${E(T("На Mac у Safari: меню «Файл» → «Додати в Dock»."))}</p>` : "");
    }
    return `<div class="ap-install">${h}</div>`;
  }
  /* 20.12.2026: чи вже встановлено додаток із цього сайту (Chrome на Android — через related_applications у маніфесті).
     Тоді замість підказки «Встановити» кажемо відкрити наявний додаток: Chrome другий такий самий не поставить. */
  let hasApp = false;
  try {
    if (!standalone() && !ZG.tg && navigator.getInstalledRelatedApps) navigator.getInstalledRelatedApps().then((l) => { if (l && l.length) { hasApp = true; refreshInstall(); } }).catch(() => {});
  } catch (e) {}
  function bindInstall(root) {
    $$("[data-ap=install]", root).forEach((b) => (b.onclick = async () => {
      if (!deferred) return refreshInstall();
      const ev = deferred; deferred = null;
      try { ev.prompt(); const r = await ev.userChoice; if (r && r.outcome === "accepted") { installedNow = true; ZG.haptic("success"); } } catch (e) {}
      refreshInstall();
    }));
    $$("[data-ap=copysite]", root).forEach((b) => (b.onclick = () => ZG.copy("https://zgraya.org/")));
  }
  function refreshInstall() { $$(".ap-install").forEach((el) => { const w = document.createElement("div"); w.innerHTML = installHTML(); const n = w.firstElementChild; el.replaceWith(n); bindInstall(n.parentNode); }); }

  /* ================= перенесення ігор і прогресу ================= */
  const TKEY = "zg2:teacher:reports", GKEY = "zg2:teacher:groups";
  /* приватна колода (js/private.js): шифр і код репетитора переносимо разом із грою */
  const privBits = (x) => { const o = {}; if (typeof x.pg === "string" && ZG.priv && ZG.priv.is(x.pg)) { o.pg = x.pg; if (typeof x.pk === "string") o.pk = x.pk.slice(0, 16); } return o; };
  const stamp = (p) => {
    let m = 0;
    if (!p || typeof p !== "object") return 0;
    (Array.isArray(p.sessions) ? p.sessions : []).forEach((s) => { if (s && s.ts > m) m = s.ts; });
    (Array.isArray(p.sims) ? p.sims : []).forEach((s) => { if (s && s.ts > m) m = s.ts; });
    Object.values(p.cards && typeof p.cards === "object" ? p.cards : {}).forEach((c) => { if (c && c.last > m) m = c.last; });
    return m;
  };
  const slim = (p) => Object.assign({}, p, { sessions: (p.sessions || []).slice(-30), sims: (p.sims || []).slice(-10) });
  const X = {
    collect() {
      const lib = ZG.library.list().filter((x) => x && x.id && x.raw);
      const prog = {};
      lib.forEach((x) => { const p = ZG.store.get(ZG.progress.key(x.id), null); if (p) prog[x.id] = slim(p); });
      const prof = Object.assign({}, ZG.profile.get());
      const d = { v: 1, k: "zgx", ts: ZG.now(), lib, prog, prof, app: getCfg() };
      /* предмети, обрані вручну, і незавершені раунди */
      const sbj = ZG.store.get("zg2:sbj", null); if (sbj && Object.keys(sbj).length) d.sbj = sbj;
      const run = {}; lib.forEach((x) => { const r = ZG.store.get("zg2:run:" + x.id, null); if (r) run[x.id] = r; }); if (Object.keys(run).length) d.run = run;
      const tch = ZG.store.get(TKEY, null);
      if (tch && ((tch.r && tch.r.length) || (tch.a && tch.a.length))) d.tch = { r: tch.r || [], a: tch.a || [] };
      const grp = ZG.store.get(GKEY, null);
      if (grp && Array.isArray(grp.list) && grp.list.length) d.grp = grp;
      return d;
    },
    code: (d) => "ZGX1:" + ZG.enc(d),
    link: (d) => ROOT + "?imp=" + ZG.enc(d),
    /** Дані з будь-якого тексту: посилання ?imp=, код ZGX1:… */
    parse(text) {
      const s = String(text || "");
      const m = s.match(/[?&]imp=([A-Za-z0-9+\-$_ ]+)/) || s.match(/ZGX1:([A-Za-z0-9+\-$_]+)/);
      if (!m) return null;
      const d = ZG.dec(m[1].replace(/ /g, "+"));
      return d && d.v === 1 && d.k === "zgx" && Array.isArray(d.lib) ? d : null;
    },
    summary(d) {
      const have = new Set(ZG.library.list().map((x) => x.id));
      const games = d.lib.filter((x) => x && x.id && x.raw);
      const prog = Object.keys(d.prog || {});
      const newer = prog.filter((gid) => { const loc = ZG.store.get(ZG.progress.key(gid), null); return !loc || JSON.stringify(ZG.progress.merge(loc, d.prog[gid])) !== JSON.stringify(loc); });
      const rep = d.tch ? (d.tch.r || []).length + (d.tch.a || []).length : 0;
      return { games: games.length, fresh: games.filter((x) => !have.has(x.id)).length, prog: prog.length, newer: newer.length, prof: !!d.prof, app: d.app && d.app.name ? d.app : null, rep };
    },
    merge(d) {
      const lib = ZG.library.list(), have = new Set(lib.map((x) => x.id));
      const add = d.lib.filter((x) => x && typeof x.id === "string" && /^[0-9a-z]{1,13}$/.test(x.id) && typeof x.raw === "string" && !have.has(x.id) && ZG.dec(x.raw))
        .map((x) => Object.assign(x.from === "parent" ? { id: x.id, raw: x.raw, t: String(x.t || "").slice(0, 80), ts: +x.ts || ZG.now(), from: "parent" } : { id: x.id, raw: x.raw, t: String(x.t || "").slice(0, 80), ts: +x.ts || ZG.now() }, privBits(x)));
      ZG.store.set("zg2:lib", lib.concat(add).sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 60));
      let np = 0;
      Object.keys(d.prog || {}).forEach((gid) => {
        const inc = d.prog[gid];
        if (!/^[0-9a-z]{1,13}$/.test(gid) || !inc || typeof inc !== "object" || typeof inc.cards !== "object") return;
        const loc = ZG.store.get(ZG.progress.key(gid), null);
        /* зводимо по картках: нічого не губиться ні з того, ні з цього пристрою */
        const m = ZG.progress.merge(loc, inc);
        if (JSON.stringify(m) !== JSON.stringify(loc)) { ZG.store.set(ZG.progress.key(gid), m); np++; }
      });
      if (d.sbj && typeof d.sbj === "object") { const cur = ZG.store.get("zg2:sbj", {}) || {}; Object.keys(d.sbj).forEach((k) => { if (!cur[k] && typeof d.sbj[k] === "string" && ZG.subjectInfo && ZG.subjectInfo(d.sbj[k])) cur[k] = d.sbj[k]; }); ZG.store.set("zg2:sbj", cur); }
      if (d.run && typeof d.run === "object") Object.keys(d.run).forEach((gid) => { const r = d.run[gid], cur = ZG.store.get("zg2:run:" + gid, null); if (r && r.v === 1 && /^[0-9a-z]{1,13}$/.test(gid) && (!cur || (r.ts || 0) > (cur.ts || 0))) ZG.store.set("zg2:run:" + gid, r); });
      /* профіль: на «чистому» пристрої — весь, інакше доповнюємо лише порожні поля */
      if (d.prof && typeof d.prof === "object") {
        const cur = ZG.profile.get(), inc = {};
        /* профіль дорослого (батьки, вчитель) на пристрій дитини не переносимо — лише мову й стиль,
           інакше дитина грала б як «Мама» в ролі «Батьки» */
        const adult = d.prof.role && d.prof.role !== "student";
        (adult ? ["theme", "lang"] : ["nick", "age", "role", "gender", "theme", "lang", "setup"]).forEach((k) => { if (d.prof[k] != null && d.prof[k] !== "") inc[k] = d.prof[k]; });
        if (inc.nick) inc.nick = ZG.cleanNick(inc.nick);
        const next = cur.setup ? Object.assign({}, inc, Object.fromEntries(Object.entries(cur).filter(([, v]) => v != null && v !== ""))) : Object.assign({}, cur, inc);
        ZG.store.set("zg2:profile", next);
        if (!cur.setup && inc.lang && ZG.LANGS[inc.lang]) ZG.setLang(inc.lang);
      }
      if (d.app && d.app.v === 1 && d.app.name) {
        const cur = getCfg();
        if (!cur || (+d.app.ts || 0) > (cur.ts || 0)) {
          const a = Object.assign(blank(d.app.type === "teacher" ? "teacher" : "kid"), {
            name: cleanName(d.app.name, d.app.type === "teacher" ? 20 : 12), emo: String(d.app.emo || "🐺").slice(0, 8), bg: Math.max(0, Math.min(BGS.length - 1, +d.app.bg || 0)),
            theme: ZG.THEMES[d.app.theme] ? d.app.theme : "", games: Array.isArray(d.app.games) ? d.app.games.filter((g) => typeof g === "string").slice(0, 40) : [], ts: +d.app.ts || ZG.now() });
          if (a.name && !isBad(a.name)) { ZG.store.set(APP, a); publishCfg(a); }
        }
      }
      let nr = 0;
      if (d.tch && ZG.teacher) {
        const cur = ZG.store.get(TKEY, null) || {}, r = Array.isArray(cur.r) ? cur.r : [], a = Array.isArray(cur.a) ? cur.a : [];
        const uid = (x) => x.gid + "|" + String(x.n || "").trim().toLowerCase() + "|" + x.ts;
        const sr = new Set(r.map(uid)), sa = new Set(a.map(uid));
        /* вхідні звіти очищаємо тим самим кодом, що й кабінет вчителя */
        (Array.isArray(d.tch.r) ? d.tch.r : []).map(ZG.teacher.cleanR).forEach((x) => { if (x && !sr.has(uid(x))) { sr.add(uid(x)); r.push(x); nr++; } });
        (Array.isArray(d.tch.a) ? d.tch.a : []).map(ZG.teacher.cleanA).forEach((x) => { if (x && !sa.has(uid(x))) { sa.add(uid(x)); a.push(x); nr++; } });
        ZG.store.set(TKEY, { r, a });
      }
      if (d.grp && ZG.teacher && ZG.teacher.mergeGroups) nr += ZG.teacher.mergeGroups(d.grp);
      return { games: add.length, prog: np, rep: nr };
    },
  };
  ZG.transfer = X;

  /* ================= гра за посиланням → одразу в додаток (15.12.2026) =================
     Посилання на гру (?g=…, коротке ?s=…) можна вставити в додатку, поділитися ним у додаток (Android: «Поділитися → Зграя»)
     або відкрити — гра лягає в «Мої ігри» й на полицю додатка, веб-версію відкривати не треба.
     Гру, зроблену в новішій збірці сайту (поле zv), додаток бере лише після оновлення: є інтернет — оновлюється сам
     і додає гру після перезапуску; немає — гра чекає в черзі zg2:app:pend, поки з'явиться мережа. */
  const PEND = "zg2:app:pend";
  const pendingGames = () => { const l = ZG.store.get(PEND, []); return Array.isArray(l) ? l.filter((r) => typeof r === "string") : []; };
  /** Гра з довільного тексту з посиланням ?g=…: {raw, g} або null. */
  function gameFrom(text) {
    const m = String(text || "").match(/[?&]g=([A-Za-z0-9+\-$_ ]+)/);
    if (!m) return null;
    const raw = m[1].replace(/ /g, "+"), g = ZG.dec(raw);
    return g && Array.isArray(g.p) && Array.isArray(g.e) && g.p.length + g.e.length ? { raw, g } : null;
  }
  /** Коротке посилання ?s=ID → рядок параметрів довгого (лише з інтернетом). */
  async function expandText(text) {
    const m = String(text || "").match(/[?&]s=([A-Za-z0-9_-]+)/);
    if (!m || !ZG.API || !online()) return null;
    try { const r = await fetch(ZG.API + "/api/s/" + encodeURIComponent(m[1])); const d = r.ok ? await r.json() : null; return d && typeof d.q === "string" ? "?" + d.q : null; } catch (e) { return null; }
  }
  /** Покласти гру в «Мої ігри» і на полицю дитячого додатка. */
  function putGame(raw, g) {
    const id = ZG.hash(raw), known = ZG.library.list().some((x) => x.id === id);
    ZG.library.add(Object.assign({}, g, { id, raw }, !known && g.r === "parent" ? { from: "parent" } : {}));
    const cfg = getCfg();
    if (cfg && cfg.type === "kid" && cfg.games.indexOf(id) < 0) { cfg.games = [id].concat(cfg.games).slice(0, 40); ZG.store.set(APP, cfg); }
    const kn = ZG.store.get(KNOWN, null); if (Array.isArray(kn) && kn.indexOf(id) < 0) { kn.push(id); ZG.store.set(KNOWN, kn.slice(-200)); }
    return { id, known };
  }
  /** Текст (посилання) → гра в додатку. false — у тексті немає посилання на гру. */
  async function addGameLink(text) {
    let x = gameFrom(text);
    if (!x && /[?&]s=[A-Za-z0-9_-]+/.test(String(text || ""))) {
      const q = await expandText(text); x = q && gameFrom(q);
      if (!x) { ZG.toast(online() ? T("Не вдалося відкрити коротке посилання. Попроси надіслати його ще раз.") : T("Коротке посилання відкривається лише з інтернетом. Підключись і спробуй ще раз."), true); return true; }
    }
    if (!x) return false;
    if (ZG.newerBuild(x.g.zv)) {
      ZG.store.set(PEND, pendingGames().filter((r) => r !== x.raw).concat([x.raw]).slice(-20));
      ZG.toast(online() ? T("Цю гру зроблено в новішій версії Зграї. Оновлюю додаток — гра додасться сама.") : T("Цю гру зроблено в новішій версії Зграї. Підключись до інтернету — додаток оновиться й сам додасть гру."));
      checkUpdate(true);
      return true;
    }
    const r = putGame(x.raw, x.g);
    ZG.haptic("success"); play("level_up");
    ZG.toast(r.known ? T("Гра «{0}» уже є в додатку", x.g.t || T("Тренування")) : T("Гру «{0}» додано в додаток", x.g.t || T("Тренування")));
    return true;
  }
  /** Після оновлення: додати ігри, що чекали на новішу версію додатка. */
  function flushPending() {
    const l = pendingGames(); if (!l.length) return;
    const left = []; let n = 0;
    l.forEach((raw) => { const g = ZG.dec(raw); if (!g || !Array.isArray(g.p) || !Array.isArray(g.e)) return; if (ZG.newerBuild(g.zv)) left.push(raw); else { putGame(raw, g); n++; } });
    ZG.store.set(PEND, left);
    if (n) setTimeout(() => ZG.toast(T("Додано ігор, що чекали на оновлення: {0}", n)), 1200);
  }
  /** Нові ігри з веб-версії (на Android і комп'ютері в додатка спільне сховище з браузером) — одразу на полицю дитячого додатка. */
  const KNOWN = "zg2:app:known";
  function shelfNew(cfg) {
    if (!cfg || cfg.type !== "kid") return 0;
    const lib = ZG.library.list(), kn = ZG.store.get(KNOWN, null);
    const smp = ZG.creator && ZG.creator.sampleIds ? ZG.creator.sampleIds() : []; /* ігри-приклади на полицю самі не йдуть */
    const fresh = lib.filter((x) => cfg.games.indexOf(x.id) < 0 && smp.indexOf(x.id) < 0 && (Array.isArray(kn) ? kn.indexOf(x.id) < 0 : (x.ts || 0) > (cfg.ts || 0)) && ZG.dec(x.raw));
    ZG.store.set(KNOWN, lib.map((x) => x.id).slice(0, 200));
    if (!fresh.length) return 0;
    cfg.games = fresh.map((x) => x.id).concat(cfg.games).slice(0, 40);
    ZG.store.set(APP, cfg);
    return fresh.length;
  }

  /* ================= «Зв'язати пристрої» — автосинхронізація без реєстрації (Pro, 06.12.2026) =================
     «Ключ родини» (20 випадкових байтів) знають лише зв'язані пристрої. Пакет (як для перенесення + Pro-доступ)
     стискається й шифрується на пристрої AES-GCM; сервер бачить лише шифротекст під id = SHA-256(ключ|id).
     Зведення — X.merge (по картках), тож одночасна гра на двох пристроях нічого не губить. */
  const SK = "zg2:sync";
  const B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  const sy = { busy: false, timer: 0, last: 0 };
  const sGet = () => ZG.store.get(SK, null);
  const sSet = (v) => (v ? ZG.store.set(SK, v) : ZG.store.del(SK));
  function newKey() { const b = crypto.getRandomValues(new Uint8Array(20)); let bits = 0, val = 0, out = ""; b.forEach((x) => { val = (val << 8) | x; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } }); return out; }
  const fmtKey = (k) => k.match(/.{1,4}/g).join("-");
  /** Ключ з будь-якого тексту: посилання #sync=…, «ABCD-EFGH-…», малі літери, O→0, I/L→1. */
  function readKey(s) {
    s = String(s || ""); const m = s.match(/#sync=([0-9A-Za-z-]+)/); if (m) s = m[1];
    s = s.toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
    return /^[0-9A-HJKMNP-TV-Z]{32}$/.test(s) ? s : "";
  }
  const shaHex = async (s) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))).map((x) => x.toString(16).padStart(2, "0")).join("");
  async function keys(k) {
    const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(k + "|enc"));
    return { id: await shaHex(k + "|id"), wt: await shaHex(k + "|w"), aes: await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]) };
  }
  const b64u = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  const unb64u = (s) => { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  async function pipe(u8, stream) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer()); }
  async function seal(K, obj) {
    const z = await pipe(new TextEncoder().encode(JSON.stringify(obj)), new CompressionStream("gzip"));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, K.aes, z));
    const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return b64u(out);
  }
  async function unseal(K, s) {
    const u = unb64u(s), pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: u.subarray(0, 12) }, K.aes, u.subarray(12));
    return JSON.parse(new TextDecoder().decode(await pipe(new Uint8Array(pt), new DecompressionStream("gzip"))));
  }
  /** Що синхронізується: усе, що й при перенесенні. */
  /* 20.12.2026: Pro більше не їде синхронізацією — його видає сервер за квитком (вхід дорослого або код батьків) */
  function syncPack() { const d = X.collect(); delete d.app; return d; }
  function syncMerge(d) {
    if (!d || d.k !== "zgx") return null;
    const r = X.merge(Object.assign({}, d, { app: null }));
    return r;
  }
  const SYNC_API = () => (ZG.API ? ZG.API + "/api/sync/" : "");
  /** Один цикл: забрати → звести → віддати. Повертає {ok, changed} або {error}. */
  async function syncNow(opt) {
    const st = sGet(); if (!st || !st.k || !SYNC_API() || !navigator.onLine) return { error: "off" };
    if (!ZG.pro.isPro() && !(opt && opt.force)) return { error: "pro" };
    if (sy.busy) return { error: "busy" };
    if (typeof CompressionStream === "undefined" || !crypto.subtle) return { error: "old" };
    sy.busy = true;
    try {
      const K = await keys(st.k);
      let changed = false;
      for (let attempt = 0; attempt < 3; attempt++) {
        const g = await fetch(SYNC_API() + K.id, { cache: "no-store" });
        let ver = 0;
        if (g.ok) {
          const j = await g.json(); ver = j.ver;
          if (ver !== st.ver || opt && opt.pull) { const d = await unseal(K, j.data); const before = JSON.stringify(syncPack()); syncMerge(d); changed = changed || JSON.stringify(syncPack()) !== before; }
        } else if (g.status !== 404) throw new Error("get " + g.status);
        const pack = syncPack(), h = await shaHex(JSON.stringify(Object.assign({}, pack, { ts: 0 })));
        if (g.ok && h === st.h && ver === st.ver) { st.last = ZG.now(); sSet(st); return { ok: true, changed }; }
        const p = await fetch(SYNC_API() + K.id, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ data: await seal(K, pack), ver, wt: K.wt }) });
        if (p.status === 409) continue;
        if (p.status === 429) { schedule(3000); return { ok: true, changed }; }
        if (p.status === 403) return { error: "key" };
        if (!p.ok) throw new Error("post " + p.status);
        const j2 = await p.json();
        Object.assign(st, { ver: j2.ver, h, last: ZG.now() }); sSet(st);
        return { ok: true, changed };
      }
      return { error: "conflict" };
    } catch (e) { return { error: "net" }; }
    finally { sy.busy = false; }
  }
  function schedule(ms) {
    clearTimeout(sy.timer);
    sy.timer = setTimeout(async () => {
      const r = await syncNow();
      /* на головній одразу показати ігри й прогрес, що прийшли з іншого пристрою */
      if (r.changed && (ZG.curRoute === "home" || !ZG.curRoute) && !location.hash && !ZG.params.get("g") && document.querySelector("#h-lib")) ZG.go("home");
    }, ms);
  }
  ZG.sync = { now: syncNow, schedule, state: sGet, readKey };
  /* коли синхронізувати: при відкритті, після збереження прогресу (раунд, відповідь), при поверненні у вкладку */
  if (ZG.progress && !ZG.progress.save.__sy) {
    const sv = ZG.progress.save;
    ZG.progress.save = function (gid, p) { sv.call(this, gid, p); if (sGet()) schedule(8000); };
    ZG.progress.save.__sy = 1;
  }
  document.addEventListener("visibilitychange", () => { if (!sGet()) return; if (document.hidden) syncNow(); else schedule(800); });
  window.addEventListener("online", () => { if (sGet()) schedule(1500); });
  if (sGet()) schedule(2000);

  /* ---------- QR: одне посилання або кілька кадрів по черзі ---------- */
  const CHUNK = 600;
  function qrFrames(d) {
    const link = X.link(d);
    if (link.length <= CHUNK + 40) return [link];
    const enc = ZG.enc(d), sid = ZG.hash(enc).slice(0, 5), n = Math.ceil(enc.length / CHUNK), out = [];
    for (let i = 0; i < n; i++) out.push("ZGX1/" + (i + 1) + "/" + n + "/" + sid + "/" + enc.slice(i * CHUNK, (i + 1) * CHUNK));
    return out;
  }
  const loadScript = (src) => new Promise((res, rej) => { if (window.jsQR) return res(); const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  /** Камера → текст QR. BarcodeDetector, де є (Android/Chrome), інакше локальна бібліотека jsQR (iPhone). */
  async function scanner(box, onText) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { ZG.toast(T("Камера тут недоступна. Встав код вручну."), true); return null; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false }); }
    catch (e) { ZG.toast(T("Немає доступу до камери. Дозволь камеру в налаштуваннях браузера або встав код."), true); return null; }
    const v = document.createElement("video");
    v.setAttribute("playsinline", ""); v.muted = true; v.srcObject = stream; v.className = "ap-video";
    box.innerHTML = ""; box.appendChild(v); box.insertAdjacentHTML("beforeend", '<i class="ap-aim" aria-hidden="true"></i>');
    try { await v.play(); } catch (e) {}
    let det = null;
    if ("BarcodeDetector" in window) { try { const f = await window.BarcodeDetector.getSupportedFormats(); if (f.indexOf("qr_code") >= 0) det = new window.BarcodeDetector({ formats: ["qr_code"] }); } catch (e) {} }
    if (!det) { try { await loadScript(ROOT + "lib/jsqr.min.js"); } catch (e) { ZG.toast(T("Не вдалося запустити сканер. Встав код вручну."), true); } }
    const cv = document.createElement("canvas"), cx = cv.getContext("2d", { willReadFrequently: true });
    let stop = false;
    const tick = async () => {
      if (stop) return;
      try {
        if (v.readyState >= 2) {
          let txt = null;
          if (det) { const r = await det.detect(v); if (r && r[0]) txt = r[0].rawValue; }
          else if (window.jsQR) {
            const w = v.videoWidth, h = v.videoHeight, k = Math.min(1, 800 / Math.max(w, h));
            cv.width = Math.round(w * k); cv.height = Math.round(h * k); cx.drawImage(v, 0, 0, cv.width, cv.height);
            const im = cx.getImageData(0, 0, cv.width, cv.height), r = window.jsQR(im.data, im.width, im.height, { inversionAttempts: "dontInvert" });
            if (r && r.data) txt = r.data;
          }
          if (txt) onText(txt);
        }
      } catch (e) {}
      if (!stop) setTimeout(tick, 110);
    };
    tick();
    return { stop() { stop = true; try { stream.getTracks().forEach((t) => t.stop()); } catch (e) {} v.remove(); } };
  }

  /* ---------- сторінка «Перенести» ---------- */
  let txTab = "send", txTimer = 0, txScan = null;
  const stopTx = () => { clearInterval(txTimer); txTimer = 0; if (txScan) { txScan.stop(); txScan = null; } };
  const nGames = (n) => (ZG.creator ? ZG.creator.plural(n, T("гра"), T("гри"), T("ігор")) : n + "");
  function summaryLine(s, incoming) {
    const bits = [];
    if (incoming) bits.push(T("нових ігор: {0} (усього {1})", s.fresh, s.games)); else bits.push(nGames(s.games));
    if (incoming ? s.newer : s.prog) bits.push(T("прогрес: {0}", incoming ? s.newer : s.prog));
    if (s.prof) bits.push(T("профіль"));
    if (s.app) bits.push(T("додаток «{0}»", s.app.name));
    if (s.rep) bits.push(T("звіти учнів: {0}", s.rep));
    return bits.join(" · ");
  }
  function renderTransfer() {
    stopTx();
    ZG.setTheme(myTheme());
    if (ZG.creator) ZG.creator.proChip();
    const d = X.collect(), empty = !d.lib.length;
    /* готові приклади без прогресу на новому пристрої є й так — не займаємо ними QR і посилання (26.12) */
    { const smp = (ZG.creator && ZG.creator.sampleIds && ZG.creator.sampleIds()) || [], played = (id) => { const p = d.prog[id]; return !!(p && ((p.sessions || []).length || Object.keys(p.cards || {}).length)); };
      d.lib = d.lib.filter((x) => smp.indexOf(x.id) < 0 || played(x.id) || (d.run && d.run[x.id])); }
    const s = X.summary(Object.assign({}, d));
    const iosHelp = isIOS ? `<p class="ap-note">📱 ${E(T("iPhone: щоб перенести ігри з Safari в додаток на цьому ж телефоні — у Safari натисни «Копіювати код», потім відкрий додаток → «Перенести» → «Отримати» → «Вставити»."))}</p>` : "";
    $("#app").innerHTML = `<div class="zg-transfer" data-route="transfer">
      <div class="cr-top"><button class="btn ghost sm" id="tx-back">← ${E(T("Назад"))}</button></div>
      <h2>📲 ${E(T("Перенести ігри й прогрес"))}</h2>
      <div id="sy-box"></div>
      <h3 class="tx-h">${E(T("Разове перенесення"))}</h3>
      <p class="mute">${E(T("Без сервера й без інтернету: дані йдуть у QR-коді, посиланні чи коді, який ти передаєш сам(-а). Ім'я з цього пристрою не переноситься."))}</p>
      <div class="seg ap-tabs" role="tablist"><button data-tx="send" aria-pressed="${txTab === "send"}">📤 ${E(T("Віддати"))}</button><button data-tx="get" aria-pressed="${txTab === "get"}">📥 ${E(T("Отримати"))}</button></div>
      <div id="tx-body"></div></div>`;
    $("#tx-back").onclick = () => { stopTx(); history.length > 1 && location.hash === "#transfer" ? history.back() : goHome(); };
    $$("[data-tx]").forEach((b) => (b.onclick = () => { txTab = b.dataset.tx; renderTransfer(); }));
    renderSyncBox();
    const body = $("#tx-body");
    if (txTab === "send") {
      if (empty) { body.innerHTML = `<section class="panel"><p><b>${E(T("На цьому пристрої ще немає ігор."))}</b></p><p class="mute">${E(T("Створи гру або отримай ігри з іншого пристрою."))}</p></section>`; return; }
      const frames = qrFrames(d), code = X.code(d), link = X.link(d), long = link.length > 4000;
      body.innerHTML = `<section class="panel"><p class="ap-sum">${E(T("Буде передано: {0}", summaryLine(s)))}</p>${iosHelp}</section>
        <section class="panel ap-qrp"><h3>1. ${E(T("QR-код"))}</h3>
          <p class="mute small">${E(frames.length > 1 ? T("На іншому пристрої: «Зграя» → «Перенести» → «Отримати» → «Сканувати QR» і тримай камеру, поки зміняться всі коди.") : T("Наведи камеру іншого пристрою: у «Зграї» → «Перенести» → «Отримати» → «Сканувати QR», або звичайною камерою телефона."))}</p>
          <div class="ap-qr"><img id="tx-qr" alt="${E(T("QR-код перенесення"))}"></div>
          <p class="ap-qrn" id="tx-qrn"></p>
          ${frames.length > 25 ? `<p class="mute small">${E(long ? T("Даних багато — швидше через код.") : T("Даних багато — швидше через код або посилання."))}</p>` : ""}</section>
        <section class="panel"><h3>2. ${E(T("Код"))}</h3><p class="mute small">${E(T("Скопіюй і встав на іншому пристрої (зручно для iPhone: з Safari в додаток)."))}</p>
          <div class="row"><button class="btn" id="tx-code">📋 ${E(T("Копіювати код"))}</button></div></section>
        <section class="panel"><h3>3. ${E(T("Посилання"))}</h3>${long ? "" : `<p class="mute small">${E(T("Надішли собі в месенджер і відкрий на новому пристрої. Не пересилай іншим — у ньому твій прогрес."))}</p>`}
          ${long ? `<p class="mute small">${E(T("Даних забагато для посилання: месенджери й браузери його обрізають. Скористайся QR або кодом."))}</p>` : `<div class="row"><button class="btn ghost" id="tx-share">${E(T("Надіслати собі"))}</button><button class="btn ghost" id="tx-link">${E(T("Копіювати посилання"))}</button></div>`}</section>`;
      const imgs = frames.map((f) => ZG.qr(f, 4));
      let i = 0;
      const show = () => { $("#tx-qr").src = imgs[i]; $("#tx-qrn").textContent = frames.length > 1 ? T("Код {0} з {1}", i + 1, frames.length) : ""; i = (i + 1) % frames.length; };
      show();
      if (frames.length > 1) txTimer = setInterval(() => { if (!$("#tx-qr")) return stopTx(); show(); }, 1000);
      $("#tx-code").onclick = () => ZG.copy(code);
      if ($("#tx-link")) $("#tx-link").onclick = () => ZG.copy(link);
      if ($("#tx-share")) $("#tx-share").onclick = () => ZG.share(T("Мої ігри «Зграя» — відкрий на новому пристрої"), link);
    } else {
      body.innerHTML = `<section class="panel"><h3>📷 ${E(T("Сканувати QR"))}</h3>
          <div class="ap-cam" id="tx-cam"><button class="btn wide" id="tx-scan">${E(T("Увімкнути камеру"))}</button></div>
          <p class="ap-qrn" id="tx-prog" aria-live="polite"></p></section>
        <section class="panel"><h3>📋 ${E(T("Вставити код або посилання"))}</h3><p class="mute small">${E(T("Підходить і посилання на гру від друга чи вчителя — гра одразу ляже в «Мої ігри»."))}</p>
          <textarea id="tx-in" rows="3" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="ZGX1:… / https://zgraya.org/?imp=… / ${E(T("посилання на гру"))}"></textarea>
          <div class="row"><button class="btn" id="tx-go">${E(T("Перенести"))}</button>${navigator.clipboard && navigator.clipboard.readText ? `<button class="btn ghost" id="tx-paste">${E(T("Вставити з буфера"))}</button>` : ""}</div></section>`;
      const go = async (txt, how) => {
        const dd = X.parse(txt);
        if (dd) { stopTx(); confirmImport(dd, how); return; }
        if (await addGameLink(txt)) { stopTx(); $("#tx-in") && ($("#tx-in").value = ""); return; }
        ZG.toast(T("Не бачу коду перенесення чи посилання на гру. Скопіюй його повністю."), true); ZG.haptic("error");
      };
      $("#tx-go").onclick = () => go($("#tx-in").value, "code");
      if ($("#tx-paste")) $("#tx-paste").onclick = async () => { try { const t = await navigator.clipboard.readText(); $("#tx-in").value = t; go(t, "code"); } catch (e) { ZG.toast(T("Не вдалося прочитати буфер. Встав код у поле вручну."), true); } };
      $("#tx-scan").onclick = async () => {
        const parts = {}; let sid = "", total = 0;
        txScan = await scanner($("#tx-cam"), (txt) => {
          const m = txt.match(/^ZGX1\/(\d+)\/(\d+)\/([0-9a-z]+)\/([A-Za-z0-9+\-$_]+)$/);
          if (m) {
            if (sid !== m[3]) { sid = m[3]; total = +m[2]; for (const k in parts) delete parts[k]; }
            if (!parts[m[1]]) { parts[m[1]] = m[4]; ZG.haptic("success"); }
            const got = Object.keys(parts).length;
            $("#tx-prog").textContent = T("Зчитано {0} з {1}", got, total);
            if (got === total) { let enc = ""; for (let k = 1; k <= total; k++) enc += parts[k]; const dd = ZG.dec(enc); if (dd && dd.k === "zgx") { stopTx(); confirmImport(dd, "qr"); } }
            return;
          }
          if (X.parse(txt)) { stopTx(); confirmImport(X.parse(txt), "qr"); return; }
          if (/[?&](g|s)=/.test(txt)) { stopTx(); addGameLink(txt).then(() => renderTransfer()); }
        });
        if (!txScan) $("#tx-cam").innerHTML = `<p class="mute">${E(T("Камера недоступна — скористайся кодом нижче."))}</p>`;
      };
    }
  }
  /* ---------- панель «Зв'язати пристрої» ---------- */
  let syView = "";
  function renderSyncBox() {
    const box = $("#sy-box"); if (!box) return;
    const st = sGet(), pro = ZG.pro.isPro(), pend = sessionStorage.getItem("zg:pairkey") || "";
    const ago = (t) => { if (!t) return "—"; const d = new Date(t), hm = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); return new Date().toDateString() === d.toDateString() ? hm : d.toLocaleDateString() + " " + hm; };
    let html;
    if (pend && !st) {
      html = `<h3>🔗 ${E(T("Зв'язати цей пристрій?"))}</h3>
        <p class="mute small">${E(T("Ігри й прогрес цього пристрою зведуться з іншими пристроями родини й далі синхронізуватимуться самі."))}</p>
        <div class="row"><button class="btn" id="sy-join">${E(T("Так, зв'язати"))}</button><button class="btn ghost" id="sy-cancel">${E(T("Скасувати"))}</button></div>`;
    } else if (!st) {
      html = `<h3>🔗 ${E(T("Зв'язати пристрої"))} <span class="pill">Pro</span></h3>
        <p class="mute small">${E(T("Прогрес сам синхронізується між телефоном, планшетом і комп'ютером. Без реєстрації: пристрої об'єднує «ключ родини», дані шифруються на пристрої."))}</p>
        ${syView === "enter" ? `<textarea id="sy-in" rows="2" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="ABCD-EFGH-… / https://zgraya.org/#sync=…"></textarea>
          <div class="row"><button class="btn" id="sy-use">${E(T("Зв'язати"))}</button><button class="btn ghost" id="sy-scan">📷 ${E(T("Сканувати QR"))}</button></div><div class="ap-cam" id="sy-cam"></div>`
          : `<div class="row"><button class="btn" id="sy-new">${E(T("Створити ключ родини"))}</button><button class="btn ghost" id="sy-have">${E(T("У мене є ключ"))}</button></div>`}
        ${pro ? "" : `<p class="mute small">${E(T("Це функція Pro: без Pro ігри й прогрес прийдуть один раз, при зв'язуванні."))}</p>`}`;
    } else {
      const link = ROOT + "#sync=" + st.k;
      html = `<h3>🔗 ${E(T("Пристрої зв'язані"))} <span class="pill">Pro</span></h3>
        <p class="mute small" id="sy-stat">${E(T("Остання синхронізація: {0}", ago(st.last)))}</p>
        ${pro ? "" : `<p class="mute small">${E(T("Pro на цьому пристрої закінчився — синхронізація на паузі."))}</p>`}
        <div class="row"><button class="btn" id="sy-now">🔄 ${E(T("Синхронізувати зараз"))}</button><button class="btn ghost" id="sy-show">${E(syView === "key" ? T("Сховати ключ") : T("Додати пристрій"))}</button></div>
        ${syView === "key" ? `<div class="ap-qr"><img id="sy-qr" alt="${E(T("QR-код ключа родини"))}"></div>
          <p class="sy-key"><b>${E(fmtKey(st.k))}</b></p>
          <p class="mute small">${E(T("На новому пристрої: «Перенести» → «У мене є ключ» → сканувати QR або ввести ключ. Ключ — як пароль: хто його має, бачить прогрес. Збережи його собі; без ключа відновити синхронізацію не вийде."))}</p>
          <div class="row"><button class="btn ghost" id="sy-copy">📋 ${E(T("Копіювати ключ"))}</button><button class="btn ghost" id="sy-send">${E(T("Надіслати собі"))}</button></div>` : ""}
        <p class="mute small"><button type="button" class="linkbtn" id="sy-off">${E(T("Від'єднати цей пристрій"))}</button></p>`;
    }
    box.innerHTML = `<section class="panel sy-panel">${html}</section>`;
    const stopCam = () => { if (txScan) { try { txScan.stop(); } catch (e) {} txScan = null; } };
    let joining = false;
    const join = async (k) => {
      if (joining) return;
      if (!k) { ZG.toast(T("Ключ не схожий на ключ родини. Перевір літери й цифри."), true); ZG.haptic("error"); return; }
      joining = true; stopCam(); sessionStorage.removeItem("zg:pairkey");
      sSet({ k, ver: -1, h: "", last: 0 }); syView = "";
      box.querySelector("section").innerHTML = `<p class="mute">${E(T("Зв'язую…"))}</p>`;
      const r = await syncNow({ force: true, pull: true });
      if (r.error) { sSet(null); ZG.toast(r.error === "net" ? T("Немає зв'язку з сервером. Спробуй ще раз.") : T("Не вдалося зв'язати пристрій."), true); return renderSyncBox(); }
      track("sync_pair", { kind: "join" }); ZG.haptic("success"); play("level_up");
      ZG.toast(T("Пристрій зв'язано — прогрес зведено")); renderTransfer();
    };
    const g = (id) => box.querySelector("#" + id);
    if (g("sy-join")) { g("sy-join").onclick = () => join(readKey(pend)); g("sy-cancel").onclick = () => { sessionStorage.removeItem("zg:pairkey"); renderSyncBox(); }; }
    if (g("sy-have")) g("sy-have").onclick = () => { syView = "enter"; renderSyncBox(); };
    if (g("sy-new")) g("sy-new").onclick = async () => {
      if (!pro) { location.hash = "#pro"; return; }
      sSet({ k: newKey(), ver: -1, h: "", last: 0 }); syView = "key";
      const r = await syncNow({ force: true });
      if (r.error) { sSet(null); syView = ""; ZG.toast(r.error === "net" ? T("Немає зв'язку з сервером. Спробуй ще раз.") : T("Не вдалося створити ключ."), true); return renderSyncBox(); }
      track("sync_pair", { kind: "new" }); renderSyncBox();
    };
    if (g("sy-use")) g("sy-use").onclick = () => join(readKey(g("sy-in").value));
    if (g("sy-scan")) g("sy-scan").onclick = async () => { txScan = await scanner(g("sy-cam"), (txt) => { const k = readKey(txt); if (k) join(k); }); if (!txScan) g("sy-cam").innerHTML = `<p class="mute">${E(T("Камера недоступна — введи ключ вручну."))}</p>`; };
    if (g("sy-now")) g("sy-now").onclick = async () => { g("sy-stat").textContent = T("Синхронізую…"); const r = await syncNow({ pull: true }); if (r.error === "pro") ZG.toast(T("Синхронізація — функція Pro"), true); else if (r.error) ZG.toast(T("Не вдалося синхронізувати. Перевір інтернет."), true); else ZG.toast(r.changed ? T("Синхронізовано — є нове з інших пристроїв") : T("Усе вже синхронізовано")); renderSyncBox(); };
    if (g("sy-show")) g("sy-show").onclick = () => { syView = syView === "key" ? "" : "key"; renderSyncBox(); };
    if (g("sy-qr")) { const link = ROOT + "#sync=" + st.k; g("sy-qr").src = ZG.qr(link, 4); g("sy-copy").onclick = () => ZG.copy(fmtKey(st.k)); g("sy-send").onclick = () => ZG.share(T("Ключ родини «Зграя» — відкрий на своєму пристрої, щоб зв'язати його. Нікому не пересилай."), link); }
    if (g("sy-off")) g("sy-off").onclick = () => { sSet(null); syView = ""; ZG.toast(T("Пристрій від'єднано. Ігри й прогрес лишаються на ньому.")); renderSyncBox(); };
  }
  function confirmImport(d, how) {
    stopTx();
    const s = X.summary(d);
    $("#app").innerHTML = `<div class="zg-transfer" data-route="transfer"><section class="panel ap-imp">
      <h2>📥 ${E(T("Перенести на цей пристрій?"))}</h2>
      <p class="ap-sum">${E(summaryLine(s, true))}</p>
      <p class="mute small">${E(T("Наявні ігри не зникнуть. Якщо гра є в обох місцях, лишається більший прогрес — по кожній картці."))}</p>
      <div class="row"><button class="btn" id="im-yes">${E(T("Так, перенести"))}</button><button class="btn ghost" id="im-no">${E(T("Скасувати"))}</button></div></section></div>`;
    const clean = () => { if (/[?&]imp=/.test(location.search)) { try { history.replaceState(null, "", ROOT + location.hash); } catch (e) {} ZG.params = new URLSearchParams(""); } };
    $("#im-no").onclick = () => { clean(); goHome(); };
    $("#im-yes").onclick = () => {
      const r = X.merge(d);
      clean();
      track("app_transfer", { kind: how });
      ZG.haptic("success"); play("level_up");
      ZG.toast(T("Перенесено: ігор {0}, прогрес {1}", r.games, r.prog) + (r.rep ? " · " + T("звітів {0}", r.rep) : ""));
      applyChrome();
      /* «обмінятися»: тепер цей пристрій має все — можна віддати зведене назад */
      $("#app").innerHTML = `<div class="zg-transfer" data-route="transfer"><section class="panel ap-imp">
        <h2>✅ ${E(T("Перенесено"))}</h2>
        <p class="mute">${E(T("Щоб і той пристрій мав усе разом — покажи йому код із цього пристрою."))}</p>
        <div class="row"><button class="btn" id="im-back">📤 ${E(T("Показати код для іншого пристрою"))}</button><button class="btn ghost" id="im-home">${E(T("На головну"))}</button></div></section></div>`;
      $("#im-back").onclick = () => { txTab = "send"; renderTransfer(); };
      $("#im-home").onclick = goHome;
    };
  }
  /** Посилання «ключ родини» (#sync=…): ключ не йде на сервер (хеш адреси), прибираємо його з адреси й показуємо запрошення. */
  function openPair() {
    sessionStorage.setItem("zg:pairkey", location.hash.slice(6));
    try { history.replaceState(null, "", ROOT + location.search + "#transfer"); } catch (e) {}
    return renderTransfer();
  }
  window.addEventListener("hashchange", () => { if (/^#sync=/.test(location.hash) && !(ZG.consent && ZG.consent.ok && !ZG.consent.ok())) { if (ZG.needSignIn && ZG.needSignIn() && ZG.routes.signin) return ZG.go("signin", { to: "home" }); openPair(); } });
  function goHome() { if (location.hash) { try { history.replaceState(null, "", ROOT + location.search); } catch (e) {} } ZG.go("home"); }

  /* ================= «Розробник додатку» ================= */
  let B = null, buildTracked = false;
  const STEPS = { kid: ["name", "icon", "style", "games", "launch"], teacher: ["name", "icon", "games", "launch"] };
  const stepLabel = (k) => ({ name: T("Назва"), icon: T("Іконка"), style: T("Стиль"), games: T("Ігри"), launch: T("Запуск") }[k]);
  const saveDraft = () => { if (B && B.who) ZG.store.set(DRAFT, B); };
  const KID_NAMES = ["Мій Тренажер", "Вовчик", "Супермозок", "Знайко", "Ракета", "Розумник", "Чемпіон", "Зіркограй"];
  const SUBJ = ["Математика", "Історія", "Укр. мова", "Англійська", "Біологія", "Хімія", "Фізика", "Географія"];
  function libGames() {
    return ZG.library.list().map((x) => { const g = ZG.dec(x.raw); return g && Array.isArray(g.p) ? { id: x.id, raw: x.raw, pg: x.pg, pk: x.pk, t: g.t || x.t || "", n: g.p.length + (Array.isArray(g.e) ? g.e.length : 0), g } : null; }).filter(Boolean);
  }
  function phoneHTML(cfg, big) {
    const fake = ["#6f7fb0", "#5aa36f", "#c0863b", "#8f5fc4", "#3d8fbf", "#bd5a6a", "#7a8a99"];
    const tiles = fake.map((c, i) => `<span class="ap-fake" style="background:${c}"></span>${i === 3 ? `<span class="ap-mine"><img src="${iconURL(cfg, 160)}" alt=""><b>${E(cfg.name || "…")}</b></span>` : ""}`).join("");
    return `<div class="ap-phone${big ? " big" : ""}" aria-label="${E(T("Так іконка виглядатиме на екрані"))}"><div class="ap-scr">${tiles}</div></div>`;
  }
  function voice(text) { if (ZG.canSpeak && ZG.canSpeak()) ZG.speak(text); }

  function renderBuilder() {
    if (!B) B = ZG.store.get(DRAFT, null);
    if (B && (!B.cfg || !STEPS[B.cfg.type])) B = null;
    if (!B) B = { who: "", step: 0, cfg: null };
    ZG.setTheme(B.cfg && B.cfg.theme && ZG.themeAllowed(B.cfg.theme) ? B.cfg.theme : myTheme());
    if (ZG.creator) ZG.creator.proChip();
    const top = `<div class="cr-top"><button class="btn ghost sm" id="ap-home">← ${E(T("Головна"))}</button>${B.who ? `<button class="btn ghost sm" id="ap-restart">${E(T("Почати спочатку"))}</button>` : ""}</div>
      <h2>🛠️ ${E(T("Розробник додатку"))}</h2>`;
    if (!B.who) {
      const role = ZG.profile.get().role;
      $("#app").innerHTML = `<div class="zg-app" data-route="app">${top}
        <p class="ap-lead">${E(T("Зроби власний додаток «Зграї»: назва, іконка, твої ігри — і грай навіть без інтернету."))}</p>
        <section class="panel"><h3>${E(T("Для кого додаток?"))}</h3><div class="ap-who">
          <button class="ap-whob" data-who="kid"${role === "student" ? ' aria-pressed="true"' : ""}><span>🧒</span><b>${E(T("Для мене"))}</b><small>${E(T("учень"))}</small></button>
          <button class="ap-whob" data-who="parent"${role === "parent" ? ' aria-pressed="true"' : ""}><span>👪</span><b>${E(T("Для моєї дитини"))}</b><small>${E(T("батьки"))}</small></button>
          <button class="ap-whob" data-who="teacher"${role === "teacher" || role === "tutor" ? ' aria-pressed="true"' : ""}><span>🏫</span><b>${E(T("Для моїх учнів"))}</b><small>${E(T("репетитор"))}</small></button>
        </div></section>
        ${getCfg() ? `<p class="mute small">${E(T("Зараз на цьому пристрої: «{0}». Новий додаток замінить його.", getCfg().name))}</p>` : ""}</div>`;
      bindTop();
      $$("[data-who]").forEach((b) => (b.onclick = () => {
        const who = b.dataset.who, type = who === "teacher" ? "teacher" : "kid", cur = getCfg();
        B = { who, step: 0, cfg: cur && cur.type === type ? Object.assign({}, cur) : blank(type) };
        if (!buildTracked) { buildTracked = true; track("app_build_start", { kind: type }); }
        play("ui_click"); saveDraft(); renderBuilder();
      }));
      if (little()) voice(T("Для кого додаток?"));
      return;
    }
    const steps = STEPS[B.cfg.type], k = steps[B.step], cfg = B.cfg, teacher = cfg.type === "teacher";
    const dots = `<ol class="ap-dots">${steps.map((s, i) => `<li class="${i < B.step ? "done" : i === B.step ? "cur" : ""}"><i>${i < B.step ? "✓" : i + 1}</i><span>${E(stepLabel(s))}</span></li>`).join("")}</ol>`;
    let body = "", say = "";
    if (k === "name") {
      say = teacher ? T("Назва групи і предмет") : B.who === "parent" ? T("Як назвемо додаток для дитини?") : T("Як назвемо твій додаток?");
      const chips = teacher ? SUBJ.map((s) => `<button class="ap-chip" data-subj="${E(T(s))}">${E(T(s))}</button>`).join("") : KID_NAMES.map((s) => `<button class="ap-chip" data-name="${E(T(s))}">${E(T(s))}</button>`).join("");
      body = `<h3>${E(say)}</h3>
        ${little() && !teacher ? `<p class="ap-cur">${cfg.name ? E(cfg.name) : "…"}</p>` : `<input id="ap-name" maxlength="${teacher ? 20 : 12}" autocomplete="off" value="${E(cfg.name)}" placeholder="${E(teacher ? T("НМТ · Історія") : T("Назва"))}">`}
        <div class="ap-chips">${chips}</div>
        <p class="mute small">${E(teacher ? T("До 20 символів. Без прізвищ учнів.") : T("До 12 символів. Без справжніх імен — так безпечно показувати друзям."))}</p>`;
    } else if (k === "icon") {
      say = T("Обери героя і колір");
      const heroes = teacher ? SCHOOL.concat(HEROES) : HEROES;
      body = `<h3>${E(say)}</h3><div class="ap-iconrow">${phoneHTML(cfg)}<div class="ap-pick">
        <div class="ap-heroes">${heroes.map((h) => `<button class="ap-hero" data-emo="${h}" aria-pressed="${cfg.emo === h}">${h}</button>`).join("")}</div>
        <div class="ap-bgs">${BGS.map((b, i) => `<button class="ap-bg" data-bg="${i}" aria-pressed="${cfg.bg === i}" style="background:linear-gradient(135deg,${b[0]},${b[1]})" aria-label="${E(T("Колір {0}", i + 1))}"></button>`).join("")}</div></div></div>`;
    } else if (k === "style") {
      say = T("Обери стиль оформлення");
      body = `<h3>${E(say)}</h3><div id="ap-themes"></div>`;
    } else if (k === "games") {
      say = teacher ? T("Які ігри дати учням?") : T("Які ігри покласти в додаток?");
      const list = libGames();
      if (!cfg.games.length && list.length && !teacher) cfg.games = list.slice(0, 3).map((x) => x.id);
      body = `<h3>${E(say)}</h3>
        ${list.length ? `<div class="ap-glist">${list.map((x) => `<div class="ap-gi"><label class="ap-g"><input type="checkbox" data-gid="${E(x.id)}"${cfg.games.indexOf(x.id) >= 0 ? " checked" : ""}><span><b>${E(x.t)}</b><small class="mute">${E(ZG.creator ? ZG.creator.plural(x.n, T("картка"), T("картки"), T("карток")) : x.n)}</small></span></label>
          ${teacher ? `<span class="ap-gact"><button class="btn ghost sm" data-qr="${E(x.id)}" title="${E(T("QR на дошку"))}">QR</button><button class="btn ghost sm" data-lnk="${E(x.id)}">${E(T("Посилання"))}</button><button class="btn ghost sm" data-par="${E(x.id)}">${E(T("Текст батькам"))}</button></span>` : ""}</div>`).join("")}</div>`
          : `<p class="mute">${E(T("Поки немає ігор. Створи першу — це хвилина."))}</p>`}
        <button class="btn ghost" id="ap-newgame">➕ ${E(T("Створити нову гру"))}</button>`;
    } else if (k === "launch") {
      body = `<div class="ap-launch" id="ap-launch">${phoneHTML(cfg, true)}<div class="ap-bar"><i id="ap-barf"></i></div><p class="ap-stage" id="ap-stage">${E(T("Збираємо…"))}</p></div>`;
    }
    const nav2 = k === "launch" ? "" : `<div class="ap-nav">${B.step > 0 ? `<button class="btn ghost" id="ap-prev">← ${E(T("Назад"))}</button>` : `<span></span>`}
      <button class="btn" id="ap-next">${B.step === steps.length - 2 ? "🚀 " + E(T("Запустити!")) : E(T("Далі")) + " →"}</button></div>`;
    $("#app").innerHTML = `<div class="zg-app" data-route="app">${top}${dots}
      <section class="panel ap-step">${say && (little() || age() === "p") ? `<button class="ap-say" id="ap-say" aria-label="${E(T("Прослухати"))}">🔊</button>` : ""}${body}</section>${nav2}</div>`;
    bindTop();
    if ($("#ap-say")) $("#ap-say").onclick = () => voice(say);
    if (say && little()) voice(say);

    if (k === "name") {
      const inp = $("#ap-name");
      if (inp) inp.oninput = () => { cfg.name = cleanName(inp.value, teacher ? 20 : 12); saveDraft(); };
      $$("[data-name]").forEach((b) => (b.onclick = () => { cfg.name = b.dataset.name.slice(0, 12); play("ui_click"); saveDraft(); if (little()) voice(cfg.name); renderBuilder(); }));
      $$("[data-subj]").forEach((b) => (b.onclick = () => {
        const base = (cfg.name.split("·")[0] || "").trim() || T("Зграя");
        cfg.name = cleanName(base + " · " + b.dataset.subj, 20); saveDraft(); renderBuilder();
      }));
    }
    if (k === "icon") {
      $$("[data-emo]").forEach((b) => (b.onclick = () => { cfg.emo = b.dataset.emo; play("ui_click"); saveDraft(); renderBuilder(); }));
      $$("[data-bg]").forEach((b) => (b.onclick = () => { cfg.bg = +b.dataset.bg; play("ui_click"); saveDraft(); renderBuilder(); }));
    }
    if (k === "style") ZG.themePicker($("#ap-themes"), (t) => { cfg.theme = t; saveDraft(); play("ui_click"); });
    if (k === "games") {
      $$("[data-gid]").forEach((c) => (c.onchange = () => { const id = c.dataset.gid; cfg.games = cfg.games.filter((x) => x !== id); if (c.checked) cfg.games.push(id); saveDraft(); }));
      $("#ap-newgame").onclick = () => { saveDraft(); ZG.store.set("zg2:creator", Object.assign(ZG.store.get("zg2:creator", {}), { role: teacher ? "tutor" : ZG.profile.get().role || "student" })); ss.set("zg:backto", "app"); nav("create"); };
      bindGameActions($("#app"), cfg);
    }
    if ($("#ap-prev")) $("#ap-prev").onclick = () => { B.step--; saveDraft(); renderBuilder(); };
    if ($("#ap-next")) $("#ap-next").onclick = () => {
      if (k === "name") {
        if (!cfg.name.trim()) { ZG.toast(teacher ? T("Напиши назву групи") : T("Дай додатку назву"), true); ZG.haptic("error"); return; }
        if (isBad(cfg.name)) { ZG.toast(T("Обери іншу назву 🙂"), true); ZG.haptic("error"); return; }
      }
      if (k === "games") {
        const have = new Set(libGames().map((x) => x.id));
        cfg.games = cfg.games.filter((id) => have.has(id));
        if (!cfg.games.length) { ZG.toast(T("Обери хоча б одну гру"), true); ZG.haptic("error"); return; }
      }
      if (k === "style" && !cfg.theme) cfg.theme = ZG.profile.get().theme || "";
      B.step++; play("ui_click"); saveDraft(); renderBuilder();
    };
    if (k === "launch") runLaunch();
  }
  function bindTop() {
    $("#ap-home").onclick = () => nav("home");
    if ($("#ap-restart")) $("#ap-restart").onclick = () => { B = null; ZG.store.del(DRAFT); renderBuilder(); };
  }

  function runLaunch() {
    const cfg = B.cfg, teacher = cfg.type === "teacher", slow = !teacher && !ZG.isTeen(age());
    const stages = [T("Збираємо…"), T("Кладемо ігри…"), T("Перевіряємо…"), T("Готово!")];
    const dur = slow ? 3600 : 2000, t0 = performance.now();
    let si = -1;
    const step = (now) => {
      if (!$("#ap-launch")) return;
      const p = Math.min(1, (now - t0) / dur), idx = Math.min(stages.length - 1, Math.floor(p * stages.length));
      $("#ap-barf").style.width = Math.round(p * 100) + "%";
      if (idx !== si) { si = idx; $("#ap-stage").textContent = stages[idx]; play(idx === stages.length - 1 ? "level_up" : "ui_click"); if (little()) voice(stages[idx]); }
      if (p < 1) requestAnimationFrame(step); else finish();
    };
    requestAnimationFrame(step);
    function finish() {
      if (!cfg.theme) cfg.theme = ZG.profile.get().theme || "";
      cfg.forKid = B && B.who === "parent" ? 1 : 0;
      if (cfg.theme && ZG.themeAllowed(cfg.theme)) ZG.profile.set({ theme: cfg.theme });
      saveCfg(cfg);
      ZG.store.del(DRAFT);
      track("app_build_done", { kind: cfg.type });
      ZG.haptic("success");
      ZG.banner(teacher ? T("Мої учні в грі") : cfg.forKid ? T("Додаток для дитини готовий") : ZG.gt("Я розробник!", "Я розробниця!", "Я розробник(-ця)!"), cfg.name);
      B = null;
      setTimeout(() => renderDone(cfg), 400);
    }
  }
  function renderDone(cfg) {
    const teacher = cfg.type === "teacher", bg = BGS[cfg.bg] || BGS[0];
    const iosCopy = isIOS && !standalone() && !ZG.tg;
    $("#app").innerHTML = `<div class="zg-app" data-route="app">
      <section class="panel ap-done" style="--a:${bg[0]};--b:${bg[1]}">
        <img class="ap-bigicon" src="${iconURL(cfg, 256)}" alt="">
        <h2>${E(cfg.name)}</h2>
        <p class="ap-badge">${E(teacher ? "🏫 " + T("Мої учні в грі") : cfg.forKid ? "👪 " + T("Додаток для дитини") : "🏅 " + ZG.gt("Я розробник!", "Я розробниця!", "Я розробник(-ця)!"))}</p>
        <p class="mute">${E(teacher ? T("Ігри для учнів, кабінет репетитора і режим заняття — без інтернету.") : cfg.forKid ? T("Готово! Тепер перенесіть його на телефон дитини: «Перенести на інший пристрій» → дитина сканує QR-код і встановлює додаток у себе.") : T("Твій додаток зібрано! Тепер постав його на екран."))}</p></section>
      <section class="panel"><h3>📲 ${E(T("Встановити"))}</h3>${installHTML()}</section>
      <section class="panel"><h3>🔁 ${E(T("Перенести ігри"))}</h3>
        ${iosCopy ? `<p>${E(T("На iPhone додаток не бачить ігор із Safari. Натисни кнопку, встанови додаток, відкрий його і встав код («Перенести» → «Отримати» → «Вставити»)."))}</p><div class="row"><button class="btn" id="dn-copy">📋 ${E(T("Копіювати мої ігри для додатка"))}</button></div>` : `<p class="mute">${E(T("Новий телефон, планшет чи комп'ютер? Перенеси ігри й прогрес через QR, код або посилання."))}</p>`}
        <div class="row"><button class="btn ghost" id="dn-tx">${E(T("Перенести на інший пристрій"))}</button></div></section>
      <div class="row ap-endrow">
        ${teacher ? "" : `<button class="btn alt" id="dn-par">👪 ${E(T("Показати батькам"))}</button>`}
        <button class="btn" id="dn-open">${E(teacher ? T("Відкрити кабінет репетитора") : T("Відкрити мій додаток"))}</button></div></div>`;
    bindInstall($("#app"));
    if ($("#dn-copy")) $("#dn-copy").onclick = () => ZG.copy(X.code(X.collect()));
    $("#dn-tx").onclick = () => nav("transfer");
    if ($("#dn-par")) $("#dn-par").onclick = () => shareParents(cfg);
    $("#dn-open").onclick = () => { ss.set("zg:full", null); if (teacher) nav("teacher"); else ZG.go("apphome"); };
  }

  /* ---------- картка «Подивіться, я розробив(-ла) свій додаток!» (без імені дитини) ---------- */
  async function shareParents(cfg) {
    const text = ZG.gt("Подивіться, я розробив свій додаток!", "Подивіться, я розробила свій додаток!", "Подивіться, я розробив(-ла) свій додаток!");
    let file = null;
    try {
      const W = 1080, H = 1350, c = document.createElement("canvas"); c.width = W; c.height = H;
      const x = c.getContext("2d"), bg = BGS[cfg.bg] || BGS[0];
      const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#0a0e1a"); g.addColorStop(1, "#1b2550"); x.fillStyle = g; x.fillRect(0, 0, W, H);
      const glow = x.createRadialGradient(W / 2, 520, 40, W / 2, 520, 520); glow.addColorStop(0, bg[1] + "88"); glow.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = glow; x.fillRect(0, 0, W, H);
      x.drawImage(iconCanvas(cfg, 440, "any"), (W - 440) / 2, 300);
      x.textAlign = "center"; x.fillStyle = "#fff";
      const fnt = (px) => px + "px " + (getComputedStyle(document.body).getPropertyValue("--display").trim() || "sans-serif");
      x.font = fnt(84); x.fillText(cfg.name, W / 2, 870);
      x.font = fnt(50); x.fillStyle = bg[1];
      const words = text.split(" "); let line = "", y = 990;
      words.forEach((w) => { const t = line ? line + " " + w : w; if (x.measureText(t).width > W - 160) { x.fillText(line, W / 2, y); y += 66; line = w; } else line = t; });
      x.fillText(line, W / 2, y);
      x.font = "500 36px " + (getComputedStyle(document.body).getPropertyValue("--body").trim() || "sans-serif"); x.fillStyle = "#9fb0d6"; x.fillText("zgraya.org", W / 2, H - 70);
      const b = await toBlob(c);
      if (b) file = new File([b], "zgraya-app.png", { type: "image/png" });
    } catch (e) {}
    ZG.share(text, ROOT, file ? [file] : undefined);
  }

  /* ---------- дії з грою для вчителя: QR на дошку, посилання, текст батькам ---------- */
  const gameById = (id) => libGames().find((x) => x.id === id);
  function bindGameActions(root, cfg) {
    $$("[data-qr]", root).forEach((b) => (b.onclick = () => lesson(cfg, b.dataset.qr)));
    $$("[data-lnk]", root).forEach((b) => (b.onclick = async () => { const x = gameById(b.dataset.lnk); if (!x) return; const l = ZG.libLink(x); ZG.copy((online() ? await ZG.short(l) : l) + (x.pg && x.pk ? "\n" + T("Код для входу: {0}", x.pk) : "")); }));
    $$("[data-par]", root).forEach((b) => (b.onclick = async () => {
      const x = gameById(b.dataset.par); if (!x) return;
      const l = ZG.libLink(x), link = online() ? await ZG.short(l) : l;
      const msg = ZG.creator && ZG.creator.parentsMsg ? ZG.creator.parentsMsg(Object.assign({}, x.g, { t: x.t }), x.pg ? x.pk : "") : x.t;
      ZG.copy(msg + "\n" + link);
    }));
  }

  /* ---------- режим уроку: великий QR на дошку/проєктор ---------- */
  function lesson(cfg, startId) {
    const ids = (cfg && cfg.games.length ? cfg.games : libGames().map((x) => x.id)).filter((id) => gameById(id));
    if (!ids.length) { ZG.toast(T("Немає ігор для заняття"), true); return; }
    let i = Math.max(0, ids.indexOf(startId));
    const ov = document.createElement("div");
    ov.className = "ap-lesson"; ov.setAttribute("role", "dialog");
    document.body.appendChild(ov);
    const close = () => { ov.remove(); document.removeEventListener("keydown", key); try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {} };
    const key = (e) => { if (e.key === "Escape") close(); if (e.key === "ArrowRight") { i = (i + 1) % ids.length; draw(); } if (e.key === "ArrowLeft") { i = (i - 1 + ids.length) % ids.length; draw(); } };
    document.addEventListener("keydown", key);
    const draw = () => {
      const x = gameById(ids[i]), long = ZG.libLink(x);
      const put = (url) => { const q = url.length <= 2900 ? ZG.qr(url, 8) : ""; const im = $(".ap-lqr", ov); if (!im) return; im.innerHTML = q ? `<img src="${q}" alt="QR">` : `<p>${E(T("Гра завелика для QR без інтернету. Скопіюйте посилання або розбийте матеріал."))}</p>`; };
      ov.innerHTML = `<div class="ap-lhead"><span>${E(cfg ? cfg.emo + " " + cfg.name : "")}</span><button class="btn ghost sm" id="ls-x">✕ ${E(T("Закрити"))}</button></div>
        <h1>${E(x.t)}</h1><div class="ap-lqr"></div><p class="ap-lsub">${E(T("Скануй камерою телефона — і грай"))}</p>
        ${ids.length > 1 ? `<div class="ap-lnav"><button class="btn ghost" id="ls-p">◀</button><span>${i + 1} / ${ids.length}</span><button class="btn ghost" id="ls-n">▶</button></div>` : ""}`;
      put(long);
      if (online() && ZG.shortable(long)) ZG.short(long).then((s) => { if (s !== long && ov.isConnected) put(s); });
      $("#ls-x", ov).onclick = close;
      if ($("#ls-p", ov)) { $("#ls-p", ov).onclick = () => { i = (i - 1 + ids.length) % ids.length; draw(); }; $("#ls-n", ov).onclick = () => { i = (i + 1) % ids.length; draw(); }; }
    };
    draw();
    try { if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); } catch (e) {}
  }

  /* ================= стартовий екран додатка (дитина) ================= */
  function renderAppHome() {
    const cfg = getCfg();
    if (location.hash) { try { history.replaceState(null, "", ROOT + location.search); } catch (e) {} }
    ZG.setTheme(cfg && cfg.theme && ZG.themeAllowed(cfg.theme) ? cfg.theme : myTheme());
    if (ZG.creator) ZG.creator.proChip();
    applyChrome();
    const nNew = shelfNew(cfg);
    if (nNew) setTimeout(() => ZG.toast(T("Нові ігри на полиці: {0}", nNew)), 400);
    const all = libGames(), shelf = cfg ? cfg.games.map((id) => all.find((x) => x.id === id)).filter(Boolean) : [];
    const emptyIOS = !all.length;
    const tile = (x) => {
      const has = ZG.store.get(ZG.progress.key(x.id), null);
      let pct = 0, sub = ZG.creator ? ZG.creator.plural(x.n, T("картка"), T("картки"), T("карток")) : "";
      if (has) { const s = ZG.progress.summary(x.g, ZG.progress.load(x.id)); pct = Math.round(s.masteryPct * 100); sub = T("Майстер {0}/{1}", s.master, s.total); }
      return `<a class="ap-tile" href="${E(ZG.libLink(x))}"><b>${ZG.fmt(x.t)}</b><small>${E(sub)}</small><span class="bar"><i style="width:${pct}%"></i></span></a>`;
    };
    $("#app").innerHTML = `<div class="zg-apphome" data-route="apphome">
      ${cfg ? `<section class="ap-head"><img src="${iconURL(cfg, 160)}" alt=""><div><h1>${E(cfg.name)}</h1><small class="mute">${online() ? "" : "✈️ " + E(T("Без інтернету — усе працює"))}</small></div></section>`
        : `<section class="panel ap-welcome"><h2>${E(T("Вітаємо в «Зграї»!"))}</h2><p>${E(T("Збери свій додаток або перенеси ігри з іншого пристрою чи з браузера."))}</p>
          <div class="row"><button class="btn" id="ah-build">🛠️ ${E(T("Зібрати свій додаток"))}</button><button class="btn ghost" id="ah-get">📥 ${E(T("Отримати ігри"))}</button></div></section>`}
      ${emptyIOS && cfg ? `<section class="panel ap-note"><p><b>${E(T("Тут ще немає ігор."))}</b> ${E(isIOS ? T("На iPhone: у Safari відкрий zgraya.org і натисни «В додаток», а тут — «Забрати ігри з Safari».") : T("Перенеси їх з іншого пристрою або створи нову гру."))}</p><button class="btn" id="ah-get2">📥 ${E(T("Отримати ігри"))}</button></section>` : ""}
      ${shelf.length ? `<section class="ap-shelf">${shelf.map(tile).join("")}</section>` : cfg && all.length ? `<p class="mute">${E(T("Полиця порожня — додай ігри в «Перебудувати»."))}</p>` : ""}
      <section class="ap-acts">
        <button class="ap-act" id="ah-new"><span>➕</span>${E(T("Нова гра"))}</button>
        <button class="ap-act" id="ah-link"><span>${isIOS ? "📥" : "🔗"}</span>${E(isIOS ? T("Забрати ігри з Safari") : T("Гра за посиланням"))}</button>
        <button class="ap-act" id="ah-all"><span>📚</span>${E(T("Усі ігри й профіль"))}</button>
        <button class="ap-act" id="ah-tx"><span>📲</span>${E(T("Перенести"))}</button>
        ${cfg ? `<button class="ap-act" id="ah-re"><span>🛠️</span>${E(T("Перебудувати"))}</button><button class="ap-act" id="ah-par"><span>👪</span>${E(T("Показати батькам"))}</button>` : ""}
      </section>
      ${standalone() ? "" : `<section class="panel"><h3>📲 ${E(T("Встановити"))}</h3>${installHTML()}</section>`}</div>`;
    bindInstall($("#app"));
    const get = () => { txTab = "get"; nav("transfer"); };
    if ($("#ah-build")) $("#ah-build").onclick = () => nav("app");
    if ($("#ah-get")) $("#ah-get").onclick = get;
    if ($("#ah-get2")) $("#ah-get2").onclick = isIOS ? () => $("#ah-link").click() : get;
    $("#ah-new").onclick = () => nav("create");
    /* одним дотиком: посилання з буфера (iPhone спитає «Вставити»); не вийшло — поле «Отримати» */
    $("#ah-link").onclick = async () => {
      let t = "";
      try { if (navigator.clipboard && navigator.clipboard.readText) t = await navigator.clipboard.readText(); } catch (e) {}
      if (t && X.parse(t)) { confirmImport(X.parse(t), "code"); return; }
      if (t && (await addGameLink(t))) { renderAppHome(); return; }
      txTab = "get"; nav("transfer");
      setTimeout(() => { const i = $("#tx-in"); if (i) { i.focus(); i.scrollIntoView({ block: "center" }); } }, 150);
    };
    $("#ah-all").onclick = () => { ss.set("zg:full", "1"); ZG.go("home"); };
    $("#ah-tx").onclick = () => { txTab = "send"; nav("transfer"); };
    if ($("#ah-re")) $("#ah-re").onclick = () => { B = { who: cfg.type === "teacher" ? "teacher" : "kid", step: 0, cfg: Object.assign({}, cfg) }; saveDraft(); nav("app"); };
    if ($("#ah-par")) $("#ah-par").onclick = () => shareParents(cfg);
  }

  /* ================= «Зграя для вчителя»: ігри класу й вкладки ================= */
  function teacherTabs(cur) {
    return `<nav class="ap-ttabs" id="ap-ttabs">
      <button data-tt="teacher" aria-pressed="${cur === "teacher"}">📋 ${E(T("Кабінет"))}</button>
      <button data-tt="classgames" aria-pressed="${cur === "classgames"}">🎯 ${E(T("Ігри учнів"))}</button>
      <button data-tt="lesson">📺 ${E(T("Заняття"))}</button>
      <button data-tt="new">➕ ${E(T("Нова гра"))}</button>
      <button data-tt="more">⚙️</button></nav>
      <div class="ap-tmore" id="ap-tmore" hidden><button class="btn ghost sm" data-tm="re">🛠️ ${E(T("Перебудувати"))}</button><button class="btn ghost sm" data-tm="tx">📲 ${E(T("Перенести"))}</button><button class="btn ghost sm" data-tm="all">📚 ${E(T("Усі ігри й профіль"))}</button></div>`;
  }
  function bindTeacherTabs(root) {
    const cfg = getCfg();
    $$("[data-tt]", root).forEach((b) => (b.onclick = () => {
      const k = b.dataset.tt;
      if (k === "teacher") nav("teacher");
      else if (k === "classgames") ZG.go("classgames");
      else if (k === "lesson") lesson(cfg, cfg && cfg.games[0]);
      else if (k === "new") { ZG.store.set("zg2:creator", Object.assign(ZG.store.get("zg2:creator", {}), { role: "tutor" })); nav("create"); }
      else if (k === "more") { const m = $("#ap-tmore"); m.hidden = !m.hidden; }
    }));
    $$("[data-tm]", root).forEach((b) => (b.onclick = () => {
      const k = b.dataset.tm;
      if (k === "re") { B = { who: "teacher", step: 0, cfg: Object.assign({}, cfg) }; saveDraft(); nav("app"); }
      if (k === "tx") nav("transfer");
      if (k === "all") { ss.set("zg:full", "1"); ZG.go("home"); }
    }));
  }
  function renderClassGames() {
    const cfg = getCfg();
    ZG.setTheme(cfg && cfg.theme && ZG.themeAllowed(cfg.theme) ? cfg.theme : myTheme());
    applyChrome();
    const all = libGames(), list = cfg ? cfg.games.map((id) => all.find((x) => x.id === id)).filter(Boolean) : [];
    $("#app").innerHTML = `<div class="zg-classgames" data-route="classgames">${teacherTabs("classgames")}
      <h2>🎯 ${E(T("Ігри учнів"))}${cfg ? ` <small class="mute">${E(cfg.name)}</small>` : ""}</h2>
      ${online() ? "" : `<p class="ap-note">✈️ ${E(T("Без інтернету: QR і посилання повні (довші). Короткі посилання з'являться, коли буде мережа."))}</p>`}
      ${list.length ? list.map((x) => `<section class="panel ap-cg"><div><b>${ZG.fmt(x.t)}</b><small class="mute">${E(ZG.creator ? ZG.creator.plural(x.n, T("картка"), T("картки"), T("карток")) : "")}</small></div>
        <div class="row"><button class="btn sm" data-qr="${E(x.id)}">📺 ${E(T("QR на дошку"))}</button><button class="btn ghost sm" data-lnk="${E(x.id)}">🔗 ${E(T("Копіювати посилання"))}</button><button class="btn ghost sm" data-par="${E(x.id)}">✉️ ${E(T("Текст для батьків"))}</button></div></section>`).join("")
        : `<section class="panel"><p>${E(T("Учням ще не додано ігор."))}</p></section>`}
      <button class="btn ghost" id="cg-edit">➕ ${E(T("Додати чи прибрати ігри"))}</button></div>`;
    bindTeacherTabs($("#app"));
    bindGameActions($("#app"), cfg);
    $("#cg-edit").onclick = () => { const c = cfg || blank("teacher"); B = { who: "teacher", step: STEPS.teacher.indexOf("games"), cfg: Object.assign({}, c) }; if (!c.name) B.step = 0; saveDraft(); nav("app"); };
  }

  /* ================= прикраси наявних сторінок ================= */
  function decorateHome() {
    const home = $("[data-route=home]");
    if (!home || $("#h-app") || (ZG.needSignIn && ZG.needSignIn())) return;
    const cfg = getCfg(), dr = ZG.store.get(DRAFT, null);
    const sub = dr && dr.who ? T("Продовжити: крок {0}", (dr.step || 0) + 1) : cfg ? T("Мій додаток «{0}» — змінити", cfg.name) : T("Збери свій додаток — і грай без інтернету");
    const sec = document.createElement("section");
    sec.className = "panel ap-entry"; sec.id = "h-app";
    sec.innerHTML = `${appMode() ? `<button class="btn ghost sm ap-backapp" id="h-backapp">← ${E(cfg ? cfg.name : T("Мій додаток"))}</button>` : ""}
      <button class="ap-entryb" id="h-appb"><span class="ap-entryi" aria-hidden="true">🛠️</span><span><b>${E(T("Розробник додатку"))}</b><small>${E(sub)}</small></span></button>`;
    /* «Розробник додатку» — не головна дія: ставимо перед нижнім блоком ролей/тарифів */
    const extra = $("#h-extra", home), make = $("#h-make", home);
    if (extra) extra.before(sec); else if (make) make.after(sec); else home.prepend(sec);
    $("#h-appb").onclick = () => nav("app");
    /* iPhone (рішення власника 15.12.2026: без сервера): у Safari одна кнопка копіює всі ігри й прогрес,
       у додатку одна кнопка «Забрати ігри з Safari» їх вставляє; спільні ігри зводяться з більшим прогресом */
    if (isIOS && !standalone() && !ZG.tg && !inAppBrowser && ZG.library.list().length) {
      const b = document.createElement("div"); b.className = "row ap-toapp";
      b.innerHTML = `<button class="btn ghost sm" id="h-toapp">📲 ${E(T("В додаток"))}</button><small class="mute">${E(T("Копіює ігри й прогрес. Потім у додатку натисни «Забрати ігри з Safari»."))}</small>`;
      sec.appendChild(b);
      $("#h-toapp").onclick = () => { ZG.copy(X.code(X.collect())); setTimeout(() => ZG.toast(T("Скопійовано. Відкрий додаток і натисни «Забрати ігри з Safari».")), 300); };
    }
    if ($("#h-backapp")) $("#h-backapp").onclick = () => { ss.set("zg:full", null); goHome(); };
  }
  function decorateTeacher() {
    const box = $("[data-route=teacher]");
    if (!box || $("#ap-ttabs") || $("#ap-tbuild")) return;
    const cfg = getCfg();
    if (appMode() && cfg && cfg.type === "teacher") {
      ZG.setTheme(cfg.theme && ZG.themeAllowed(cfg.theme) ? cfg.theme : myTheme());
      box.insertAdjacentHTML("afterbegin", teacherTabs("teacher"));
      bindTeacherTabs(box);
    } else {
      const el = document.createElement("a");
      el.className = "panel ap-tbuild"; el.id = "ap-tbuild"; el.href = "#app";
      el.innerHTML = `<b>🛠️ ${E(T("«Зграя для репетитора» — офлайн-додаток"))}</b><span class="mute small">${E(T("Кабінет репетитора, ігри з QR і режим заняття — з іконкою на екрані й без інтернету."))}</span>`;
      el.onclick = (e) => { e.preventDefault(); B = { who: "teacher", step: 0, cfg: cfg && cfg.type === "teacher" ? Object.assign({}, cfg) : blank("teacher") }; saveDraft(); nav("app"); };
      const h2 = $("h2", box);
      if (h2) h2.after(el); else box.prepend(el);
    }
  }
  function decorateCreate() {
    const c = $("[data-route=create]");
    if (!c || $("#ap-offnote")) return;
    if (!online()) c.insertAdjacentHTML("afterbegin", `<p class="ap-note" id="ap-offnote">✈️ ${E(T("Без інтернету гру можна зробити з тексту чи файлу .txt/.csv. AI-чат і читання .xlsx потребують мережі — запит для AI можна скопіювати зараз."))}</p>`);
    else { const n = document.createElement("i"); n.id = "ap-offnote"; n.hidden = true; c.appendChild(n); }
  }
  const mo = new MutationObserver(() => { try { decorateHome(); decorateTeacher(); decorateCreate(); } catch (e) {} });
  const appEl = document.getElementById("app");
  if (appEl) mo.observe(appEl, { childList: true });

  /* ================= маршрути ================= */
  const origHome = ZG.routes.home;
  ZG.route("home", (arg) => {
    /* дорослий без входу: лише головна з налаштуваннями, «Як це працює» і прикладами (core.js ZG.needSignIn) */
    if (ZG.needSignIn && ZG.needSignIn()) { if (/^#(app|transfer|sync=)/.test(location.hash) || /[?&]imp=/.test(location.search) || ZG.params.get("zgshare") != null) return ZG.go("signin"); if (origHome) origHome(arg); return; }
    if (/[?&]imp=/.test(location.search)) { const d = X.parse(location.search); if (d) return confirmImport(d, "link"); }
    if (ZG.params.get("zgshare") != null) return fromShare();
    if (location.hash === "#app") return renderBuilder();
    if (location.hash === "#transfer") return renderTransfer();
    if (/^#sync=/.test(location.hash)) return openPair();
    if (ss.get("zg:backto") === "app" && ZG.store.get(DRAFT, null)) { ss.set("zg:backto", null); B = null; return nav("app"); }
    if (appMode() && !fullHome()) { const c = getCfg(); if (c && c.type === "teacher") return nav("teacher"); return renderAppHome(); }
    if (origHome) origHome(arg);
    decorateHome();
  });
  /** Android: «Поділитися → Зграя» (share_target у маніфесті) — посилання на гру чи код перенесення без відкриття браузера. */
  async function fromShare() {
    const P = ZG.params, txt = [P.get("zgu"), P.get("zgx"), P.get("zgt")].filter(Boolean).join("\n");
    try { history.replaceState(null, "", ROOT + "?source=app"); } catch (e) {}
    ZG.params = new URLSearchParams("source=app");
    const d = X.parse(txt);
    if (d) return confirmImport(d, "link");
    if (!(await addGameLink(txt))) ZG.toast(T("Не бачу посилання на гру. Скопіюй його повністю."), true);
    return ZG.go("home");
  }
  ZG.route("app", () => { stopTx(); renderBuilder(); });
  ZG.route("transfer", () => renderTransfer());
  ZG.route("apphome", () => { stopTx(); renderAppHome(); });
  ZG.route("classgames", () => renderClassGames());
  window.addEventListener("hashchange", () => {
    const h = location.hash.slice(1);
    if (h !== "transfer") stopTx();
    if ((h === "app" || h === "transfer") && (!ZG.consent || ZG.consent.ok())) ZG.go(h);
  });
  /* логотип у режимі додатка веде на стартовий екран додатка */
  document.addEventListener("click", (e) => { const l = e.target && e.target.closest && e.target.closest(".topbar .logo"); if (l && !appMode()) ss.set("zg:full", null); }, true);

  /* ===== Меню розділів: кнопка «Меню» ===== */
  const MENU = [
    ["🏠", "Головна", "home"], ["✨", "Зробити гру", "#h-make"], ["📚", "Мої предмети", "#h-subj"], ["🎮", "Мої ігри", "#h-lib"],
    ["🎓", "Шкільна програма", "shkola"], ["🏆", "Підготовка до конкурсів", "contests"], ["🔁", "Перенести на інший пристрій", "transfer"], ["⭐", "Тарифи", "pro"],
    ["👩‍🏫", "Кабінет репетитора", "teacher"], ["📄", "Умови і приватність", "legal"]
  ];
  let menuRelease = null;
  function closeMenu(back) { const m = document.getElementById("zg-menu"); if (m) m.remove(); if (menuRelease) { menuRelease(); menuRelease = null; } document.removeEventListener("keydown", menuKey, true); const l = document.getElementById("zg-menubtn"); if (l) { l.setAttribute("aria-expanded", "false"); if (back) l.focus(); } }
  function menuKey(e) { if (e.key === "Escape") { e.preventDefault(); closeMenu(true); } }
  function menuGo(t) {
    closeMenu();
    if (t === "shkola") { location.href = ROOT + "shkola/"; return; }
    if (ZG.params.get("g") || ZG.params.get("card")) { location.href = ROOT + (t === "home" || t.charAt(0) === "#" ? "" : "#" + t); return; }
    if (t === "transfer") { location.hash = "#transfer"; return; }
    if (t === "home") { ss.set("zg:full", "1"); if (location.hash) goHome(); else ZG.go("home"); return; }
    if (t.charAt(0) === "#") {
      const sc = () => { const el = document.querySelector(t); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); };
      ss.set("zg:full", "1"); if (location.hash) goHome(); else if (!document.querySelector(t)) ZG.go("home");
      setTimeout(sc, 120); return;
    }
    ZG.creator.nav(t);
  }
  function openMenu(l) {
    if (document.getElementById("zg-menu")) return closeMenu(true);
    const m = document.createElement("div"); m.id = "zg-menu"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-label", ZG.t("Розділи"));
    m.innerHTML = `<div class="zm-bg"></div><nav class="zm-box">${MENU.map((x, i) => `<button type="button" class="zm-it" data-i="${i}"><span aria-hidden="true">${x[0]}</span>${ZG.esc(ZG.t(x[1]))}</button>`).join("")}</nav>`;
    document.body.appendChild(m); l.setAttribute("aria-expanded", "true");
    m.querySelector(".zm-bg").onclick = () => closeMenu(true);
    m.querySelectorAll(".zm-it").forEach((b) => { b.onclick = () => menuGo(MENU[+b.dataset.i][2]); });
    document.addEventListener("keydown", menuKey, true);
    menuRelease = ZG.trapFocus(m);
    const f = m.querySelector(".zm-it"); if (f) f.focus();
  }
  /* окрема кнопка «Меню» у шапці (логотип веде на головну, як на звичайних сайтах) */
  (function menuBtn() {
    const b = document.getElementById("zg-menubtn"); if (!b) return;
    const lab = ZG.t("Меню"); b.setAttribute("aria-label", ZG.t("Відкрити меню розділів")); b.lastChild.textContent = lab;
    b.addEventListener("click", (e) => { e.preventDefault(); openMenu(b); });
  })();

  /* ================= Service Worker, оновлення, офлайн =================
     15.12.2026: встановлений додаток підхоплює нову версію сайту сам. Щойно відкрили з інтернетом — перевіряємо оновлення;
     коли нові файли вже в кеші, а дитина не в грі (головна, стартовий екран додатка, «Перенести»), або додаток згорнули —
     тихо перезапускаємо його з новими файлами і показуємо «Додаток оновлено». Посеред гри — лише банер «Оновити». */
  let reg = null, wantReload = false, updReady = false;
  const T0 = Date.now();
  const inGame = () => !!(ZG.params.get("g") || ZG.params.get("card")) && ZG.curRoute !== "home";
  const quietRoute = () => !inGame() && ["home", "apphome", "transfer", "classgames", "app", undefined, null, ""].indexOf(ZG.curRoute) >= 0;
  function applyUpdate(quiet) {
    if (quiet) ss.set("zg:updated", "1");
    if (reg && reg.waiting) { wantReload = true; reg.waiting.postMessage({ type: "skip" }); setTimeout(() => location.reload(), 1500); }
    else location.reload();
  }
  function updateReady() {
    updReady = true;
    /* щойно відкрили (≤ 20 с) або не в грі в режимі додатка — оновлюємось одразу; інакше — банер */
    if (pendingGames().length && (!inGame() || ss.get("zg:newer") && Date.now() - T0 < 60000)) { ss.set("zg:newer", null); return applyUpdate(true); }
    if (appMode() && (quietRoute() || Date.now() - T0 < 20000 && !inGame())) return applyUpdate(true);
    showUpdate();
  }
  function showUpdate() {
    if ($("#ap-upd")) return;
    const el = document.createElement("div");
    el.id = "ap-upd"; el.setAttribute("role", "status");
    el.innerHTML = `<div class="ap-updt"><b>✨ ${E(T("Вийшла нова версія Зграї"))}</b><span>${E(T("Натисніть «Оновити», щоб отримати виправлення й нові можливості. Ваші ігри й прогрес збережуться."))}</span></div><button class="btn" id="ap-updgo">${E(T("Оновити"))}</button><button class="ap-updx" id="ap-updx" aria-label="${E(T("Закрити"))}">✕</button>`;
    document.body.appendChild(el);
    $("#ap-updgo").onclick = () => applyUpdate(false);
    $("#ap-updx").onclick = () => el.remove();
  }
  /** Попросити Service Worker перевірити, чи не вийшла нова версія сайту (і сам воркер, і файли). */
  let lastCheck = 0;
  function checkUpdate(force) {
    if (!reg || !online() || (!force && Date.now() - lastCheck < 10 * 60000)) return;
    lastCheck = Date.now();
    reg.update().catch(() => {});
    const sw = navigator.serviceWorker.controller; if (sw) sw.postMessage({ type: "check" });
  }
  const swOK = "serviceWorker" in navigator && !ZG.tg && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1");
  if (swOK) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register(ROOT + "sw.js").then((r) => {
        reg = r;
        if (r.waiting && navigator.serviceWorker.controller) updateReady();
        r.addEventListener("updatefound", () => { const w = r.installing; if (w) w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) updateReady(); }); });
        setInterval(() => checkUpdate(true), 60 * 60 * 1000);
        if (appMode() || pendingGames().length) checkUpdate(true);
        const c = getCfg(); if (c) publishCfg(c); else if ("caches" in window) caches.delete("zg-app").catch(() => {});
      }).catch(() => {});
    });
    /* слухаємо одразу, а не після load: Service Worker може встигнути сказати «нова версія» ще під час завантаження */
    navigator.serviceWorker.addEventListener("message", (e) => { if (e.data && e.data.type === "zg-updated") updateReady(); });
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (wantReload) { wantReload = false; location.reload(); } });
    /* повернулися в додаток — перевірити оновлення; згорнули з готовим оновленням — застосувати, поки не дивляться */
    document.addEventListener("visibilitychange", () => {
      if (!appMode()) return;
      if (document.hidden) { if (updReady && !inGame()) applyUpdate(true); }
      else checkUpdate(false);
    });
    window.addEventListener("online", () => { if (appMode() || pendingGames().length) checkUpdate(true); });
  }
  if (ss.get("zg:updated")) { ss.set("zg:updated", null); setTimeout(() => ZG.toast("✨ " + T("Додаток оновлено до нової версії")), 900); }
  flushPending();
  /* гру відкрили за посиланням у режимі додатка (Android відкриває посилання zgraya.org у встановленому додатку) — на полицю */
  (function openedGame() {
    const x = gameFrom(location.search);
    if (!x) return;
    if (ZG.newerBuild(x.g.zv)) {
      /* гру зроблено в новішій версії: з інтернетом оновлюємось одразу (поки гра лише відкрилась), без — граємо як є */
      if (online()) { ss.set("zg:newer", "1"); ZG.store.set(PEND, pendingGames().filter((r) => r !== x.raw).concat([x.raw]).slice(-20)); }
      else setTimeout(() => ZG.toast(T("Цю гру зроблено в новішій версії Зграї. Підключись до інтернету, щоб оновитися: без цього частина можливостей може не працювати."), true), 1500);
      return;
    }
    if (appMode()) putGame(x.raw, x.g);
  })();
  /* перший запуск з іконки — подія встановлення; запуск без мережі — офлайн-відкриття */
  setTimeout(() => {
    if (!standalone()) return;
    if (!ZG.store.get(LAUNCHED, 0)) { ZG.store.set(LAUNCHED, ZG.now()); track("app_install", { kind: platform() }); }
    if (!online()) track("app_open_offline");
  }, 1500);
  const c0 = getCfg();
  if (c0) applyHead(c0);
  applyChrome();
  window.addEventListener("online", () => { const n = $("#ap-offnote"); if (n && !n.hidden) n.remove(); });

  ZG.appKit = { getCfg, standalone, appMode, platform, iconURL, lesson, isBad };
})();
