/* Зграя — «Фото аркуша → гра» (вбудований AI), ТЗ claude/tz-photo-ai.md, 05.12.2026.
   Кнопка «📷 Сфотографувати аркуш» на екрані створення: до 4 фото → стиснення на пристрої (≤1600 px, JPEG 0.8, без EXIF)
   → POST ZG.API/api/ai/cards разом із запитом конструктора (той самий, що копіюють у свій AI-чат) → текст карток у поле «Матеріал».
   Будь-яка відмова (ліміт, стеля, сервер, не розпізнано, немає мережі) → запасний шлях: «Зробити у своєму AI-чаті».
   Фото нікуди не зберігаються. Вмикається прапорцем ZG.PHOTO_AI (вимкнути — false, і екран буде як раніше). */
(function () {
  "use strict";
  const ZG = window.ZG;
  ZG.PHOTO_AI = true;
  const E = (s) => ZG.esc(String(s == null ? "" : s));
  const MAX = 4, SIDE = 1600, Q = 0.8;

  const devId = () => {
    let d = ZG.store.get("zg2:dev", "");
    if (!/^[A-Za-z0-9]{8,40}$/.test(d)) {
      const a = new Uint8Array(12); crypto.getRandomValues(a);
      d = [...a].map((b) => "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"[b % 62]).join("");
      ZG.store.set("zg2:dev", d);
    }
    return d;
  };
  const isPro = () => !!(ZG.pro && ZG.pro.isPro && ZG.pro.isPro());
  /* без Pro: 3 гри з фото на пристрій за тиждень (рішення власника 24.12), рахує сервер */
  const freeN = () => 3;
  /* Pro: спільний ліміт родини на місяць (рішення власника 20.12), рахує сервер */
  const PRO_MONTH = 30;

  /* стиснення: canvas прибирає EXIF і геодані */
  const shrink = (file) => new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      const data = c.toDataURL("image/jpeg", Q);
      res({ mime: "image/jpeg", data: data.slice(data.indexOf(",") + 1) });
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("img")); };
    img.src = url;
  });

  /* вікно поверх екрана створення */
  let box = null;
  const close = () => { if (box) { box.remove(); box = null; } };
  const show = (html) => {
    close();
    box = document.createElement("div");
    box.className = "ph-ov"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
    box.innerHTML = `<div class="ph-box">${html}</div>`;
    document.body.appendChild(box);
    return box;
  };
  const toChat = () => {
    close();
    const how = ZG.$(".cr-how");
    if (how) { how.scrollIntoView({ behavior: "smooth", block: "center" }); how.classList.remove("ph-flash"); void how.offsetWidth; how.classList.add("ph-flash"); }
  };
  const MSG = {
    limit: (d) => d && d.per === "month"
      ? ZG.t("Цього місяця {0} ігор з фото для родини вже використано. Зроби гру у своєму AI-чаті — безкоштовно й без ліміту. З 1-го числа ліміт оновиться.", d.lim || PRO_MONTH)
      : d && d.per === "day" /* старий сервер (до 24.12) */
        ? ZG.t("Сьогоднішні {0} фото використано. Зроби гру у своєму AI-чаті — безкоштовно й без ліміту, або спробуй Pro.", d.lim || freeN())
        : ZG.t("{0} безкоштовні фото на цей тиждень уже використано. Нові будуть у понеділок. А поки зроби гру у своєму AI-чаті — безкоштовно й без ліміту.", (d && d.lim) || freeN()),
    budget: () => ZG.t("Зараз не вдалося — зроби гру у своєму AI-чаті. Це безкоштовно й без ліміту."),
    unavailable: () => ZG.t("Зараз не вдалося — зроби гру у своєму AI-чаті. Це безкоштовно й без ліміту."),
    offline: () => ZG.t("Немає інтернету. Зроби гру у своєму AI-чаті, коли з'явиться зв'язок, або спробуй ще раз."),
    unreadable: () => ZG.t("Не вдалося прочитати аркуш. Сфотографуй рівно, при доброму світлі, щоб текст був чіткий, — або зроби у своєму AI-чаті."),
    bot: () => ZG.t("Зараз не вдалося — зроби гру у своєму AI-чаті. Це безкоштовно й без ліміту."),
  };
  const fail = (code, d) => {
    const m = (MSG[code] || MSG.unavailable)(d);
    const b = show(`<div class="ph-ic" aria-hidden="true">📷</div><p class="ph-msg">${E(m)}</p>
      <button type="button" class="btn wide" id="ph-chat">${E(ZG.t("Зробити у своєму AI-чаті"))}</button>
      ${code === "limit" && !isPro() && !(d && d.per === "month") ? `<button type="button" class="btn ghost wide" id="ph-pro">⭐ ${E(ZG.t("Pro: {0} ігор з фото на місяць для родини", PRO_MONTH))}</button>` : ""}
      ${code === "unreadable" || code === "offline" ? `<button type="button" class="btn ghost wide" id="ph-again">${E(ZG.t("Спробувати ще раз"))}</button>` : ""}
      <button type="button" class="linkbtn ph-x" id="ph-close">${E(ZG.t("Закрити"))}</button>`);
    ZG.$("#ph-chat", b).onclick = toChat;
    ZG.$("#ph-close", b).onclick = close;
    const pro = ZG.$("#ph-pro", b); if (pro) pro.onclick = () => { close(); if (ZG.creator && ZG.creator.nav) ZG.creator.nav("pro"); else { location.hash = "#pro"; ZG.go("pro"); } }; /* зі зміною адреси, інакше «Назад» лишав на сторінці тарифів (30.12) */
    const ag = ZG.$("#ph-again", b); if (ag) ag.onclick = () => { close(); const btn = ZG.$("#cr-photo"); if (btn) btn.click(); };
  };

  async function run(files, ctx) {
    const list = [...files].filter((f) => /^image\//.test(f.type)).slice(0, MAX);
    if (!list.length) return;
    if (files.length > MAX) ZG.toast(ZG.t("Беремо перші {0} фото", MAX));
    let cancelled = false;
    const b = show(`<div class="ph-spin" aria-hidden="true"></div><p class="ph-msg"><b>${E(ZG.t("Розпізнаю аркуш…"))}</b><br><small>${E(ZG.t("Зазвичай 10–20 секунд"))}</small></p>
      <button type="button" class="linkbtn ph-x" id="ph-cancel">${E(ZG.t("Скасувати"))}</button>`);
    const ctl = new AbortController();
    ZG.$("#ph-cancel", b).onclick = () => { cancelled = true; ctl.abort(); close(); };
    let images;
    try { images = await Promise.all(list.map(shrink)); } catch (e) { if (!cancelled) fail("unreadable"); return; }
    if (cancelled) return;
    if (!navigator.onLine) { fail("offline"); return; }
    let r, data = {};
    const tmo = setTimeout(() => ctl.abort(), 45000); /* без відповіді 45 с — не крутимо індикатор вічно */
    try {
      r = await fetch(ZG.API + "/api/ai/cards", {
        method: "POST", headers: Object.assign({ "content-type": "application/json" }, ZG.pro.authHeader ? ZG.pro.authHeader() : {}), signal: ctl.signal,
        /* 20.12.2026: новий worker бере Pro для ліміту з квитка (authorization) і поле pro ігнорує; поле лишаємо для старого worker */
        body: JSON.stringify({ dev: devId(), pro: isPro(), prompt: ctx.makePrompt(), images }),
      });
      data = await r.json().catch(() => ({}));
    } catch (e) { clearTimeout(tmo); if (!cancelled) fail(navigator.onLine ? "unavailable" : "offline"); return; }
    clearTimeout(tmo);
    if (cancelled) return;
    if (!r.ok || !data.text) { fail(data.error || "unavailable", data); return; }
    close();
    const ta = ctx.ta;
    ta.value = ZG.normalizeMaterial ? ZG.normalizeMaterial(data.text) : data.text;
    ctx.fireInput();
    if (ctx.done) ctx.done(); /* картки є — відкриваємо крок «Матеріал» */
    if (ctx.wiki) setTimeout(() => ctx.wiki(), 300); /* звірка з Вікіпедією — у фоні */
    ZG.toast(typeof data.left !== "number" ? ZG.t("Готово! Перевір картки.")
      : data.per === "month" ? ZG.t("Готово! Перевір картки. Цього місяця родині ще ігор з фото: {0}", data.left)
      : data.per === "day" ? ZG.t("Готово! Перевір картки. Сьогодні ще фото: {0}", data.left)
      : ZG.t("Готово! Перевір картки. Цього тижня ще фото: {0}", data.left));
    setTimeout(() => { const p = ZG.$("#cr-preview") || ta; p.scrollIntoView({ behavior: "smooth", block: "center" }); }, 250);
  }

  /* HTML блоку для екрана створення (вставляє creator.js перед кроками «свій AI-чат») */
  ZG.photoAI = {
    html: () => `<div class="cr-photo">
        <div class="cr-phrow">
          <button type="button" class="btn mk-main cr-phbtn" id="cr-photo"><span aria-hidden="true">📷</span> ${E(ZG.t("Камера"))}</button>
          <button type="button" class="btn ghost cr-phbtn" id="cr-gal"><span aria-hidden="true">🖼️</span> ${E(ZG.t("З галереї"))}</button>
        </div>
        <input type="file" id="cr-phcam" accept="image/*" capture="environment" hidden>
        <input type="file" id="cr-phin" accept="image/*" multiple hidden>
        <small class="mute">${E((isPro() ? ZG.t("До {0} фото. Фотографуй лише аркуш — без облич і прізвищ. З Pro — {1} ігор з фото на місяць на всю родину.", MAX, PRO_MONTH) : ZG.t("До {0} фото. Фотографуй лише аркуш — без облич і прізвищ. Безкоштовно {1} фото на тиждень.", MAX, freeN())))}</small>
      </div>
      <p class="cr-or">${E(ZG.t("або у своєму AI-чаті — безкоштовно й без ліміту:"))}</p>`,
    bind: (ctx) => {
      /* 20.12: «Камера» відкриває камеру телефона одразу (capture), «З галереї» — вибір кількох готових фото */
      const btn = ZG.$("#cr-photo"), cam = ZG.$("#cr-phcam"), gal = ZG.$("#cr-gal"), inp = ZG.$("#cr-phin");
      if (!btn || !inp) return;
      if (cam) { btn.onclick = () => { cam.value = ""; cam.click(); }; cam.onchange = () => { if (cam.files && cam.files.length) run(cam.files, ctx); }; }
      else btn.onclick = () => { inp.value = ""; inp.click(); };
      if (gal) gal.onclick = () => { inp.value = ""; inp.click(); };
      inp.onchange = () => { if (inp.files && inp.files.length) run(inp.files, ctx); };
    },
  };
})();
