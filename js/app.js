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
  const myTheme = () => { const p = ZG.profile.get(), t = p.theme; return t && ZG.THEMES[t] && ZG.themeAllowed(t) ? t : p.age === "k" || p.age === "p" ? "kids" : "arena"; };

  /* ================= конфіг додатка ================= */
  const HEROES = ["🐺", "🦊", "🐱", "🐶", "🦄", "🐉", "🦖", "🐼", "🦁", "🐸", "🐙", "🦋", "🚀", "⚽", "🎮", "🌈", "⭐", "🏎️"];
  const SCHOOL = ["📚", "🧪", "🌍", "🧮", "🎨", "🎵", "🔬", "✏️", "📐", "🏛️"];
  const BGS = [["#ff7a1a", "#ffd23f"], ["#7b5cff", "#ff4fd8"], ["#12a150", "#c6ff3d"], ["#0a84ff", "#7cf7ff"], ["#e5364f", "#ff9a8b"], ["#0a0e1a", "#3d4f86"], ["#ff4fd8", "#ffb547"], ["#00a99d", "#3d7bff"]];
  const getCfg = () => { const c = ZG.store.get(APP, null); return c && c.v === 1 && c.name && (c.type === "kid" || c.type === "teacher") ? c : null; };
  const blank = (type) => ({ v: 1, type, name: "", emo: type === "teacher" ? "📚" : "🐺", bg: type === "teacher" ? 3 : 1, theme: "", games: [], ts: 0 });

  /* фільтр слів у назві (uk/en/ru, простий список коренів) */
  const BAD = ["хуй", "хує", "хуе", "хуї", "хуя", "пизд", "пізд", "бляд", "блят", "ебат", "ебан", "ебал", "єбат", "єбан", "єбал", "ёбан", "йоба", "сука", "сучк", "сучар", "мудак", "мудил", "підар", "пидар", "пидор", "підор", "педик", "гандон", "залуп", "дроч", "шлюх", "курв", "гівн", "говн", "срак", "жоп", "дебіл", "дебил", "секс", "порн", "fuck", "fck", "shit", "bitch", "cunt", "dick", "pussy", "whore", "slut", "nigg", "fag", "asshole", "bastard", "porn", "sex", "nazi", "hitler", "гітлер", "гитлер", "нацист"];
  const squash = (s) => String(s).toLowerCase().replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e").replace(/4/g, "a").replace(/5/g, "s").replace(/@/g, "a").replace(/\$/g, "s").replace(/[^a-zа-яіїєґё]/g, "");
  const isBad = (s) => { const x = squash(s); return BAD.some((w) => x.includes(w)); };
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
    else h = `<p>${E(T("Відкрий меню браузера (⋮ або ☰) і обери «Встановити додаток» або «Додати на головний екран»."))}</p><p class="mute small">${E(T("На Mac у Safari: меню «Файл» → «Додати в Dock»."))}</p>`;
    return `<div class="ap-install">${h}</div>`;
  }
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
  const TKEY = "zg2:teacher:reports";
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
      const tch = ZG.store.get(TKEY, null);
      if (tch && ((tch.r && tch.r.length) || (tch.a && tch.a.length))) d.tch = { r: tch.r || [], a: tch.a || [] };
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
      const newer = prog.filter((gid) => { const loc = ZG.store.get(ZG.progress.key(gid), null); return !loc || stamp(d.prog[gid]) > stamp(loc); });
      const rep = d.tch ? (d.tch.r || []).length + (d.tch.a || []).length : 0;
      return { games: games.length, fresh: games.filter((x) => !have.has(x.id)).length, prog: prog.length, newer: newer.length, prof: !!d.prof, app: d.app && d.app.name ? d.app : null, rep };
    },
    merge(d) {
      const lib = ZG.library.list(), have = new Set(lib.map((x) => x.id));
      const add = d.lib.filter((x) => x && typeof x.id === "string" && /^[0-9a-z]{1,13}$/.test(x.id) && typeof x.raw === "string" && !have.has(x.id) && ZG.dec(x.raw))
        .map((x) => ({ id: x.id, raw: x.raw, t: String(x.t || "").slice(0, 80), ts: +x.ts || ZG.now() }));
      ZG.store.set("zg2:lib", lib.concat(add).sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 60));
      let np = 0;
      Object.keys(d.prog || {}).forEach((gid) => {
        const inc = d.prog[gid];
        if (!/^[0-9a-z]{1,13}$/.test(gid) || !inc || typeof inc !== "object" || typeof inc.cards !== "object") return;
        const loc = ZG.store.get(ZG.progress.key(gid), null);
        if (!loc || stamp(inc) > stamp(loc)) { ZG.store.set(ZG.progress.key(gid), inc); np++; }
      });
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
        (d.tch.r || []).forEach((x) => { if (x && x.gid && x.n && x.ts && !sr.has(uid(x))) { sr.add(uid(x)); r.push(x); nr++; } });
        (d.tch.a || []).forEach((x) => { if (x && x.gid && x.n && x.ts && !sa.has(uid(x))) { sa.add(uid(x)); a.push(x); nr++; } });
        ZG.store.set(TKEY, { r, a });
      }
      return { games: add.length, prog: np, rep: nr };
    },
  };
  ZG.transfer = X;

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
    if (s.rep) bits.push(T("звіти класу: {0}", s.rep));
    return bits.join(" · ");
  }
  function renderTransfer() {
    stopTx();
    ZG.setTheme(myTheme());
    if (ZG.creator) ZG.creator.proChip();
    const d = X.collect(), s = X.summary(Object.assign({}, d)), empty = !d.lib.length;
    const iosHelp = isIOS ? `<p class="ap-note">📱 ${E(T("iPhone: щоб перенести ігри з Safari в додаток на цьому ж телефоні — у Safari натисни «Копіювати код», потім відкрий додаток → «Перенести» → «Отримати» → «Вставити»."))}</p>` : "";
    $("#app").innerHTML = `<div class="zg-transfer" data-route="transfer">
      <div class="cr-top"><button class="btn ghost sm" id="tx-back">← ${E(T("Назад"))}</button></div>
      <h2>📲 ${E(T("Перенести ігри й прогрес"))}</h2>
      <p class="mute">${E(T("Без сервера й без інтернету: дані йдуть у QR-коді, посиланні чи коді, який ти передаєш сам(-а). Ім'я з цього пристрою не переноситься."))}</p>
      <div class="seg ap-tabs" role="tablist"><button data-tx="send" aria-pressed="${txTab === "send"}">📤 ${E(T("Віддати"))}</button><button data-tx="get" aria-pressed="${txTab === "get"}">📥 ${E(T("Отримати"))}</button></div>
      <div id="tx-body"></div></div>`;
    $("#tx-back").onclick = () => { stopTx(); history.length > 1 && location.hash === "#transfer" ? history.back() : goHome(); };
    $$("[data-tx]").forEach((b) => (b.onclick = () => { txTab = b.dataset.tx; renderTransfer(); }));
    const body = $("#tx-body");
    if (txTab === "send") {
      if (empty) { body.innerHTML = `<section class="panel"><p><b>${E(T("На цьому пристрої ще немає ігор."))}</b></p><p class="mute">${E(T("Створи гру або отримай ігри з іншого пристрою."))}</p></section>`; return; }
      const frames = qrFrames(d), code = X.code(d), link = X.link(d);
      body.innerHTML = `<section class="panel"><p class="ap-sum">${E(T("Буде передано: {0}", summaryLine(s)))}</p>${iosHelp}</section>
        <section class="panel ap-qrp"><h3>1. ${E(T("QR-код"))}</h3>
          <p class="mute small">${E(frames.length > 1 ? T("На іншому пристрої: «Зграя» → «Перенести» → «Отримати» → «Сканувати QR» і тримай камеру, поки зміняться всі коди.") : T("Наведи камеру іншого пристрою: у «Зграї» → «Перенести» → «Отримати» → «Сканувати QR», або звичайною камерою телефона."))}</p>
          <div class="ap-qr"><img id="tx-qr" alt="${E(T("QR-код перенесення"))}"></div>
          <p class="ap-qrn" id="tx-qrn"></p>
          ${frames.length > 25 ? `<p class="mute small">${E(T("Даних багато — швидше через код або посилання."))}</p>` : ""}</section>
        <section class="panel"><h3>2. ${E(T("Код"))}</h3><p class="mute small">${E(T("Скопіюй і встав на іншому пристрої (зручно для iPhone: з Safari в додаток)."))}</p>
          <div class="row"><button class="btn" id="tx-code">📋 ${E(T("Копіювати код"))}</button></div></section>
        <section class="panel"><h3>3. ${E(T("Посилання"))}</h3><p class="mute small">${E(T("Надішли собі в месенджер і відкрий на новому пристрої. Не пересилай іншим — у ньому твій прогрес."))}</p>
          <div class="row"><button class="btn ghost" id="tx-share">${E(T("Надіслати собі"))}</button><button class="btn ghost" id="tx-link">${E(T("Копіювати посилання"))}</button></div></section>`;
      const imgs = frames.map((f) => ZG.qr(f, 4));
      let i = 0;
      const show = () => { $("#tx-qr").src = imgs[i]; $("#tx-qrn").textContent = frames.length > 1 ? T("Код {0} з {1}", i + 1, frames.length) : ""; i = (i + 1) % frames.length; };
      show();
      if (frames.length > 1) txTimer = setInterval(() => { if (!$("#tx-qr")) return stopTx(); show(); }, 1000);
      $("#tx-code").onclick = () => ZG.copy(code);
      $("#tx-link").onclick = () => ZG.copy(link);
      $("#tx-share").onclick = () => ZG.share(T("Мої ігри «Зграя» — відкрий на новому пристрої"), link);
    } else {
      body.innerHTML = `<section class="panel"><h3>📷 ${E(T("Сканувати QR"))}</h3>
          <div class="ap-cam" id="tx-cam"><button class="btn wide" id="tx-scan">${E(T("Увімкнути камеру"))}</button></div>
          <p class="ap-qrn" id="tx-prog" aria-live="polite"></p></section>
        <section class="panel"><h3>📋 ${E(T("Вставити код або посилання"))}</h3>
          <textarea id="tx-in" rows="3" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="ZGX1:… / https://zgraya.org/?imp=…"></textarea>
          <div class="row"><button class="btn" id="tx-go">${E(T("Перенести"))}</button>${navigator.clipboard && navigator.clipboard.readText ? `<button class="btn ghost" id="tx-paste">${E(T("Вставити з буфера"))}</button>` : ""}</div></section>`;
      const go = (txt, how) => { const dd = X.parse(txt); if (!dd) { ZG.toast(T("Не бачу коду перенесення. Скопіюй його повністю."), true); ZG.haptic("error"); return; } stopTx(); confirmImport(dd, how); };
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
          if (/[?&](g|s)=/.test(txt)) $("#tx-prog").textContent = T("Це QR гри, а не перенесення. Відкрий його звичайною камерою.");
        });
        if (!txScan) $("#tx-cam").innerHTML = `<p class="mute">${E(T("Камера недоступна — скористайся кодом нижче."))}</p>`;
      };
    }
  }
  function confirmImport(d, how) {
    stopTx();
    const s = X.summary(d);
    $("#app").innerHTML = `<div class="zg-transfer" data-route="transfer"><section class="panel ap-imp">
      <h2>📥 ${E(T("Перенести на цей пристрій?"))}</h2>
      <p class="ap-sum">${E(summaryLine(s, true))}</p>
      <p class="mute small">${E(T("Наявні ігри не зникнуть. Для кожної гри лишається новіший прогрес."))}</p>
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
      goHome();
    };
  }
  function goHome() { if (location.hash) { try { history.replaceState(null, "", ROOT + location.search); } catch (e) {} } ZG.go("home"); }

  /* ================= «Розробник додатку» ================= */
  let B = null, buildTracked = false;
  const STEPS = { kid: ["name", "icon", "style", "games", "launch"], teacher: ["name", "icon", "games", "launch"] };
  const stepLabel = (k) => ({ name: T("Назва"), icon: T("Іконка"), style: T("Стиль"), games: T("Ігри"), launch: T("Запуск") }[k]);
  const saveDraft = () => { if (B && B.who) ZG.store.set(DRAFT, B); };
  const KID_NAMES = ["Мій Тренажер", "Вовчик", "Супермозок", "Знайко", "Ракета", "Розумник", "Чемпіон", "Зіркограй"];
  const SUBJ = ["Математика", "Історія", "Укр. мова", "Англійська", "Біологія", "Хімія", "Фізика", "Географія"];
  function libGames() {
    return ZG.library.list().map((x) => { const g = ZG.dec(x.raw); return g && Array.isArray(g.p) ? { id: x.id, raw: x.raw, t: g.t || x.t || "", n: g.p.length + (Array.isArray(g.e) ? g.e.length : 0), g } : null; }).filter(Boolean);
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
          <button class="ap-whob" data-who="teacher"${role === "teacher" || role === "tutor" ? ' aria-pressed="true"' : ""}><span>🏫</span><b>${E(T("Для мого класу"))}</b><small>${E(T("вчитель"))}</small></button>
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
      say = teacher ? T("Назва класу і предмет") : B.who === "parent" ? T("Як назвемо додаток для дитини?") : T("Як назвемо твій додаток?");
      const chips = teacher ? SUBJ.map((s) => `<button class="ap-chip" data-subj="${E(T(s))}">${E(T(s))}</button>`).join("") : KID_NAMES.map((s) => `<button class="ap-chip" data-name="${E(T(s))}">${E(T(s))}</button>`).join("");
      body = `<h3>${E(say)}</h3>
        ${little() && !teacher ? `<p class="ap-cur">${cfg.name ? E(cfg.name) : "…"}</p>` : `<input id="ap-name" maxlength="${teacher ? 20 : 12}" autocomplete="off" value="${E(cfg.name)}" placeholder="${E(teacher ? T("Зграя 7-Б · Історія") : T("Назва"))}">`}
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
      say = teacher ? T("Які ігри дати класу?") : T("Які ігри покласти в додаток?");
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
      $("#ap-newgame").onclick = () => { saveDraft(); ZG.store.set("zg2:creator", Object.assign(ZG.store.get("zg2:creator", {}), { role: teacher ? "teacher" : ZG.profile.get().role || "student" })); ss.set("zg:backto", "app"); nav("create"); };
      bindGameActions($("#app"), cfg);
    }
    if ($("#ap-prev")) $("#ap-prev").onclick = () => { B.step--; saveDraft(); renderBuilder(); };
    if ($("#ap-next")) $("#ap-next").onclick = () => {
      if (k === "name") {
        if (!cfg.name.trim()) { ZG.toast(teacher ? T("Напиши назву класу") : T("Дай додатку назву"), true); ZG.haptic("error"); return; }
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
      ZG.banner(teacher ? T("Мій клас у грі") : cfg.forKid ? T("Додаток для дитини готовий") : ZG.gt("Я розробник!", "Я розробниця!", "Я розробник(-ця)!"), cfg.name);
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
        <p class="ap-badge">${E(teacher ? "🏫 " + T("Мій клас у грі") : cfg.forKid ? "👪 " + T("Додаток для дитини") : "🏅 " + ZG.gt("Я розробник!", "Я розробниця!", "Я розробник(-ця)!"))}</p>
        <p class="mute">${E(teacher ? T("Ігри класу, кабінет звітів і режим уроку — без інтернету.") : cfg.forKid ? T("Готово! Тепер перенесіть його на телефон дитини: «Перенести на інший пристрій» → дитина сканує QR-код і встановлює додаток у себе.") : T("Твій додаток зібрано! Тепер постав його на екран."))}</p></section>
      <section class="panel"><h3>📲 ${E(T("Встановити"))}</h3>${installHTML()}</section>
      <section class="panel"><h3>🔁 ${E(T("Перенести ігри"))}</h3>
        ${iosCopy ? `<p>${E(T("На iPhone додаток не бачить ігор із Safari. Натисни кнопку, встанови додаток, відкрий його і встав код («Перенести» → «Отримати» → «Вставити»)."))}</p><div class="row"><button class="btn" id="dn-copy">📋 ${E(T("Копіювати мої ігри для додатка"))}</button></div>` : `<p class="mute">${E(T("Новий телефон, планшет чи комп'ютер? Перенеси ігри й прогрес через QR, код або посилання."))}</p>`}
        <div class="row"><button class="btn ghost" id="dn-tx">${E(T("Перенести на інший пристрій"))}</button></div></section>
      <div class="row ap-endrow">
        ${teacher ? "" : `<button class="btn alt" id="dn-par">👪 ${E(T("Показати батькам"))}</button>`}
        <button class="btn" id="dn-open">${E(teacher ? T("Відкрити кабінет класу") : T("Відкрити мій додаток"))}</button></div></div>`;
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
    $$("[data-lnk]", root).forEach((b) => (b.onclick = async () => { const x = gameById(b.dataset.lnk); if (!x) return; const l = ZG.link({ g: x.raw }); ZG.copy(online() ? await ZG.short(l) : l); }));
    $$("[data-par]", root).forEach((b) => (b.onclick = async () => {
      const x = gameById(b.dataset.par); if (!x) return;
      const l = ZG.link({ g: x.raw }), link = online() ? await ZG.short(l) : l;
      const msg = ZG.creator && ZG.creator.parentsMsg ? ZG.creator.parentsMsg(Object.assign({}, x.g, { t: x.t })) : x.t;
      ZG.copy(msg + "\n" + link);
    }));
  }

  /* ---------- режим уроку: великий QR на дошку/проєктор ---------- */
  function lesson(cfg, startId) {
    const ids = (cfg && cfg.games.length ? cfg.games : libGames().map((x) => x.id)).filter((id) => gameById(id));
    if (!ids.length) { ZG.toast(T("Немає ігор для уроку"), true); return; }
    let i = Math.max(0, ids.indexOf(startId));
    const ov = document.createElement("div");
    ov.className = "ap-lesson"; ov.setAttribute("role", "dialog");
    document.body.appendChild(ov);
    const close = () => { ov.remove(); document.removeEventListener("keydown", key); try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {} };
    const key = (e) => { if (e.key === "Escape") close(); if (e.key === "ArrowRight") { i = (i + 1) % ids.length; draw(); } if (e.key === "ArrowLeft") { i = (i - 1 + ids.length) % ids.length; draw(); } };
    document.addEventListener("keydown", key);
    const draw = () => {
      const x = gameById(ids[i]), long = ZG.link({ g: x.raw });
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
    const all = libGames(), shelf = cfg ? cfg.games.map((id) => all.find((x) => x.id === id)).filter(Boolean) : [];
    const emptyIOS = !all.length;
    const tile = (x) => {
      const has = ZG.store.get(ZG.progress.key(x.id), null);
      let pct = 0, sub = ZG.creator ? ZG.creator.plural(x.n, T("картка"), T("картки"), T("карток")) : "";
      if (has) { const s = ZG.progress.summary(x.g, ZG.progress.load(x.id)); pct = Math.round(s.masteryPct * 100); sub = T("Майстер {0}/{1}", s.master, s.total); }
      return `<a class="ap-tile" href="${E(ZG.link({ g: x.raw }))}"><b>${ZG.fmt(x.t)}</b><small>${E(sub)}</small><span class="bar"><i style="width:${pct}%"></i></span></a>`;
    };
    $("#app").innerHTML = `<div class="zg-apphome" data-route="apphome">
      ${cfg ? `<section class="ap-head"><img src="${iconURL(cfg, 160)}" alt=""><div><h1>${E(cfg.name)}</h1><small class="mute">${online() ? "" : "✈️ " + E(T("Без інтернету — усе працює"))}</small></div></section>`
        : `<section class="panel ap-welcome"><h2>${E(T("Вітаємо в «Зграї»!"))}</h2><p>${E(T("Збери свій додаток або перенеси ігри з іншого пристрою чи з браузера."))}</p>
          <div class="row"><button class="btn" id="ah-build">🛠️ ${E(T("Зібрати свій додаток"))}</button><button class="btn ghost" id="ah-get">📥 ${E(T("Отримати ігри"))}</button></div></section>`}
      ${emptyIOS && cfg ? `<section class="panel ap-note"><p><b>${E(T("Тут ще немає ігор."))}</b> ${E(isIOS ? T("На iPhone: у Safari відкрий zgraya.org → «Перенести» → «Копіювати код», а тут натисни «Отримати ігри» → «Вставити».") : T("Перенеси їх з іншого пристрою або створи нову гру."))}</p><button class="btn" id="ah-get2">📥 ${E(T("Отримати ігри"))}</button></section>` : ""}
      ${shelf.length ? `<section class="ap-shelf">${shelf.map(tile).join("")}</section>` : cfg && all.length ? `<p class="mute">${E(T("Полиця порожня — додай ігри в «Перебудувати»."))}</p>` : ""}
      <section class="ap-acts">
        <button class="ap-act" id="ah-new"><span>➕</span>${E(T("Нова гра"))}</button>
        <button class="ap-act" id="ah-all"><span>📚</span>${E(T("Усі ігри й профіль"))}</button>
        <button class="ap-act" id="ah-tx"><span>📲</span>${E(T("Перенести"))}</button>
        ${cfg ? `<button class="ap-act" id="ah-re"><span>🛠️</span>${E(T("Перебудувати"))}</button><button class="ap-act" id="ah-par"><span>👪</span>${E(T("Показати батькам"))}</button>` : ""}
      </section>
      ${standalone() ? "" : `<section class="panel"><h3>📲 ${E(T("Встановити"))}</h3>${installHTML()}</section>`}</div>`;
    bindInstall($("#app"));
    const get = () => { txTab = "get"; nav("transfer"); };
    if ($("#ah-build")) $("#ah-build").onclick = () => nav("app");
    if ($("#ah-get")) $("#ah-get").onclick = get;
    if ($("#ah-get2")) $("#ah-get2").onclick = get;
    $("#ah-new").onclick = () => nav("create");
    $("#ah-all").onclick = () => { ss.set("zg:full", "1"); ZG.go("home"); };
    $("#ah-tx").onclick = () => { txTab = "send"; nav("transfer"); };
    if ($("#ah-re")) $("#ah-re").onclick = () => { B = { who: cfg.type === "teacher" ? "teacher" : "kid", step: 0, cfg: Object.assign({}, cfg) }; saveDraft(); nav("app"); };
    if ($("#ah-par")) $("#ah-par").onclick = () => shareParents(cfg);
  }

  /* ================= «Зграя для вчителя»: ігри класу й вкладки ================= */
  function teacherTabs(cur) {
    return `<nav class="ap-ttabs" id="ap-ttabs">
      <button data-tt="teacher" aria-pressed="${cur === "teacher"}">📋 ${E(T("Кабінет"))}</button>
      <button data-tt="classgames" aria-pressed="${cur === "classgames"}">🎯 ${E(T("Ігри класу"))}</button>
      <button data-tt="lesson">📺 ${E(T("Урок"))}</button>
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
      else if (k === "new") { ZG.store.set("zg2:creator", Object.assign(ZG.store.get("zg2:creator", {}), { role: "teacher" })); nav("create"); }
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
    ZG.setTheme("arena");
    applyChrome();
    const all = libGames(), list = cfg ? cfg.games.map((id) => all.find((x) => x.id === id)).filter(Boolean) : [];
    $("#app").innerHTML = `<div class="zg-classgames" data-route="classgames">${teacherTabs("classgames")}
      <h2>🎯 ${E(T("Ігри класу"))}${cfg ? ` <small class="mute">${E(cfg.name)}</small>` : ""}</h2>
      ${online() ? "" : `<p class="ap-note">✈️ ${E(T("Без інтернету: QR і посилання повні (довші). Короткі посилання з'являться, коли буде мережа."))}</p>`}
      ${list.length ? list.map((x) => `<section class="panel ap-cg"><div><b>${ZG.fmt(x.t)}</b><small class="mute">${E(ZG.creator ? ZG.creator.plural(x.n, T("картка"), T("картки"), T("карток")) : "")}</small></div>
        <div class="row"><button class="btn sm" data-qr="${E(x.id)}">📺 ${E(T("QR на дошку"))}</button><button class="btn ghost sm" data-lnk="${E(x.id)}">🔗 ${E(T("Копіювати посилання"))}</button><button class="btn ghost sm" data-par="${E(x.id)}">✉️ ${E(T("Текст для батьків"))}</button></div></section>`).join("")
        : `<section class="panel"><p>${E(T("У класу ще немає ігор."))}</p></section>`}
      <button class="btn ghost" id="cg-edit">➕ ${E(T("Додати чи прибрати ігри"))}</button></div>`;
    bindTeacherTabs($("#app"));
    bindGameActions($("#app"), cfg);
    $("#cg-edit").onclick = () => { const c = cfg || blank("teacher"); B = { who: "teacher", step: STEPS.teacher.indexOf("games"), cfg: Object.assign({}, c) }; if (!c.name) B.step = 0; saveDraft(); nav("app"); };
  }

  /* ================= прикраси наявних сторінок ================= */
  function decorateHome() {
    const home = $("[data-route=home]");
    if (!home || $("#h-app")) return;
    const cfg = getCfg(), dr = ZG.store.get(DRAFT, null);
    const sub = dr && dr.who ? T("Продовжити: крок {0}", (dr.step || 0) + 1) : cfg ? T("Мій додаток «{0}» — змінити", cfg.name) : T("Збери свій додаток — і грай без інтернету");
    const sec = document.createElement("section");
    sec.className = "panel ap-entry"; sec.id = "h-app";
    sec.innerHTML = `${appMode() ? `<button class="btn ghost sm ap-backapp" id="h-backapp">← ${E(cfg ? cfg.name : T("Мій додаток"))}</button>` : ""}
      <button class="ap-entryb" id="h-appb"><span class="ap-entryi" aria-hidden="true">🛠️</span><span><b>${E(T("Розробник додатку"))}</b><small>${E(sub)}</small></span></button>
      <button class="linkbtn" id="h-tr">📲 ${E(T("Перенести ігри на інший пристрій"))}</button>`;
    /* «Розробник додатку» — не головна дія: ставимо перед нижнім блоком ролей/тарифів */
    const extra = $("#h-extra", home), make = $("#h-make", home);
    if (extra) extra.before(sec); else if (make) make.after(sec); else home.prepend(sec);
    $("#h-appb").onclick = () => nav("app");
    $("#h-tr").onclick = () => { txTab = "send"; nav("transfer"); };
    if ($("#h-backapp")) $("#h-backapp").onclick = () => { ss.set("zg:full", null); goHome(); };
  }
  function decorateTeacher() {
    const box = $("[data-route=teacher]");
    if (!box || $("#ap-ttabs") || $("#ap-tbuild")) return;
    const cfg = getCfg();
    if (appMode() && cfg && cfg.type === "teacher") {
      ZG.setTheme(cfg.theme && ZG.themeAllowed(cfg.theme) ? cfg.theme : "arena");
      box.insertAdjacentHTML("afterbegin", teacherTabs("teacher"));
      bindTeacherTabs(box);
    } else {
      const el = document.createElement("a");
      el.className = "panel ap-tbuild"; el.id = "ap-tbuild"; el.href = "#app";
      el.innerHTML = `<b>🛠️ ${E(T("«Зграя для вчителя» — офлайн-додаток"))}</b><span class="mute small">${E(T("Кабінет класу, ігри з QR для дошки і режим уроку — з іконкою на екрані й без інтернету."))}</span>`;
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
    if (/[?&]imp=/.test(location.search)) { const d = X.parse(location.search); if (d) return confirmImport(d, "link"); }
    if (location.hash === "#app") return renderBuilder();
    if (location.hash === "#transfer") return renderTransfer();
    if (ss.get("zg:backto") === "app" && ZG.store.get(DRAFT, null)) { ss.set("zg:backto", null); B = null; return nav("app"); }
    if (appMode() && !fullHome()) { const c = getCfg(); if (c && c.type === "teacher") return nav("teacher"); return renderAppHome(); }
    if (origHome) origHome(arg);
    decorateHome();
  });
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
  document.addEventListener("click", (e) => { const l = e.target && e.target.closest && e.target.closest(".topbar .logo"); if (l) ss.set("zg:full", null); }, true);

  /* ================= Service Worker, оновлення, офлайн ================= */
  let reg = null, wantReload = false;
  function showUpdate() {
    if ($("#ap-upd")) return;
    const el = document.createElement("div");
    el.id = "ap-upd"; el.setAttribute("role", "status");
    el.innerHTML = `<span>✨ ${E(T("Є нова версія"))}</span><button class="btn sm" id="ap-updgo">${E(T("Оновити"))}</button><button class="ap-updx" id="ap-updx" aria-label="${E(T("Закрити"))}">✕</button>`;
    document.body.appendChild(el);
    $("#ap-updgo").onclick = () => { if (reg && reg.waiting) { wantReload = true; reg.waiting.postMessage({ type: "skip" }); setTimeout(() => location.reload(), 1500); } else location.reload(); };
    $("#ap-updx").onclick = () => el.remove();
  }
  const swOK = "serviceWorker" in navigator && !ZG.tg && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1");
  if (swOK) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register(ROOT + "sw.js").then((r) => {
        reg = r;
        if (r.waiting && navigator.serviceWorker.controller) showUpdate();
        r.addEventListener("updatefound", () => { const w = r.installing; if (w) w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) showUpdate(); }); });
        setInterval(() => r.update().catch(() => {}), 60 * 60 * 1000);
        const c = getCfg(); if (c) publishCfg(c); else if ("caches" in window) caches.delete("zg-app").catch(() => {});
      }).catch(() => {});
      navigator.serviceWorker.addEventListener("message", (e) => { if (e.data && e.data.type === "zg-updated") showUpdate(); });
      navigator.serviceWorker.addEventListener("controllerchange", () => { if (wantReload) { wantReload = false; location.reload(); } });
    });
  }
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
