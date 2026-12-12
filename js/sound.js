/* Зграя 2 — звуки подій (ZG.sound).
   Синтез через Web Audio (короткі м'які сигнали, стиль залежить від теми body[data-theme]).
   Власна озвучка: лише АУДІОФАЙЛИ (mp3/wav/ogg/m4a, до 1 МБ) у IndexedDB цього пристрою.
   Жодного виконання коду від користувача чи AI. Налаштування: ZG.store "zg2:sound" = {enabled, volume}. */
(function () {
  "use strict";
  const ZG = (window.ZG = window.ZG || {});
  if (!ZG.t) ZG.t = function (s) { return s; };
  const esc = (s) => (ZG.esc ? ZG.esc(s) : String(s));
  const store = ZG.store || { get: (k, d) => d, set() {} };

  const EVENTS = ["answer_correct", "streak_milestone", "answer_wrong", "life_lost", "srs_mastered", "level_up", "league_up",
    "boss_phase_clear", "boss_defeated", "speedrun_pb", "equation_balanced", "challenge_sent", "challenge_won",
    "test_complete_high", "test_complete_retry", "ui_click", "data_wiped"];
  /* Якщо для події немає власного файлу — беремо файл споріднёної події (як у списку UI). */
  const CUSTOM_FALLBACK = { league_up: "level_up", srs_mastered: "level_up", speedrun_pb: "level_up", life_lost: "answer_wrong",
    challenge_won: "boss_defeated", boss_phase_clear: "streak_milestone", equation_balanced: "answer_correct" };
  const COOLDOWN = { ui_click: 70, answer_correct: 80, answer_wrong: 150, default: 140 };
  const MAX_BYTES = 1024 * 1024;
  const EXT = ["mp3", "wav", "ogg", "oga", "m4a"];
  const MIME = /^audio\/(mpeg|mp3|wav|x-wav|wave|vnd\.wave|ogg|mp4|x-m4a|m4a|aac)$/i;

  /* ---------- налаштування ---------- */
  const S = (function () {
    const s = store.get("zg2:sound", {}) || {};
    const v = typeof s.volume === "number" && isFinite(s.volume) ? Math.max(0, Math.min(1, s.volume)) : 0.6;
    return { enabled: s.enabled !== false, volume: v };
  })();
  const persist = () => store.set("zg2:sound", { enabled: S.enabled, volume: S.volume });

  /* ---------- AudioContext ---------- */
  let ctx = null, master = null;
  function ensure() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      try { ctx = new C(); } catch (e) { return null; }
      try {
        master = ctx.createGain();
        master.gain.value = S.volume;
        let out = master;
        if (ctx.createDynamicsCompressor) { const cmp = ctx.createDynamicsCompressor(); cmp.threshold.value = -14; cmp.ratio.value = 6; master.connect(cmp); out = cmp; }
        out.connect(ctx.destination);
      } catch (e) { master = null; }
    }
    return ctx;
  }
  function unlock() {
    const c = ensure();
    if (!c) return;
    if (c.state === "suspended") { try { const p = c.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
    /* iOS Safari: «порожній» буфер у межах жесту остаточно розблоковує звук */
    if (!unlock.done) {
      try { const b = c.createBuffer(1, 1, 22050), src = c.createBufferSource(); src.buffer = b; src.connect(c.destination); src.start(0); unlock.done = true; } catch (e) {}
    }
    if (c.state === "running") detach();
  }
  const GEST = ["pointerdown", "keydown", "touchend", "mousedown"];
  function detach() { GEST.forEach((t) => document.removeEventListener(t, unlock, true)); }
  GEST.forEach((t) => document.addEventListener(t, unlock, true));

  /* ---------- стиль звуку за темою ---------- */
  function flavor() {
    const th = (document.body && document.body.dataset.theme) || "arena";
    switch (th) {
      case "arena": return { type: "square", lvl: 0.42, filt: 2600, det: 6 };
      case "cyber": return { type: "sawtooth", lvl: 0.4, filt: 2300, det: 9 };
      case "pixel": case "blocks": case "dos": return { type: "square", lvl: 0.4, filt: 0, chip: true };
      case "fantasy": return { type: "triangle", lvl: 0.9, part: 2.76, pLvl: 0.28, long: 1.5 };
      case "space": return { type: "sine", lvl: 1, det: 7, echo: true, long: 1.2 };
      case "anime": case "kids": return { type: "sine", lvl: 1, part: 2, pLvl: 0.18, att: 0.012 };
      default: return { type: "triangle", lvl: 0.95, bend: true }; // racing, royale, brawl, field
    }
  }
  const hz = (semi) => 523.25 * Math.pow(2, semi / 12);

  function voice(f, at, dur, g, fl, o) {
    o = o || {};
    const c = ctx, t = c.currentTime + 0.01 + at;
    const out = c.createGain();
    let dest = master || c.destination;
    if (fl.filt || o.filt) {
      const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = o.filt || fl.filt; lp.Q.value = 0.6;
      lp.connect(dest); dest = lp;
    }
    out.connect(dest);
    const peak = Math.max(0.0002, g * (o.lvl != null ? o.lvl : fl.lvl));
    const att = fl.att || 0.006;
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(peak, t + att);
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const osc = (type, freq, gain, detune) => {
      const x = c.createOscillator(), xg = c.createGain();
      x.type = type; x.frequency.setValueAtTime(freq, t);
      if (detune) x.detune.value = detune;
      if (fl.bend && !o.noBend) { x.frequency.setValueAtTime(freq * 1.5, t); x.frequency.exponentialRampToValueAtTime(freq, t + 0.035); }
      if (o.slide) x.frequency.exponentialRampToValueAtTime(freq * o.slide, t + dur * 0.9);
      xg.gain.value = gain; x.connect(xg); xg.connect(out);
      x.start(t); x.stop(t + dur + 0.03);
    };
    const type = o.type || fl.type;
    osc(type, f, 1, 0);
    if (fl.det) osc(type, f, 0.5, fl.det);
    if (fl.part && !o.noPart) osc("sine", f * fl.part, fl.pLvl, 0);
    if (fl.echo && !o.noEcho) voice(f, at + 0.11, dur, g * 0.32, Object.assign({}, fl, { echo: false }), o);
  }

  /* Рецепти: [півтон, старт(с), тривалість(с), гучність]; база — C5. Усе до ~0.8 с. */
  function recipe(ev, meta) {
    const m = meta || {};
    switch (ev) {
      case "answer_correct": { const s = Math.min(12, Math.max(0, (m.streak || 1) - 1)); return { n: [[0 + s, 0, 0.1, 0.2], [4 + s, 0.06, 0.15, 0.2]] }; }
      case "streak_milestone": { const s = (m.streak || 3) >= 10 ? 5 : (m.streak || 3) >= 5 ? 2 : 0; return { n: [0, 4, 7, 12].map((x, i) => [x + s, i * 0.06, 0.13, 0.2]) }; }
      case "answer_wrong": return { low: true, n: [[-9, 0, 0.16, 0.16], [-13, 0.1, 0.22, 0.14]] };
      case "life_lost": return { low: true, n: [[-7, 0, 0.14, 0.16], [-10, 0.11, 0.14, 0.15], [-15, 0.22, 0.3, 0.14, { slide: 0.85 }]] };
      case "srs_mastered": return { n: [12, 16, 19, 24].map((x, i) => [x, i * 0.045, 0.12, 0.13]) };
      case "level_up": return { n: [[0, 0, 0.16, 0.2], [4, 0.08, 0.16, 0.2], [7, 0.16, 0.16, 0.2], [12, 0.24, 0.35, 0.22]] };
      case "league_up": return { n: [[0, 0, 0.14, 0.2], [4, 0.07, 0.14, 0.2], [7, 0.14, 0.14, 0.2], [12, 0.21, 0.14, 0.2], [16, 0.3, 0.42, 0.17], [19, 0.3, 0.42, 0.13], [24, 0.3, 0.42, 0.11]] };
      case "boss_phase_clear": return { n: [[-5, 0, 0.1, 0.22], [0, 0.07, 0.1, 0.22], [7, 0.14, 0.2, 0.22]] };
      case "boss_defeated": return { n: [[0, 0, 0.12, 0.2], [4, 0.08, 0.12, 0.2], [7, 0.16, 0.12, 0.2], [12, 0.24, 0.5, 0.2], [16, 0.24, 0.5, 0.15], [19, 0.24, 0.5, 0.12]] };
      case "speedrun_pb": return { n: [0, 2, 4, 7, 9, 12].map((x, i) => [x, i * 0.045, 0.1, 0.18]).concat([[19, 0.29, 0.3, 0.15]]) };
      case "equation_balanced": return { n: [[7, 0, 0.08, 0.18], [12, 0.06, 0.08, 0.18], [19, 0.12, 0.22, 0.14]] };
      case "challenge_sent": return { n: [[0, 0, 0.28, 0.14, { slide: 2, noBend: true }], [12, 0.22, 0.12, 0.14]] };
      case "challenge_won": return { n: [[0, 0, 0.12, 0.2], [7, 0.08, 0.12, 0.2], [12, 0.16, 0.12, 0.2], [16, 0.24, 0.12, 0.2], [19, 0.32, 0.4, 0.2]] };
      case "test_complete_high": return { n: [[0, 0, 0.15, 0.2], [4, 0.09, 0.15, 0.2], [7, 0.18, 0.15, 0.2], [12, 0.27, 0.45, 0.2], [16, 0.27, 0.45, 0.13]] };
      case "test_complete_retry": return { n: [[7, 0, 0.15, 0.15, { type: "triangle" }], [5, 0.11, 0.15, 0.15, { type: "triangle" }], [9, 0.24, 0.3, 0.15, { type: "triangle" }]] };
      case "ui_click": return { n: [[12, 0, 0.05, 0.07, { noEcho: true, noPart: true }]] };
      case "data_wiped": return { low: true, n: [[0, 0, 0.45, 0.12, { slide: 0.5, type: "sine", noBend: true }]] };
    }
    return null;
  }
  function synth(ev, meta) {
    const r = recipe(ev, meta);
    if (!r || !ctx) return;
    const fl = flavor();
    const longMul = fl.long || 1;
    r.n.forEach((x) => {
      const o = Object.assign({}, x[4] || {});
      if (r.low) { o.filt = o.filt || 1400; if (fl.type === "square" || fl.type === "sawtooth") o.lvl = fl.lvl * 0.8; }
      voice(hz(x[0]), x[1] * (fl.chip ? 0.85 : 1), Math.min(0.8, x[2] * (r.low ? 1 : longMul)), x[3], fl, o);
    });
  }

  /* ---------- власна озвучка (IndexedDB) ---------- */
  const CUSTOM = {};                     // ev -> {name,size,type,ab,buf}
  let idbOK = !!window.indexedDB, dbP = null;
  function db() {
    if (dbP) return dbP;
    dbP = new Promise((res, rej) => {
      try {
        if (!window.indexedDB) return rej(new Error("no idb"));
        const r = indexedDB.open("zg2-sound", 1);
        r.onupgradeneeded = () => { try { r.result.createObjectStore("custom", { keyPath: "ev" }); } catch (e) {} };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error || new Error("idb"));
        r.onblocked = () => rej(new Error("blocked"));
      } catch (e) { rej(e); }
    });
    dbP.catch(() => { idbOK = false; });
    return dbP;
  }
  function tx(mode, fn) {
    return db().then((d) => new Promise((res, rej) => {
      let out;
      try {
        const t = d.transaction("custom", mode), os = t.objectStore("custom");
        out = fn(os);
        t.oncomplete = () => res(out && "result" in out ? out.result : undefined);
        t.onerror = () => rej(t.error || new Error("tx"));
        t.onabort = () => rej(t.error || new Error("abort"));
      } catch (e) { rej(e); }
    }));
  }
  const ready = tx("readonly", (os) => os.getAll()).then((rows) => {
    (rows || []).forEach((x) => { if (x && EVENTS.includes(x.ev) && x.ab) CUSTOM[x.ev] = { name: x.name || "", size: x.size || 0, type: x.type || "", ab: x.ab, buf: null }; });
    syncUI();
  }).catch(() => { idbOK = false; syncUI(); });

  function readFile(file) {
    if (file.arrayBuffer) return file.arrayBuffer();
    return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsArrayBuffer(file); });
  }
  function decode(ab) {
    return new Promise((res, rej) => {
      if (!ensure()) return rej(new Error("no ctx"));
      try { const p = ctx.decodeAudioData(ab.slice(0), res, rej); if (p && p.then) p.then(res, rej); } catch (e) { rej(e); }
    });
  }
  /** Зберігає файл для події. Повертає Promise<{ok, err}>; err: "type" | "size" | "decode" | "storage". */
  function saveCustom(ev, file) {
    if (!EVENTS.includes(ev) || !file) return Promise.resolve({ ok: false, err: "type" });
    const ext = String(file.name || "").split(".").pop().toLowerCase();
    if (!(EXT.includes(ext) || MIME.test(file.type || ""))) return Promise.resolve({ ok: false, err: "type" });
    if (file.size > MAX_BYTES) return Promise.resolve({ ok: false, err: "size" });
    if (!idbOK) return Promise.resolve({ ok: false, err: "storage" });
    let ab;
    return readFile(file).then((x) => {
      ab = x;
      if (!ensure()) return null;
      return decode(ab).catch(() => { throw { err: "decode" }; });
    }).then((buf) => {
      const rec = { ev, ab, name: String(file.name || "").slice(0, 80), size: file.size, type: file.type || "", ts: Date.now() };
      return tx("readwrite", (os) => os.put(rec)).then(() => {
        CUSTOM[ev] = { name: rec.name, size: rec.size, type: rec.type, ab, buf: buf || null };
        syncUI();
        return { ok: true };
      }, () => ({ ok: false, err: "storage" }));
    }).catch((e) => ({ ok: false, err: (e && e.err) || "storage" }));
  }
  function removeCustom(ev) {
    delete CUSTOM[ev]; syncUI();
    return tx("readwrite", (os) => os.delete(ev)).then(() => true, () => false);
  }
  function clearCustom() {
    Object.keys(CUSTOM).forEach((k) => delete CUSTOM[k]); syncUI();
    return tx("readwrite", (os) => os.clear()).then(() => true, () => false);
  }
  function customFor(ev) { return CUSTOM[ev] || (CUSTOM_FALLBACK[ev] && CUSTOM[CUSTOM_FALLBACK[ev]]) || null; }
  function playCustom(c) {
    const go = (buf) => {
      try {
        const src = ctx.createBufferSource(); src.buffer = buf; src.connect(master || ctx.destination);
        src.start(0); src.stop(ctx.currentTime + Math.min(buf.duration, 4));
      } catch (e) {}
    };
    if (c.buf) return go(c.buf);
    decode(c.ab).then((b) => { c.buf = b; go(b); }, () => {
      /* запасний шлях: HTML Audio (на iOS гучність задає система) */
      try { const url = URL.createObjectURL(new Blob([c.ab], { type: c.type || "audio/mpeg" })); const a = new Audio(url); a.volume = S.volume; a.onended = () => URL.revokeObjectURL(url); a.play().catch(() => {}); } catch (e) {}
    });
  }

  /* ---------- відтворення ---------- */
  const last = {};
  function play(ev, meta) {
    if (!S.enabled || S.volume <= 0 || EVENTS.indexOf(ev) < 0) return false;
    const now = Date.now(), cd = COOLDOWN[ev] || COOLDOWN.default;
    if (last[ev] && now - last[ev] < cd) return false;
    last[ev] = now;
    const c = ensure();
    if (!c) return false;
    const run = () => { const cu = customFor(ev); if (cu) playCustom(cu); else synth(ev, meta); };
    if (c.state === "running") { run(); return true; }
    /* ще не розблоковано: пробуємо відновити і граємо, лише якщо встигли (без запізнілих «пачок») */
    try { const p = c.resume(); if (p && p.then) p.then(() => { if (Date.now() - now < 300) run(); }, () => {}); } catch (e) {}
    return false;
  }
  /** Прослухати подію навіть під час кулдауну (для кнопки ▶). */
  function preview(ev) { delete last[ev]; unlock(); return play(ev, { streak: 4, preview: true }); }

  function setEnabled(b) { S.enabled = !!b; persist(); syncUI(); if (S.enabled) { unlock(); preview("ui_click"); } }
  function setVolume(v) {
    v = Math.max(0, Math.min(1, +v || 0)); S.volume = v; persist();
    if (master && ctx) { try { master.gain.setTargetAtTime(v, ctx.currentTime, 0.02); } catch (e) { master.gain.value = v; } }
    syncUI(true);
  }
  const label = () => (S.enabled ? ZG.t("Звук: увімк.") : ZG.t("Звук: вимк."));

  /* ---------- синхронізація всіх перемикачів на сторінці ---------- */
  function syncUI(volOnly) {
    if (!document.querySelectorAll) return;
    document.querySelectorAll("[data-snd-vol]").forEach((r) => { if (document.activeElement !== r) r.value = Math.round(S.volume * 100); r.style.setProperty("--v", Math.round(S.volume * 100) + "%"); });
    if (volOnly) return;
    document.querySelectorAll("[data-snd-tg]").forEach((b) => { b.textContent = label(); b.setAttribute("aria-pressed", String(S.enabled)); b.classList.toggle("off", !S.enabled); });
    document.querySelectorAll(".snd").forEach((el) => { el.classList.toggle("muted", !S.enabled); if (el._sndDraw) el._sndDraw(); });
  }
  document.addEventListener("click", (e) => {
    const b = e.target && e.target.closest && e.target.closest("[data-snd-tg]");
    if (b) { e.preventDefault(); setEnabled(!S.enabled); }
  });

  /* ---------- UI налаштувань ---------- */
  function mainEvents() {
    return [
      ["answer_correct", ZG.t("Правильна відповідь")],
      ["streak_milestone", ZG.t("Серія")],
      ["answer_wrong", ZG.t("Помилка")],
      ["level_up", ZG.t("Новий рівень / ліга")],
      ["boss_defeated", ZG.t("Бос переможений")],
      ["test_complete_high", ZG.t("Тест: добрий результат")],
      ["test_complete_retry", ZG.t("Тест: реванш")],
      ["ui_click", ZG.t("Клік")],
    ];
  }
  function moods() {
    return [["neon", ZG.t("Неонова аркада")], ["chip", ZG.t("Ретро 8-біт")], ["bell", ZG.t("Казкове фентезі")], ["space", ZG.t("Космос")],
      ["soft", ZG.t("Мультяшне й веселе")], ["punch", ZG.t("Спортивне, енергійне")], ["calm", ZG.t("Спокійне, тихе")]];
  }
  function moodForTheme() {
    const th = (document.body && document.body.dataset.theme) || "arena";
    return { arena: "neon", cyber: "neon", pixel: "chip", blocks: "chip", dos: "chip", fantasy: "bell", space: "space", anime: "soft", kids: "soft" }[th] || "punch";
  }
  function aiPrompt(moodName) {
    const desc = {
      answer_correct: ZG.t("короткий приємний сигнал успіху"),
      streak_milestone: ZG.t("звук, що піднімається, — серія правильних відповідей"),
      answer_wrong: ZG.t("м'який приглушений сигнал, без різкого шуму"),
      level_up: ZG.t("короткий святковий акорд — новий рівень або ліга"),
      boss_defeated: ZG.t("маленька переможна фанфара"),
      test_complete_high: ZG.t("тест завершено з добрим результатом"),
      test_complete_retry: ZG.t("тест завершено — підбадьорливий звук «спробуй ще»"),
      ui_click: ZG.t("дуже тихий короткий клік кнопки"),
    };
    const lines = [
      ZG.t("Допоможи підібрати короткі звукові ефекти для навчальної гри «Зграя» (для дітей і підлітків)."),
      ZG.t("Настрій: {0}.", moodName),
      ZG.t("Потрібні звуки для таких подій:"),
    ];
    mainEvents().forEach((x, i) => lines.push((i + 1) + ") " + x[0] + " — " + x[1] + ": " + desc[x[0]]));
    lines.push(ZG.t("Вимоги: кожен звук 0,1–0,8 секунди, тихий і приємний, без крику й різкого шуму; формат mp3, wav, ogg або m4a; файл до 1 МБ."));
    lines.push(ZG.t("Якщо можеш створити аудіофайли — створи їх і назви за подіями (наприклад, answer_correct.mp3)."));
    lines.push(ZG.t("Якщо не можеш — порадь безкоштовні бібліотеки звуків з ліцензією, що дозволяє використання (наприклад, CC0), і для кожної події опиши, який звук шукати та за якими словами."));
    lines.push(ZG.t("Не надсилай програмний код — у грі можна завантажити лише аудіофайли."));
    return lines.join("\n");
  }
  const fmtKB = (n) => (n >= 1024 * 100 ? (n / 1048576).toFixed(1) + " " + ZG.t("МБ") : Math.max(1, Math.round(n / 1024)) + " " + ZG.t("КБ"));

  /** opts.noCustom — без «Власної озвучки» (профіль); opts.customOnly — лише «Власна озвучка», розгорнута (розширені налаштування). */
  function settingsUI(el, opts) {
    if (!el) return;
    opts = opts || {};
    const mood0 = moodForTheme();
    el.innerHTML = `<div class="snd${S.enabled ? "" : " muted"}">
      <div class="snd-row">
        <button type="button" class="btn ghost sm snd-tg" data-snd-tg aria-pressed="${S.enabled}">${esc(label())}</button>
        <label class="snd-vol"><span>${esc(ZG.t("Гучність"))}</span>
          <input type="range" min="0" max="100" step="5" data-snd-vol value="${Math.round(S.volume * 100)}" aria-label="${esc(ZG.t("Гучність"))}"></label>
      </div>
      <details class="snd-custom"><summary><span>${esc(ZG.t("Власна озвучка"))}</span><span class="snd-hint" aria-hidden="true">${esc(ZG.t("Цікаво? Натисни!"))}</span></summary>
        <p class="snd-note">${esc(ZG.t("Постав свої короткі звуки: mp3, wav, ogg або m4a, до 1 МБ (краще до 1 секунди). Файли зберігаються лише на цьому пристрої."))}</p>
        <p class="snd-note bad snd-noidb" hidden>${esc(ZG.t("У цьому режимі браузера (наприклад, приватному) власні звуки зберегти не вийде. Стандартні звуки працюють."))}</p>
        <div class="snd-list"></div>
        <div class="row snd-all">
          <button type="button" class="btn ghost sm" data-snd-resetall>${esc(ZG.t("Скинути все на стандартну"))}</button>
        </div>
        <div class="snd-ai">
          <label class="f" for="snd-mood">${esc(ZG.t("Настрій для промпту"))}</label>
          <select id="snd-mood">${moods().map((m) => `<option value="${m[0]}"${m[0] === mood0 ? " selected" : ""}>${esc(m[1])}</option>`).join("")}</select>
          <button type="button" class="btn alt sm snd-aibtn" data-snd-ai>${esc(ZG.t("Промпт для AI"))}</button>
          <p class="snd-note">${esc(ZG.t("Чесно: більшість AI-чатів не вміють самі створювати аудіофайли. Вони порадять безкоштовні бібліотеки звуків або опишуть, що шукати. Потім завантаж файли сюди."))}</p>
          <textarea class="snd-prompt" readonly hidden aria-label="${esc(ZG.t("Промпт для AI"))}"></textarea>
        </div>
      </details>
    </div>`;
    const root = el.querySelector(".snd");
    const list = el.querySelector(".snd-list");
    if (opts.noCustom) el.querySelector(".snd-custom").style.display = "none";
    if (opts.customOnly) { el.querySelector(".snd-row").style.display = "none"; root.classList.add("snd-only"); }
    const draw = () => {
      el.querySelector(".snd-noidb").hidden = idbOK;
      list.innerHTML = mainEvents().map(([ev, name]) => {
        const c = CUSTOM[ev];
        return `<div class="snd-item" data-ev="${ev}">
          <div class="snd-name"><b>${esc(name)}</b><small>${c ? esc(c.name) + " · " + esc(fmtKB(c.size)) : esc(ZG.t("стандартний"))}</small></div>
          <div class="snd-btns">
            <button type="button" class="btn ghost sm snd-play" data-snd-prev="${ev}" aria-label="${esc(ZG.t("Прослухати: {0}", name))}">▶</button>
            <label class="btn ghost sm snd-up${idbOK ? "" : " dis"}">${esc(ZG.t("Завантажити файл"))}<input type="file" accept="audio/*,.mp3,.wav,.ogg,.m4a" data-snd-file="${ev}"${idbOK ? "" : " disabled"}></label>
            ${c ? `<button type="button" class="btn ghost sm" data-snd-reset="${ev}">${esc(ZG.t("Скинути"))}</button>` : ""}
          </div></div>`;
      }).join("");
      el.querySelector("[data-snd-resetall]").disabled = !Object.keys(CUSTOM).length;
    };
    root._sndDraw = draw;
    draw();
    const vol = el.querySelector("[data-snd-vol]");
    vol.style.setProperty("--v", Math.round(S.volume * 100) + "%");
    vol.oninput = () => setVolume(vol.value / 100);
    vol.onchange = () => { setVolume(vol.value / 100); preview("answer_correct"); };
    list.addEventListener("click", (e) => {
      const p = e.target.closest("[data-snd-prev]");
      if (p) {
        if (!S.enabled) { ZG.toast && ZG.toast(ZG.t("Звук вимкнено")); return; }
        preview(p.dataset.sndPrev); return;
      }
      const r = e.target.closest("[data-snd-reset]");
      if (r) { removeCustom(r.dataset.sndReset).then(() => ZG.toast && ZG.toast(ZG.t("Повернули стандартний звук"))); }
    });
    list.addEventListener("change", (e) => {
      const inp = e.target.closest("[data-snd-file]");
      if (!inp || !inp.files || !inp.files[0]) return;
      const ev = inp.dataset.sndFile, f = inp.files[0];
      unlock();
      saveCustom(ev, f).then((r) => {
        inp.value = "";
        if (!ZG.toast) return;
        if (r.ok) { ZG.toast(ZG.t("Звук збережено")); preview(ev); }
        else if (r.err === "size") ZG.toast(ZG.t("Файл завеликий: до 1 МБ"), true);
        else if (r.err === "type") ZG.toast(ZG.t("Потрібен аудіофайл: mp3, wav, ogg або m4a"), true);
        else if (r.err === "decode") ZG.toast(ZG.t("Цей файл не вдалося відтворити"), true);
        else ZG.toast(ZG.t("Не вдалося зберегти на цьому пристрої"), true);
      });
    });
    el.querySelector("[data-snd-resetall]").onclick = () => clearCustom().then(() => ZG.toast && ZG.toast(ZG.t("Усі звуки — стандартні")));
    el.querySelector("[data-snd-ai]").onclick = () => {
      const sel = el.querySelector("#snd-mood");
      const m = moods().find((x) => x[0] === sel.value) || moods()[0];
      const txt = aiPrompt(m[1]);
      const ta = el.querySelector(".snd-prompt");
      ta.value = txt; ta.hidden = false;
      if (ZG.copy) ZG.copy(txt);
    };
    ready.then(draw, draw);
  }

  /* ---------- фоновий ритм під час питання ----------
     Тихий синтезований біт (~88 уд/хв): м'яка «бочка», шелест хай-хету й бас по колу Am–F–C–G.
     Без файлів, через той самий master (гучність і «Звук: вимк.» діють). Вимикається окремо: zg2:rhythm = 0. */
  const R = { on: store.get("zg2:rhythm", 1) !== 0, g: null, timer: null, next: 0, step: 0, duck: false, noise: null };
  const BPM = 88, EIGHTH = 60 / BPM / 2, BASS = [110, 87.31, 130.81, 98];
  function rNoise(c) {
    if (R.noise) return R.noise;
    const b = c.createBuffer(1, Math.floor(c.sampleRate * 0.05), c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return (R.noise = b);
  }
  function rNote(c, t, f, type, len, gain, f2, lp) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    let node = o;
    if (lp) { const fl = c.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = lp; o.connect(fl); node = fl; }
    node.connect(g); g.connect(R.g); o.start(t); o.stop(t + len + 0.02);
  }
  function rHat(c, t, gain) {
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = rNoise(c); f.type = "highpass"; f.frequency.value = 7000;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    s.connect(f); f.connect(g); g.connect(R.g); s.start(t); s.stop(t + 0.05);
  }
  function rSchedule() {
    const c = ctx; if (!c || !R.g) return;
    while (R.next < c.currentTime + 0.12) {
      const t = R.next, st = R.step % 32, beat = st % 8;
      if (beat === 0 || beat === 4) rNote(c, t, 120, "sine", 0.18, 0.5, 45);
      rHat(c, t, beat % 2 ? 0.05 : 0.09);
      if (beat === 0) rNote(c, t, BASS[Math.floor(st / 8)], "triangle", EIGHTH * 3, 0.22, 0, 700);
      if (beat === 6) rNote(c, t, BASS[Math.floor(st / 8)] * 1.5, "triangle", EIGHTH * 1.5, 0.12, 0, 900);
      R.next += EIGHTH; R.step++;
    }
  }
  const LEVEL = 0.32;
  function rStart() {
    if (!R.on || !S.enabled || document.hidden) return;
    const c = ensure(); if (!c || !master || c.state !== "running") return;
    if (R.timer) return;
    R.g = c.createGain(); R.g.gain.setValueAtTime(0.0001, c.currentTime); R.g.gain.exponentialRampToValueAtTime(R.duck ? LEVEL * 0.35 : LEVEL, c.currentTime + 0.4); R.g.connect(master);
    R.next = c.currentTime + 0.05; R.step = 0;
    rSchedule(); R.timer = setInterval(rSchedule, 40);
  }
  function rStop() {
    if (R.timer) { clearInterval(R.timer); R.timer = null; }
    const g = R.g; R.g = null;
    if (g && ctx) { try { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25); setTimeout(() => { try { g.disconnect(); } catch (e) {} }, 400); } catch (e) {} }
  }
  function rDuck(on) {
    R.duck = !!on;
    if (R.g && ctx) { try { R.g.gain.setTargetAtTime(on ? LEVEL * 0.35 : LEVEL, ctx.currentTime, 0.08); } catch (e) {} }
  }
  /** М'який сигнал «час вийшов»: два тихі тони вниз, без тривожності. Діє «Звук: вимк.» і гучність. */
  function rTimeUp() {
    if (!S.enabled || S.volume <= 0) return;
    const c = ensure(); if (!c || !master || c.state !== "running") return;
    if (R.timer) { rDuck(true); setTimeout(() => { rDuck(false); }, 900); } /* сигнал чути крізь ритм */
    [[784, 0], [523.25, 0.16]].forEach(([f, d]) => {
      const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + d;
      o.type = "sine"; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.5);
    });
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) rStop(); });
  const rhythm = { start: rStart, stop: rStop, duck: rDuck, timeUp: rTimeUp, isOn: () => R.on, playing: () => !!R.timer,
    setOn(v) { R.on = !!v; store.set("zg2:rhythm", R.on ? 1 : 0); if (!R.on) rStop(); } };

  ZG.sound = {
    rhythm,
    EVENTS: EVENTS.slice(),
    play, preview, unlock, setEnabled, setVolume, settingsUI, label,
    isEnabled: () => S.enabled,
    volume: () => S.volume,
    hasCustom: (ev) => !!CUSTOM[ev],
    saveCustom, removeCustom, clearCustom,
    aiPrompt: (mood) => aiPrompt(mood || (moods().find((x) => x[0] === moodForTheme()) || [0, ""])[1]),
    ready,
    _state: () => ({ ctx: ctx ? ctx.state : "none", idb: idbOK, custom: Object.keys(CUSTOM), enabled: S.enabled, volume: S.volume }),
  };
})();
