/* Зграя — приватні колоди репетитора (20.12.2026).
   Колоду шифрують кодом, який репетитор дає своїм учням. У посиланні замість гри лежить «P.<шифр>»
   (параметр g, тож короткі посилання сервера працюють без змін). Без коду гру не відкрити й не прочитати:
   ні в посиланні, ні на сервері коротких посилань. Шифр: PBKDF2-SHA-256 (150 000 ітерацій) → AES-GCM-256.
   Код, яким учень уже відкрив колоду, пам'ятаємо на цьому пристрої (zg2:pcodes), щоб не питати щоразу. */
(function () {
  "use strict";
  const ZG = window.ZG;
  if (!ZG) return;
  const E = ZG.esc;
  const PREF = "P.";
  const ITER = 150000;
  const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; /* без 0/O та 1/I/l — щоб не плутали, переписуючи код */
  const KEY = "zg2:pcodes";

  const b64u = (u8) => { let s = ""; u8.forEach((b) => { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  const unb64u = (s) => { const t = atob(String(s).replace(/-/g, "+").replace(/_/g, "/")); const u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
  const norm = (code) => String(code || "").toUpperCase().replace(/[\s\-_.]/g, "").slice(0, 16);
  const ok = () => !!(window.crypto && crypto.subtle && window.TextEncoder);

  async function keyFor(code, salt) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(norm(code)), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: ITER, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }

  const priv = {
    /** Розшифровані колоди цього відкриття сторінки: токен → raw. */
    mem: {},
    supported: ok,
    norm,
    /** Чи це приватна колода (зашифрований параметр g). */
    is: (g) => typeof g === "string" && g.indexOf(PREF) === 0 && /^P\.[A-Za-z0-9_-]{30,}$/.test(g),
    /** Код із 6 символів для учнів. */
    genCode() { const r = new Uint8Array(6); crypto.getRandomValues(r); return Array.from(r, (x) => ABC[x % ABC.length]).join(""); },
    validCode: (code) => norm(code).length >= 4,
    /** raw (стиснена гра) + код → «P.<сіль|iv|шифр>». */
    async lock(raw, code) {
      const salt = crypto.getRandomValues(new Uint8Array(8)), iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyFor(code, salt), new TextEncoder().encode(raw)));
      const out = new Uint8Array(20 + ct.length); out.set(salt, 0); out.set(iv, 8); out.set(ct, 20);
      const tok = PREF + b64u(out);
      priv.mem[tok] = raw; priv.remember(tok, code);
      return tok;
    },
    /** Токен + код → raw або null (неправильний код чи пошкоджене посилання). */
    async unlock(tok, code) {
      if (!priv.is(tok) || !priv.validCode(code) || !ok()) return null;
      try {
        const d = unb64u(tok.slice(PREF.length));
        if (d.length < 40) return null;
        const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: d.slice(8, 20) }, await keyFor(code, d.slice(0, 8)), d.slice(20));
        const raw = new TextDecoder().decode(pt);
        if (!ZG.dec(raw)) return null;
        priv.mem[tok] = raw; priv.remember(tok, code);
        return raw;
      } catch (e) { return null; }
    },
    remember(tok, code) { const m = ZG.store.get(KEY, {}) || {}; const k = ZG.hash(tok); delete m[k]; m[k] = norm(code); const ks = Object.keys(m); ks.slice(0, Math.max(0, ks.length - 80)).forEach((x) => delete m[x]); ZG.store.set(KEY, m); },
    recall: (tok) => (ZG.store.get(KEY, {}) || {})[ZG.hash(tok)] || "",
    /** Що класти в параметр g для цієї гри: токен приватної колоди або звичайний raw. */
    param: (G) => (G && G.tok) || (G && G.raw) || "",

    /** Екран «Введи код» перед приватною колодою. next() — коли розшифровано. */
    async gate(tok, next) {
      const app = ZG.$("#app");
      const saved = priv.recall(tok);
      if (saved && (await priv.unlock(tok, saved))) return next();
      if (!ok()) {
        app.innerHTML = `<div class="panel s-err"><h2>${E(ZG.t("Цей браузер не відкриває приватні колоди"))}</h2><p class="mute">${E(ZG.t("Відкрий посилання в Chrome або Safari."))}</p><a class="btn" href="./">${E(ZG.t("На головну"))}</a></div>`;
        return;
      }
      ZG.setTheme(ZG.myTheme ? ZG.myTheme() : "arena");
      app.innerHTML = `<div class="panel pv-gate" data-route="pvgate">
        <div class="s-kicker">🔒 ${E(ZG.t("Колода репетитора"))}</div>
        <h2>${E(ZG.t("Введи код"))}</h2>
        <p class="mute">${E(ZG.t("Цю гру зроблено лише для учнів репетитора. Код дають разом із посиланням."))}</p>
        <form id="pv-f" class="pv-row" autocomplete="off">
          <input id="pv-code" maxlength="16" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-label="${E(ZG.t("Код"))}" placeholder="K7M2QX">
          <button class="btn" id="pv-go" type="submit">${E(ZG.t("Відкрити"))}</button>
        </form>
        <p class="bad small" id="pv-err" role="alert" hidden>${E(ZG.t("Код не підійшов. Перевір літери й цифри або спитай у репетитора."))}</p>
        <a class="btn ghost sm" href="./">${E(ZG.t("На головну"))}</a>
      </div>`;
      const inp = ZG.$("#pv-code"), btn = ZG.$("#pv-go"), err = ZG.$("#pv-err");
      if (ZG.touched) inp.focus();
      ZG.$("#pv-f").onsubmit = async (e) => {
        e.preventDefault();
        if (!priv.validCode(inp.value)) { err.hidden = false; return; }
        btn.disabled = true; err.hidden = true;
        const raw = await priv.unlock(tok, inp.value);
        btn.disabled = false;
        if (!raw) { err.hidden = false; ZG.haptic && ZG.haptic("error"); return; }
        ZG.haptic && ZG.haptic("success");
        next();
      };
    },
  };
  ZG.priv = priv;
  /** Посилання на гру з бібліотеки: для приватної колоди — зашифроване. */
  ZG.libLink = (x, extra) => ZG.link(Object.assign({ g: (x && x.pg) || (x && x.raw) || "" }, extra || {}));
})();
