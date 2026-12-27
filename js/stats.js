/* Зграя 2 — анонімна статистика використання.
   Рахуємо лише події (створено гру, відкрито, раунд, «Поділитися» тощо) і загальні ознаки гри (назва, кількість карток, вік, країна, тип роботи).
   Не надсилаємо: питання/відповіді, ніки, оцінки, ідентифікатори пристрою. Вимикається в Політиці конфіденційності, а також сигналами DNT/GPC. */
(function () {
  "use strict";
  const ZG = window.ZG;
  if (!ZG) return;
  const OFF = "zg2:nostats", SEEN = "zg2:stats:seen", ENDPOINT = () => ZG.API + "/api/e";

  ZG.stats = {
    browserOptOut() { try { return navigator.globalPrivacyControl === true || navigator.doNotTrack === "1" || window.doNotTrack === "1"; } catch (e) { return false; } },
    enabled() { return !ZG.stats.browserOptOut() && ZG.store.get(OFF, 0) !== 1; },
    setEnabled(on) { if (on) ZG.store.del(OFF); else ZG.store.set(OFF, 1); },
  };
  const allowed = () => !!ZG.API && ZG.stats.enabled() && (!ZG.consent || ZG.consent.ok());

  /* ---------- черга й відправка ----------
     Без мережі події чекають у localStorage ("zg2:stats:q") і йдуть, коли з'явиться інтернет.
     Повторно ставимо в чергу лише те, що не пішло через збій мережі, — тож дублів немає. */
  const QKEY = "zg2:stats:q";
  let queue = [], timer = 0;
  const isOnline = () => navigator.onLine !== false;
  const park = (list) => { if (list.length) ZG.store.set(QKEY, ZG.store.get(QKEY, []).concat(list).slice(-300)); };
  function flush(hiding) {
    clearTimeout(timer);
    const pending = ZG.store.get(QKEY, []).concat(queue);
    queue = [];
    if (!pending.length) return;
    ZG.store.del(QKEY);
    if (!isOnline() || !allowed()) { if (allowed()) park(pending); return; }
    for (let i = 0; i < pending.length; i += 30) {
      const batch = pending.slice(i, i + 30), body = JSON.stringify({ ev: batch, lang: ZG.lang, tg: !!ZG.tg });
      try {
        if (hiding === true && navigator.sendBeacon && navigator.sendBeacon(ENDPOINT(), new Blob([body], { type: "text/plain" }))) continue;
        fetch(ENDPOINT(), { method: "POST", body, headers: { "content-type": "text/plain" }, keepalive: true, mode: "no-cors" }).catch(() => park(batch));
      } catch (e) { park(batch); }
    }
  }
  ZG.track = (t, props) => {
    try {
      if (!allowed()) return;
      queue.push(Object.assign({ t }, props || {}));
      clearTimeout(timer);
      timer = setTimeout(flush, 1200);
    } catch (e) {}
  };
  window.addEventListener("pagehide", () => flush(true));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(true); });
  window.addEventListener("online", () => setTimeout(flush, 800));
  setTimeout(() => { if (ZG.store.get(QKEY, []).length) flush(); }, 4000);

  /* ---------- допоміжне ---------- */
  /** Ідентифікатор гри — той самий, що в ZG.loadGame і бібліотеці: пробіли з адреси повертаємо у «+» (26.12: до цього створення й відкриття гри мали різні номери). */
  ZG.statsGid = (raw) => ZG.hash(String(raw).replace(/ /g, "+"));
  /** Лише загальні ознаки — без питань, відповідей і пояснень. */
  /* приватна колода репетитора: назву й тему на сервер не надсилаємо */
  ZG.statsMeta = (g) => (g.pv ? { pv: 1, p: (g.p || []).length, e: (g.e || []).length, r: g.r, ag: g.ag, cc: g.cc } : { t: g.t, p: (g.p || []).length, e: (g.e || []).length, r: g.r, ag: g.ag, cc: g.cc, ex: g.ex, ul: g.ul, th: g.th });
  /** true, якщо цей ідентифікатор на цьому пристрої трапився вперше (список зберігається лише локально). */
  const firstTime = (id) => { const l = ZG.store.get(SEEN, []); if (l.includes(id)) return false; l.push(id); ZG.store.set(SEEN, l.slice(-400)); return true; };
  ZG.statsMarkSeen = (id) => { firstTime(id); };

  /* ---------- маршрути: відвідування, відкриття гри, картки ---------- */
  let visited = false, lastRoute = "", openedGame = "", openedCard = false;
  const go = ZG.go;
  ZG.go = function (name, arg) {
    const r = go.apply(this, arguments);
    try {
      if (!visited && allowed()) {
        visited = true;
        let ref = "";
        try { const u = document.referrer ? new URL(document.referrer) : null; if (u && u.host !== location.host) ref = u.hostname.replace(/^www\./, ""); } catch (e) {}
        ZG.track("visit", { route: name, ref: ref || (ZG.tg ? "telegram-app" : "") });
      } else if (name !== lastRoute) ZG.track("view", { route: name });
      lastRoute = name;
      if (name === "play" && allowed()) {
        const g = ZG.loadGame();
        if (g && openedGame !== g.id) { openedGame = g.id; ZG.track("game_open", { gid: g.id, first: firstTime(g.id), game: ZG.statsMeta(g) }); }
      }
      if (name === "card" && !openedCard && allowed()) {
        const c = ZG.dec(ZG.params.get("card"));
        if (c) { openedCard = true; const gid = c.gid ? String(c.gid) : c.gl ? ZG.statsGid(c.gl) : ""; ZG.track("card_open", { gid, first: firstTime("c:" + gid + ":" + (c.ts || "")) }); }
      }
    } catch (e) {}
    return r;
  };

  /* ---------- «Поділитися»: що саме і через який канал ---------- */
  function classify(text, url) {
    let s = String(text || "") + "\n" + String(url || "");
    /* короткі посилання (?s=ID) розгортаємо в довгі, щоб зрозуміти, чим поділилися */
    s = s.replace(/https?:\/\/[^\s]+[?&]s=[0-9A-Za-z]+/g, (u) => (ZG.shortMap && ZG.shortMap[u]) || u);
    let m;
    if (/ZGP1:|[?&]ack=/.test(s)) { m = s.match(/(?:ZGP1:|[?&]ack=)([A-Za-z0-9+\-$_]+)/); const o = m && ZG.dec(m[1]); return { kind: "parent_ack", gid: o && o.gid ? String(o.gid) : "" }; }
    if ((m = s.match(/(?:ZG1:|[?&]rep=)([A-Za-z0-9+\-$_]+)/))) { const o = ZG.dec(m[1]); return { kind: "report", gid: o && o.gid ? String(o.gid) : "" }; }
    if ((m = s.match(/[?&]card=([A-Za-z0-9+\-$_]+)/))) { const o = ZG.dec(m[1]); return { kind: "parent_card", gid: o && o.gid ? String(o.gid) : "" }; }
    if ((m = s.match(/[?&]g=([A-Za-z0-9+\-$_ ]+)/))) {
      const gid = ZG.statsGid(m[1]);
      if (/[?&]c=/.test(s)) return { kind: "challenge", gid };
      return { kind: shareBox === "sh-par" ? "game_parents" : "game_link", gid };
    }
    if (/[?&]ct=[a-z0-9]/.test(s)) return { kind: "course", gid: "" };
    if (/[?&]pro=/.test(s)) return { kind: "pro_gift", gid: "" };
    if (s.includes(location.host) || (url && String(url).indexOf(ZG.base) === 0)) return { kind: "invite", gid: "" };
    return null; // копіювання промпту, CSV тощо — не рахуємо
  }
  function trackShare(text, url, ch) {
    const c = classify(text, url);
    if (c) ZG.track("share", { kind: c.kind, ch, gid: c.gid || undefined });
  }

  /* Контекст натискання: блок кнопок, з якого поділилися (sh-par — повідомлення батькам). */
  let shareBox = "";
  document.addEventListener("click", (e) => {
    const t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    const box = t.closest(".zg-share");
    shareBox = box ? box.id : "";
    const a = t.closest("a[href]");
    if (a) {
      const href = a.getAttribute("href") || "";
      let ch = "", text = "", url = "";
      try {
        if (href.indexOf("https://wa.me/") === 0) { ch = "whatsapp"; text = new URL(href).searchParams.get("text") || ""; }
        else if (href.indexOf("https://t.me/share/") === 0) { const u = new URL(href); ch = "telegram"; text = u.searchParams.get("text") || ""; url = u.searchParams.get("url") || ""; }
        else if (href.indexOf("viber://") === 0) { ch = "viber"; text = decodeURIComponent((href.split("text=")[1] || "").split("&")[0]); }
      } catch (err) {}
      if (ch) trackShare(text, url, ch);
    }
    const qr = t.closest("#cr-qrbtn");
    if (qr) { const play = ZG.$("#cr-play"); if (play) trackShare("", play.getAttribute("href"), "qr"); }
  }, true);

  let sharing = false;
  const share = ZG.share, copy = ZG.copy;
  ZG.share = async function (text, url, files) {
    const ch = ZG.tg && !files ? "telegram" : navigator.share ? "native" : "copy";
    try { trackShare(text, url, ch); } catch (e) {}
    sharing = true;
    try { return await share.apply(this, arguments); } finally { sharing = false; shareBox = ""; }
  };
  ZG.copy = function (text) {
    if (!sharing) { try { trackShare(text, "", "copy"); } catch (e) {} }
    return copy.apply(this, arguments);
  };

  /* ---------- Pro ---------- */
  const startTrial = ZG.pro.startTrial, activate = ZG.pro.activate;
  /* 20.12.2026: обидва тепер асинхронні (сервер) — рахуємо лише успіх */
  ZG.pro.startTrial = function () { return Promise.resolve(startTrial.apply(this, arguments)).then((r) => { if (r && r.ok && !r.already) ZG.track("pro_trial"); return r; }); };
  ZG.pro.activate = function () { return Promise.resolve(activate.apply(this, arguments)).then((r) => { if (r && r.ok) ZG.track("pro_activate"); return r; }); };
})();
