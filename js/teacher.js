/* Зграя 2 — кабінет репетитора (маршрут "teacher"): групи учнів, спільне ДЗ, звіти учнів (ZG1:) і підтвердження батьків (ZGP1:). Усе лише на цьому пристрої. */
(function () {
  "use strict";
  const ZG = window.ZG;
  if (!ZG) return;
  const E = ZG.esc;
  const $ = (s, r) => ZG.$(s, r);
  const KEY = "zg2:teacher:reports";
  const ACK_RE = /(?:ZGP1:|[?&]ack=)([A-Za-z0-9+\-$_]+)/g;

  const nk = (n) => String(n || "").trim().toLowerCase();
  const uid = (x) => x.gid + "|" + nk(x.n) + "|" + (x.t1 || x.ts);
  const num = (v, d) => (typeof v === "number" && isFinite(v) ? v : d);
  const short = (v, n) => ZG.noTags(v).slice(0, n);
  const gradeVal = (v) => (typeof v === "number" && isFinite(v) ? v : v == null ? v : short(v, 8));

  /** Очищає один звіт учня (з тексту, з імпорту/зведення пристроїв, зі сховища). → об'єкт або null. */
  function cleanR(x) {
    if (!x || typeof x !== "object" || !x.gid || !x.n || !x.ts) return null;
    const o = {
      v: 1, gid: short(x.gid, 20), t: short(x.t, 80), n: ZG.cleanNick(x.n) || "?", ag: typeof x.ag === "number" ? num(x.ag, 0) : short(x.ag, 8), cc: ZG.COUNTRIES[x.cc] ? x.cc : "XX", ts: num(x.ts, 0),
      rating: num(x.rating, 1000), league: short(x.league, 20), master: num(x.master, 0), total: num(x.total, 0), runaways: num(x.runaways, 0),
      s: x.s && typeof x.s === "object" ? { right: num(x.s.right, 0), total: num(x.s.total, 0) } : { right: 0, total: 0 },
      sim: x.sim && typeof x.sim === "object" ? { pred: gradeVal(x.sim.pred), real: gradeVal(x.sim.real), ex: short(x.sim.ex, 60) } : null,
      badges: Array.isArray(x.badges) ? x.badges.map((b) => short(b, 20)).slice(0, 30) : [],
    };
    if (typeof x.mp === "number" && isFinite(x.mp)) o.mp = Math.max(0, Math.min(100, x.mp));
    if (typeof x.kn === "number" && isFinite(x.kn)) o.kn = Math.max(0, Math.round(x.kn)); /* «Знаю» — те саме число, що й у тексті звіту (26.12) */
    if (!o.ts) return null;
    if (num(x.t0, 0) > 0) o.t0 = x.t0;
    if (num(x.t1, 0) > 0) o.t1 = x.t1;
    /* справжня гра таких чисел не дає: вивчено більше, ніж карток, чи рейтинг за межами шкали — посилання змінили вручну (26.12) */
    if (o.total < 0 || o.master < 0 || o.master > o.total || o.kn > o.total || o.runaways > o.total || o.s.right > o.s.total || o.rating < 0 || o.rating > 3000) return null;
    o.league = ZG.league(o.rating).name;
    return o;
  }
  /** Очищає підтвердження батьків. */
  function cleanA(o) {
    if (!o || typeof o !== "object" || !o.gid || !o.n || !o.ts) return null;
    const ts = num(o.ts, 0); if (!ts) return null;
    return { v: 1, gid: short(o.gid, 20), t: short(o.t, 80), n: ZG.cleanNick(o.n) || "?", ts, react: ["respect", "proud", "keep", "help"].indexOf(o.react) >= 0 ? o.react : "respect" };
  }
  /* 20.12.2026 (рішення власника): кабінет репетитора починає з нуля. Звіти й реакції, зроблені до CUT,
     переїжджають в архів (zg2:teacher:archive) — і вже збережені, і ті, що прийдуть зі старих посилань чи перенесення. */
  const AKEY = "zg2:teacher:archive", CUT = Date.UTC(2026, 11, 20, 12, 0);
  const isOld = (x) => x.ts < CUT;
  const clean = (d) => ({ r: (Array.isArray(d.r) ? d.r : []).map(cleanR).filter(Boolean), a: (Array.isArray(d.a) ? d.a : []).map(cleanA).filter(Boolean) });
  const loadArch = () => clean(ZG.store.get(AKEY, null) || {});
  /** Додає записи в архів без повторів. → скільки нових. */
  function toArch(r, a) {
    if (!r.length && !a.length) return 0;
    const ar = loadArch(), sr = new Set(ar.r.map(uid)), sa = new Set(ar.a.map(uid));
    let n = 0;
    r.forEach((x) => { if (!sr.has(uid(x))) { sr.add(uid(x)); ar.r.push(x); n++; } });
    a.forEach((x) => { if (!sa.has(uid(x))) { sa.add(uid(x)); ar.a.push(x); n++; } });
    if (n) ZG.store.set(AKEY, ar);
    return n;
  }
  const load = () => {
    /* очищаємо й уже збережене: старі записи могли потрапити сирими */
    const d = clean(ZG.store.get(KEY, null) || {});
    const oldR = d.r.filter(isOld), oldA = d.a.filter(isOld);
    if (oldR.length || oldA.length) {
      toArch(oldR, oldA);
      d.r = d.r.filter((x) => !isOld(x)); d.a = d.a.filter((x) => !isOld(x));
      ZG.store.set(KEY, d);
    }
    return d;
  };
  const save = (d) => ZG.store.set(KEY, d);

  /** Розбирає вставлений текст. Повертає {r:[звіти], a:[підтвердження]} (уже очищені). */
  function parse(text) {
    const r = ZG.report.parseAll(text).map(cleanR).filter(Boolean);
    r.forEach((x) => { if (x.ts > ZG.now() + ZG.DAY) { x.t1 = x.ts; x.ts = ZG.now(); } }); /* t1 — справжня мітка, щоб той самий звіт не додавався двічі */ /* дата з майбутнього: рахуємо за днем отримання */
    const a = [];
    for (const m of String(text).matchAll(ACK_RE)) {
      const o = cleanA(ZG.dec(m[1]));
      if (o && o.v === 1) a.push(o);
    }
    return { r, a };
  }

  /** Додає звіти й підтвердження з тексту в кабінет. → {found, nr, na, dup} */
  function importText(text) {
    const got = parse(text), cur = load();
    const seenR = new Set(cur.r.map(uid)), seenA = new Set(cur.a.map(uid));
    /* звіти зі старих посилань (до CUT) — одразу в архів */
    const arch = toArch(got.r.filter(isOld), got.a.filter(isOld));
    const oldN = got.r.filter(isOld).length + got.a.filter(isOld).length;
    got.r = got.r.filter((x) => !isOld(x)); got.a = got.a.filter((x) => !isOld(x));
    let nr = 0, na = 0;
    got.r.forEach((x) => { if (!seenR.has(uid(x))) { seenR.add(uid(x)); cur.r.push(x); nr++; } });
    got.a.forEach((x) => { if (!seenA.has(uid(x))) { seenA.add(uid(x)); cur.a.push(x); na++; } });
    if (nr + na) { save(cur); filter = null; gfilter = ""; } /* новий звіт має бути видно одразу, а не ховатися за старим фільтром (26.12) */
    if (ZG.track && nr + na) ZG.track("teacher_import", { n: nr + na });
    return { found: got.r.length + got.a.length + oldN, nr, na, dup: got.r.length + got.a.length - nr - na + (oldN - arch), arch };
  }
  ZG.teacherImport = importText;

  const reactLabel = (k) => ({ respect: ZG.t("Повага"), proud: ZG.t("Пишаюся"), keep: ZG.t("Так тримати"), help: ZG.t("Потрібна допомога") }[k] || "");
  const daysAgo = (ts) => (ZG.now() - ts) / ZG.DAY;
  const fmtDate = (ts) => (ZG.creator && ZG.creator.fmtDate ? ZG.creator.fmtDate(ts) : new Date(ts).toLocaleDateString());

  /** Залученість учня 0–100: свіжість (30) + кількість звітів (25) + майстерність (30) + бейджі/реванш (15). */
  function studentEng(last, count) {
    const rec = Math.max(0, 30 * (1 - Math.max(0, daysAgo(last.ts) - 1) / 13));
    const cnt = Math.min(count, 5) * 5;
    const mas = last.total ? 30 * last.master / last.total : 0;
    const b = last.badges || [];
    const bad = Math.min(15, b.length * 3 + (b.indexOf("revenge") >= 0 ? 6 : 0));
    return Math.round(Math.min(100, rec + cnt + mas + bad));
  }
  /** Залученість батьків 0–100: кількість реакцій (60) + свіжість останньої (40). */
  function parentEng(acks) {
    if (!acks.length) return 0;
    const last = acks.reduce((m, x) => Math.max(m, x.ts), 0);
    const rec = Math.max(0, 40 * (1 - Math.max(0, daysAgo(last) - 7) / 23));
    return Math.round(Math.min(100, Math.min(acks.length, 3) * 20 + rec));
  }
  const simAcc = (sim, cc) => {
    if (!sim || sim.real == null || sim.real === "" || sim.pred == null) return null;
    const p = ZG.gradeToPct(sim.pred, cc), r = ZG.gradeToPct(sim.real, cc);
    return p == null || r == null ? null : Math.abs(p - r);
  };

  /** Схоже, що під одним ніком двоє учнів: нік написано по-різному, ту саму гру почали в різний час (t0) або в новішому звіті з тієї ж гри зник бейдж, який уже був (бейджі не зникають). */
  function twins(list) {
    if (list.length < 2) return false;
    if (new Set(list.map((x) => x.n)).size > 1) return true;
    const by = {}, t0 = {};
    for (const x of list) if (x.t0) { if (t0[x.gid] && t0[x.gid] !== x.t0) return true; t0[x.gid] = x.t0; }
    for (const x of list.slice().sort((a, b) => a.ts - b.ts)) { const p = by[x.gid]; if (p && p.badges.some((b) => x.badges.indexOf(b) < 0)) return true; by[x.gid] = x; }
    return false;
  }
  /** Рядки таблиці для вибраного фільтра. */
  function buildRows(d, gid) {
    const reps = d.r.filter((x) => !gid || x.gid === gid);
    const acks = d.a.filter((x) => !gid || x.gid === gid);
    const by = {};
    reps.forEach((x) => { const k = nk(x.n); (by[k] = by[k] || []).push(x); });
    /* батьки, чия дитина ще не надіслала звіт, теж видно (без даних учня) */
    acks.forEach((x) => { const k = nk(x.n); if (!by[k]) by[k] = []; });
    return Object.keys(by).map((k) => {
      const list = by[k].sort((a, b) => b.ts - a.ts), last = list[0] || null;
      const pa = acks.filter((x) => nk(x.n) === k).sort((a, b) => b.ts - a.ts);
      const cc = last ? last.cc : "XX";
      const acc = last ? simAcc(last.sim, cc) : null;
      return {
        nick: last ? last.n : pa[0].n, twin: twins(list), last, count: list.length, games: [...new Set(list.map((x) => x.t))],
        ts: last ? last.ts : 0, rating: last ? last.rating : -1, mastery: last && last.mp != null ? last.mp / 100 : last && last.total ? last.master / last.total : -1,
        runaways: last ? last.runaways : -1, sess: last && last.s.total ? last.s.right / last.s.total : -1,
        acc, badges: last ? last.badges.length : -1, acks: pa, react: pa[0] ? pa[0].react : "",
        se: last ? studentEng(last, list.length) : 0, pe: parentEng(pa),
      };
    });
  }

  const COLS = ["nick", "ts", "rating", "mastery", "runaways", "sess", "acc", "badges", "react", "se", "pe"].map((k) => [k]);
  const colName = (k) => ({ nick: ZG.t("Нік"), ts: ZG.t("Останній звіт"), rating: ZG.t("Рейтинг"), mastery: ZG.t("Вивчено"), runaways: ZG.t("Втікачі"),
    sess: ZG.t("Остання сесія"), acc: ZG.t("Прогноз / оцінка"), badges: ZG.t("Бейджі"), react: ZG.t("Батьки"), se: ZG.t("Залученість учня"), pe: ZG.t("Залученість батьків") }[k]);

  function meter(v) { return `<span class="eng"><span class="bar"><i style="width:${v}%"></i></span><b>${v}</b></span>`; }

  function cell(r, k) {
    const L = r.last;
    switch (k) {
      case "nick": return `<b>${E(r.nick)}</b>${r.twin ? ` <span class="bad" title="${E(ZG.t("Під цим ніком, схоже, двоє учнів. Попросіть одного з них змінити нік."))}">⚠</span>` : ""}${r.games.length ? `<small class="mute">${E(r.games.slice(0, 2).join(", "))}${r.games.length > 2 ? "…" : ""}</small>` : ""}`;
      case "ts": return L ? `${E(fmtDate(L.ts))}<small class="mute">${E(ZG.t("звітів: {0}", r.count))}</small>` : "—";
      case "rating": return L ? `<b>${L.rating}</b><small class="lg" style="--lg:${E(ZG.league(L.rating).color)}">${E(ZG.t(L.league || ZG.league(L.rating).name))}</small>` : "—";
      case "mastery": return L ? `${L.kn != null ? L.kn : L.master}/${L.total}<span class="bar mini"><i style="width:${Math.round(r.mastery * 100)}%"></i></span>` : "—";
      case "runaways": return L ? `<span class="${L.runaways ? "bad" : "ok"}">${L.runaways}</span>` : "—";
      case "sess": return L && L.s.total ? `${L.s.right}/${L.s.total}` : "—";
      case "acc": {
        if (!L || !L.sim || L.sim.pred == null) return "—";
        const real = L.sim.real != null && L.sim.real !== "" ? ZG.gradeLabel(L.sim.real, L.cc) : "?";
        const cls = r.acc == null ? "" : r.acc <= 0.1 ? "ok" : r.acc >= 0.25 ? "bad" : "";
        return `<span class="${cls}">${E(ZG.gradeLabel(L.sim.pred, L.cc))} / ${E(real)}</span>${L.sim.ex ? `<small class="mute">${E(ZG.t(L.sim.ex))}</small>` : ""}`;
      }
      case "badges": return L ? String(L.badges.length) : "—";
      case "react": return r.acks.length ? `<span class="react r-${E(r.react)}">${E(reactLabel(r.react))}</span><small class="mute">${E(ZG.t("реакцій: {0}", r.acks.length))}</small>` : `<span class="mute">—</span>`;
      case "se": return L ? meter(r.se) : "—";
      case "pe": return meter(r.pe);
    }
    return "";
  }

  /* 20.12.2026 (рішення власника): кабінет репетитора, а не класу. Узагальнена статистика класу й звіт
     «для батьківських зборів / школи» прибрано: ми не замінюємо школу, а допомагаємо з окремими учнями. */

  const csvCell = (v) => { let s = String(v == null ? "" : v); if (/^[=+\-@\t\r]/.test(s) && !/^[+\-]?\d+([.,]\d+)?$/.test(s)) s = "'" + s; /* Excel не має виконувати нік як формулу */ return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  function toCSV(rows) {
    const head = [ZG.t("Нік"), ZG.t("Гра"), ZG.t("Останній звіт"), ZG.t("Звітів"), ZG.t("Рейтинг"), ZG.t("Ліга"), ZG.t("Майстер"), ZG.t("Карток"), ZG.t("Втікачі"),
      ZG.t("Сесія: правильно"), ZG.t("Сесія: всього"), ZG.t("Прогноз"), ZG.t("Оцінка"), ZG.t("Робота"), ZG.t("Бейджі"), ZG.t("Реакцій батьків"), ZG.t("Остання реакція"),
      ZG.t("Залученість учня"), ZG.t("Залученість батьків")];
    const lines = [head.map(csvCell).join(";")];
    rows.forEach((r) => {
      const L = r.last || {};
      lines.push([r.nick, r.games.join(", "), L.ts ? new Date(L.ts).toISOString().slice(0, 10) : "", r.count, L.rating != null ? L.rating : "", L.league ? ZG.t(L.league) : "",
        L.master != null ? L.master : "", L.total != null ? L.total : "", L.runaways != null ? L.runaways : "", L.s ? L.s.right : "", L.s ? L.s.total : "",
        L.sim && L.sim.pred != null ? String(L.sim.pred).replace(".", ",") : "", L.sim && L.sim.real != null ? String(L.sim.real).replace(".", ",") : "", L.sim && L.sim.ex ? ZG.t(L.sim.ex) : "",
        L.badges ? L.badges.length : "", r.acks.length, r.react ? reactLabel(r.react) : "", L.ts ? r.se : "", r.pe].map(csvCell).join(";"));
    });
    return lines.join("\r\n");
  }

  /* ---------- групи учнів і спільне ДЗ ----------
     zg2:teacher:groups = { v:1, list:[{ id, name, nicks:[нік], hw:[{ id: id гри з «Моїх ігор», t, due:"РРРР-ММ-ДД"|"", ts }], ts }] }
     Учень — це нік, з яким він надсилає звіти. Один учень може бути в кількох групах. */
  const GKEY = "zg2:teacher:groups";
  const cleanG = (x) => {
    if (!x || typeof x !== "object" || !x.id) return null;
    const nicks = [...new Set((Array.isArray(x.nicks) ? x.nicks : []).map((n) => ZG.cleanNick(n)).filter(Boolean))].slice(0, 60);
    const hw = (Array.isArray(x.hw) ? x.hw : []).filter((h) => h && h.id).map((h) => ({ id: short(h.id, 20), t: short(h.t, 80), due: /^\d{4}-\d{2}-\d{2}$/.test(h.due || "") ? h.due : "", ts: num(h.ts, 0) })).slice(0, 40);
    return { id: short(x.id, 20), name: short(x.name, 40) || ZG.t("Група"), nicks, hw, ts: num(x.ts, 0) };
  };
  const loadG = () => { const d = ZG.store.get(GKEY, null) || {}; return { v: 1, list: (Array.isArray(d.list) ? d.list : []).map(cleanG).filter(Boolean) }; };
  const saveG = (d) => ZG.store.set(GKEY, d);
  /** Зведення груп з іншого пристрою (перенесення). → скільки нового додано. */
  function mergeGroups(inc) {
    const cur = loadG(); let n = 0;
    (inc && Array.isArray(inc.list) ? inc.list : []).map(cleanG).filter(Boolean).forEach((g) => {
      const mine = cur.list.find((x) => x.id === g.id);
      if (!mine) { cur.list.push(g); n++; return; }
      g.nicks.forEach((k) => { if (!mine.nicks.some((m) => nk(m) === nk(k))) { mine.nicks.push(k); n++; } });
      g.hw.forEach((h) => { if (!mine.hw.some((m) => m.id === h.id)) { mine.hw.push(h); n++; } });
    });
    if (n) saveG(cur);
    return n;
  }
  const newId = () => Math.random().toString(36).slice(2, 10);
  /** Ігри з «Моїх ігор» цього пристрою: те, що можна призначити як ДЗ. */
  function myGames() {
    return ZG.library.list().map((x) => { const g = ZG.dec(x.raw); return g && Array.isArray(g.p) ? { id: x.id, raw: x.raw, pg: x.pg, pk: x.pk, t: g.t || x.t || "", pv: !!g.pv } : null; }).filter(Boolean);
  }
  const today = () => { const d = new Date(ZG.now()), p = (n) => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); };
  const fmtDue = (d) => { if (!d) return ""; const [y, m, dd] = d.split("-").map(Number); return fmtDate(new Date(y, m - 1, dd).getTime()); };
  /** Хто з групи вже надіслав звіт з цієї гри (після того, як її призначили — або взагалі, якщо раніше). */
  function hwStatus(g, h, reps) {
    const done = new Set(reps.filter((x) => x.gid === h.id).map((x) => nk(x.n)));
    return g.nicks.map((n) => ({ n, ok: done.has(nk(n)) }));
  }
  /** Текст ДЗ для групи: назви, строки й посилання (для приватних колод — шифр і код). */
  async function hwMessage(g) {
    const games = myGames(), lines = [ZG.t("Домашнє завдання для групи «{0}»:", g.name)], codes = new Set();
    for (let i = 0; i < g.hw.length; i++) {
      const h = g.hw[i], x = games.find((y) => y.id === h.id);
      let link = "";
      if (x) { const l = ZG.libLink(x); try { link = await Promise.race([ZG.short(l), new Promise((r) => setTimeout(() => r(l), 2500))]); } catch (e) { link = l; } if (x.pg && x.pk) codes.add(x.pk); }
      lines.push((i + 1) + ". " + (h.t || (x && x.t) || "?") + (h.due ? " — " + ZG.t("до {0}", fmtDue(h.due)) : "") + (link ? "\n" + link : ""));
    }
    if (codes.size) lines.push(ZG.t("Код для входу: {0}", [...codes].join(", ")));
    lines.push(ZG.t("Потренуйся 2–3 рази, краще в різні дні, потім натисни в меню гри «Звіт репетитору» і надішли мені повідомлення."));
    return lines.join("\n");
  }

  function groupHtml(g, reps, games, knownNicks) {
    const opts = games.filter((x) => !g.hw.some((h) => h.id === x.id));
    return `<details class="panel tc-group" data-g="${E(g.id)}"${openG[g.id] ? " open" : ""}>
      <summary><b>${E(g.name)}</b><small class="mute">${E(ZG.t("учнів: {0}", g.nicks.length))} · ${E(ZG.t("завдань: {0}", g.hw.length))}</small></summary>
      <h4>${E(ZG.t("Учні"))}</h4>
      <div class="tc-chips">${g.nicks.length ? g.nicks.map((n) => `<span class="tc-chip">${E(n)}<button type="button" data-rmn="${E(n)}" aria-label="${E(ZG.t("Прибрати {0}", n))}">×</button></span>`).join("") : `<span class="mute small">${E(ZG.t("Поки нікого. Додайте нік, з яким учень надсилає звіти."))}</span>`}</div>
      <div class="tc-addrow"><input data-nick maxlength="20" list="tc-nicks" autocomplete="off" autocapitalize="none" placeholder="${E(ZG.t("Нік учня"))}"><button type="button" class="btn ghost sm" data-addn>${E(ZG.t("Додати"))}</button></div>
      <h4>${E(ZG.t("Домашнє завдання"))}</h4>
      ${g.hw.length ? `<ul class="tc-hw">${g.hw.map((h) => {
        const stt = hwStatus(g, h, reps), ok = stt.filter((x) => x.ok).length, gm = games.find((x) => x.id === h.id);
        const late = h.due && h.due < today();
        return `<li><div class="tc-hwh"><b>${gm && gm.pv ? "🔒 " : ""}${E(h.t || (gm && gm.t) || "?")}</b>${h.due ? `<small class="${late ? "bad" : "mute"}">${E(ZG.t("до {0}", fmtDue(h.due)))}${late ? " · " + E(ZG.t("строк минув")) : ""}</small>` : ""}
          <button type="button" class="linkbtn" data-rmh="${E(h.id)}">${E(ZG.t("Прибрати"))}</button></div>
          ${gm ? "" : `<p class="small bad">${E(ZG.t("Цю гру видалено з «Моїх ігор», тому посилання на неї немає. Приберіть її або призначте іншу."))}</p>`}
          ${stt.length ? `<p class="small">${E(ZG.t("Потренувалися: {0} з {1}", ok, stt.length))}</p><div class="tc-chips">${stt.map((x) => `<span class="tc-chip ${x.ok ? "ok" : "wait"}">${x.ok ? "✓ " : ""}${E(x.n)}</span>`).join("")}</div>` : ""}</li>`;
      }).join("")}</ul>` : `<p class="mute small">${E(ZG.t("Ще не призначено. Оберіть гру з «Моїх ігор»."))}</p>`}
      ${opts.length ? `<div class="tc-addrow"><select data-hwg aria-label="${E(ZG.t("Гра"))}">${opts.map((x) => `<option value="${E(x.id)}">${x.pv ? "🔒 " : ""}${E(x.t)}</option>`).join("")}</select>
        <input type="date" data-hwd min="${today()}" aria-label="${E(ZG.t("Строк"))}"><button type="button" class="btn ghost sm" data-addh>${E(ZG.t("Призначити"))}</button></div>`
        : `<p class="mute small">${E(games.length ? ZG.t("Усі ваші ігри вже в цій групі.") : ZG.t("У «Моїх іграх» поки немає ігор. Створіть першу колоду."))}</p>`}
      <div class="row">${g.hw.length ? `<button type="button" class="btn sm" data-send>✉️ ${E(ZG.t("Надіслати ДЗ групі"))}</button>` : ""}
        <button type="button" class="btn ghost sm" data-ren>${E(ZG.t("Перейменувати"))}</button><button type="button" class="btn ghost sm" data-delg>${E(ZG.t("Видалити групу"))}</button></div>
      <div data-gconf></div>
    </details>`;
  }
  const openG = {};

  let sortKey = "ts", sortDir = -1, filter = null, gfilter = "";

  ZG.route("teacher", () => {
    ZG.setTheme(ZG.myTheme());
    if (ZG.creator && ZG.creator.proChip) ZG.creator.proChip();
    const d = load(), G = loadG(), games = myGames(), AR = loadArch();
    const gamesR = {};
    d.r.concat(d.a).forEach((x) => { if (!gamesR[x.gid]) gamesR[x.gid] = { t: x.t, n: 0 }; gamesR[x.gid].n++; });
    const gids = Object.keys(gamesR);
    if (filter === null) filter = "";
    if (filter && !gamesR[filter]) filter = "";
    if (gfilter && !G.list.some((g) => g.id === gfilter)) gfilter = "";
    const knownNicks = [...new Set(d.r.map((x) => x.n))].sort();

    $("#app").innerHTML = `<div class="zg-teacher" data-route="teacher">
      <div class="cr-top"><button class="btn ghost sm" id="tc-home">← ${E(ZG.t("Головна"))}</button><button class="btn ghost sm" id="tc-new">${E(ZG.t("Нова колода"))}</button></div>
      <h2>${E(ZG.t("Кабінет репетитора"))}</h2>
      <p class="tc-lead">${E(ZG.t("Колоди під ваш підручник чи НМТ, групи учнів зі спільним ДЗ і звіт про кожного — без ручної перевірки."))}<br>
      <span class="mute">${E(ZG.t("Учні після тренування натискають «Звіт репетитору» й надсилають вам посилання. Відкрийте його — звіт сам додасться сюди."))}</span></p>

      <section class="panel" id="tc-groups">
        <h3>${E(ZG.t("Групи"))}</h3>
        <p class="mute small">${E(ZG.t("Об'єднайте учнів у групу й призначайте їм спільне ДЗ. Тут же видно, хто вже потренувався."))}</p>
        <datalist id="tc-nicks">${knownNicks.map((n) => `<option value="${E(n)}">`).join("")}</datalist>
        <div class="tc-groups">${G.list.map((g) => groupHtml(g, d.r, games, knownNicks)).join("")}</div>
        <div class="tc-addrow"><input id="tc-gname" maxlength="40" autocomplete="off" placeholder="${E(ZG.t("Напр.: НМТ-математика, вівторок"))}"><button type="button" class="btn sm" id="tc-gadd">＋ ${E(ZG.t("Нова група"))}</button></div>
      </section>

      <section class="panel">
        <label class="f" for="tc-in">${E(ZG.t("Вставте повідомлення учнів і батьків"))}</label>
        <textarea id="tc-in" rows="4" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="${E(ZG.t("Вставте повідомлення зі звітом"))}"></textarea>
        <div class="row"><button class="btn" id="tc-add">${E(ZG.t("Додати звіти"))}</button><span class="mute small" id="tc-cnt">${E(ZG.t("Збережено: звітів {0}, реакцій батьків {1}", d.r.length, d.a.length))}</span></div>
      </section>

      ${d.r.length || d.a.length ? `
      <section class="panel tc-tablep">
        <h3>${E(ZG.t("Учні"))}</h3>
        <div class="grid2">
          ${G.list.length ? `<div><label class="f" for="tc-gf">${E(ZG.t("Група"))}</label><select id="tc-gf"><option value="">${E(ZG.t("Усі учні"))}</option>${G.list.map((g) => `<option value="${E(g.id)}"${g.id === gfilter ? " selected" : ""}>${E(g.name)}</option>`).join("")}</select></div>` : ""}
          ${gids.length > 1 ? `<div><label class="f" for="tc-f">${E(ZG.t("Гра"))}</label><select id="tc-f"><option value="">${E(ZG.t("Усі ігри"))}</option>${gids.map((g) => `<option value="${E(g)}"${g === filter ? " selected" : ""}>${E(gamesR[g].t || g)} (${gamesR[g].n})</option>`).join("")}</select></div>` : `<p class="mute small">${E(ZG.t("Гра"))}: <b>${E(gamesR[gids[0]].t || gids[0])}</b></p>`}
        </div>
        <p class="tc-private">${E(ZG.t("Це бачите лише ви. Не публікуйте список — публічне порівняння шкодить мотивації."))}</p>
        <div class="scroll"><table class="tc-table" id="tc-table"></table></div>
        <p class="mute small">${E(ZG.t("Натисніть заголовок стовпця, щоб відсортувати. Залученість учня: свіжість, кількість звітів, майстерність, бейджі. Залученість батьків: кількість і свіжість реакцій."))}</p>
        <p class="tc-help" id="tc-help" hidden></p><p class="tc-help" id="tc-twin" hidden></p>
      </section>
      <section class="panel">
        <h3>${E(ZG.t("Експорт у таблицю (CSV)"))}</h3>
        <p class="mute small">${E(ZG.t("Роздільник — крапка з комою, відкривається в Excel."))}</p>
        <div class="row"><button class="btn ghost sm" id="tc-csvc">${E(ZG.t("Копіювати CSV"))}</button><a class="btn ghost sm" id="tc-csvd" download="zgraya-students.csv">${E(ZG.t("Завантажити CSV"))}</a></div>
      </section>
      <section class="panel">
        <button class="btn ghost sm" id="tc-clear">${E(ZG.t("Очистити звіти"))}</button><div id="tc-clearc"></div>
      </section>` : `<section class="panel tc-empty"><p><b>${E(ZG.t("Звітів поки немає."))}</b></p><p class="mute">${E(ZG.t("Створіть колоду, призначте її групі й надішліть учням. Звіти, які вони надішлють, з'являться тут."))}</p></section>`}
      ${AR.r.length || AR.a.length ? `<details class="panel tc-arch" id="tc-arch"><summary><b>🗄️ ${E(ZG.t("Архів"))}</b> <small class="mute">${E(ZG.t("звіти до 20.12.2026: {0}, реакцій батьків: {1}", AR.r.length, AR.a.length))}</small></summary>
        <p class="mute small">${E(ZG.t("Звіти зі старого кабінету класу. У таблиці й групах вони не враховуються."))}</p>
        <div class="row"><a class="btn ghost sm" id="tc-archd" download="zgraya-archive.csv">${E(ZG.t("Завантажити архів (CSV)"))}</a><button class="btn ghost sm" id="tc-archx">${E(ZG.t("Видалити архів"))}</button></div><div id="tc-archc"></div></details>` : ""}
    </div>`;
    if (AR.r.length || AR.a.length) {
      $("#tc-archd").href = "data:text/csv;charset=utf-8," + encodeURIComponent("\ufeff" + toCSV(buildRows(AR, "")));
      $("#tc-archx").onclick = () => {
        $("#tc-archc").innerHTML = `<div class="tc-confirm" role="alertdialog"><p>${E(ZG.t("Видалити архів з цього пристрою? Цю дію не можна скасувати."))}</p>
          <div class="row"><button class="btn alt sm" id="tc-ay">${E(ZG.t("Так, видалити"))}</button><button class="btn ghost sm" id="tc-an">${E(ZG.t("Скасувати"))}</button></div></div>`;
        $("#tc-ay").onclick = () => { ZG.store.del(AKEY); ZG.go("teacher"); ZG.toast(ZG.t("Архів видалено")); };
        $("#tc-an").onclick = () => ($("#tc-archc").innerHTML = "");
      };
    }

    $("#tc-home").onclick = () => ZG.creator ? ZG.creator.nav("home") : (location.href = ZG.base);
    $("#tc-new").onclick = () => { ZG.store.set("zg2:creator", Object.assign(ZG.store.get("zg2:creator", {}), { role: "tutor" })); ZG.creator ? ZG.creator.nav("create") : (location.hash = "#create"); };
    $("#tc-add").onclick = async () => {
      const btn = $("#tc-add"); btn.disabled = true;
      let text = $("#tc-in").value;
      try { text = await ZG.report.expandText(text); } catch (e) {}
      btn.disabled = false;
      const res = importText(text);
      if (!res.found) { ZG.toast(ZG.t("Не знайшов жодного звіту. Скопіюйте повідомлення повністю — з посиланням або кодом."), true); ZG.haptic("error"); return; }
      ZG.haptic("success");
      ZG.go("teacher");
      ZG.toast(ZG.t("Додано: звітів {0}, реакцій {1}", res.nr, res.na) + (res.arch ? " · " + ZG.t("старих — в архів: {0}", res.arch) : "") + (res.dup ? " · " + ZG.t("повторів пропущено: {0}", res.dup) : ""));
    };

    /* групи */
    const redraw = () => { const y = window.scrollY; ZG.go("teacher"); window.scrollTo(0, y); };
    $("#tc-gadd").onclick = () => {
      const inp = $("#tc-gname"), name = short(inp.value.trim(), 40);
      if (!name) { ZG.toast(ZG.t("Напишіть назву групи"), true); inp.focus(); return; }
      const g = { id: newId(), name, nicks: [], hw: [], ts: ZG.now() };
      G.list.push(g); saveG(G); openG[g.id] = true; ZG.haptic("success"); redraw();
    };
    $("#tc-gname").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); $("#tc-gadd").click(); } };
    ZG.$$(".tc-group").forEach((box) => {
      const g = G.list.find((x) => x.id === box.dataset.g); if (!g) return;
      box.addEventListener("toggle", () => { openG[g.id] = box.open; });
      const q = (s) => ZG.$(s, box);
      const addN = () => {
        const inp = q("[data-nick]"), n = ZG.cleanNick(inp.value);
        if (!n) { if (inp.value.trim()) ZG.toast(ZG.t("Цей нік не підходить: у ніку не може бути лайки, телефонів, посилань і @"), true); inp.focus(); return; }
        if (!g.nicks.some((m) => nk(m) === nk(n))) { g.nicks.push(n); saveG(G); }
        openG[g.id] = true; redraw();
      };
      q("[data-addn]").onclick = addN;
      q("[data-nick]").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); addN(); } };
      ZG.$$("[data-rmn]", box).forEach((b) => (b.onclick = () => { g.nicks = g.nicks.filter((m) => m !== b.dataset.rmn); saveG(G); openG[g.id] = true; redraw(); }));
      ZG.$$("[data-rmh]", box).forEach((b) => (b.onclick = () => { g.hw = g.hw.filter((h) => h.id !== b.dataset.rmh); saveG(G); openG[g.id] = true; redraw(); }));
      const ah = q("[data-addh]");
      if (ah) ah.onclick = () => {
        const id = q("[data-hwg]").value, x = games.find((y) => y.id === id); if (!x) return;
        const due = q("[data-hwd]").value || "";
        if (due && due < today()) { ZG.toast(ZG.t("Цей строк уже минув. Оберіть сьогодні або пізніший день."), true); q("[data-hwd]").focus(); return; }
        g.hw.push({ id, t: short(x.t, 80), due, ts: ZG.now() }); saveG(G); openG[g.id] = true; ZG.haptic("success"); redraw();
      };
      const sb = q("[data-send]");
      if (sb) sb.onclick = async () => {
        const gone = g.hw.find((h) => !games.some((y) => y.id === h.id)); /* гру видалили: без посилання ДЗ не надсилаємо (26.12) */
        if (gone) { ZG.toast(ZG.t("Гру «{0}» видалено з «Моїх ігор», посилання на неї немає. Приберіть її з ДЗ.", gone.t || "?"), true); return; }
        sb.disabled = true; const msg = await hwMessage(g); sb.disabled = false; ZG.share(msg); };
      q("[data-ren]").onclick = () => {
        q("[data-gconf]").innerHTML = `<div class="tc-addrow"><input data-newname maxlength="40" value="${E(g.name)}"><button type="button" class="btn sm" data-renok>${E(ZG.t("Зберегти"))}</button></div>`;
        const inp = q("[data-newname]"); inp.focus();
        q("[data-renok]").onclick = () => { const n = short(inp.value.trim(), 40); if (n) { g.name = n; saveG(G); } redraw(); };
      };
      q("[data-delg]").onclick = () => {
        q("[data-gconf]").innerHTML = `<div class="tc-confirm" role="alertdialog"><p>${E(ZG.t("Видалити групу «{0}»? Звіти учнів залишаться.", g.name))}</p>
          <div class="row"><button class="btn alt sm" data-y>${E(ZG.t("Так, видалити"))}</button><button class="btn ghost sm" data-n>${E(ZG.t("Скасувати"))}</button></div></div>`;
        q("[data-y]").onclick = () => { G.list = G.list.filter((x) => x.id !== g.id); saveG(G); redraw(); };
        q("[data-n]").onclick = () => { q("[data-gconf]").innerHTML = ""; };
      };
    });

    if (!d.r.length && !d.a.length) return;

    if ($("#tc-f")) $("#tc-f").onchange = () => { filter = $("#tc-f").value; ZG.go("teacher"); };
    if ($("#tc-gf")) $("#tc-gf").onchange = () => { gfilter = $("#tc-gf").value; ZG.go("teacher"); };
    let rows = buildRows(d, filter);
    const grp = gfilter ? G.list.find((g) => g.id === gfilter) : null;
    if (grp) { const set = new Set(grp.nicks.map(nk)); rows = rows.filter((r) => set.has(nk(r.nick))); }
    const help = rows.filter((r) => r.react === "help").length;
    if (help) { const h = $("#tc-help"); h.hidden = false; h.textContent = ZG.t("Батьки просять допомоги: {0}. Варто поговорити з ними особисто.", help); }

    { const tw = rows.filter((r) => r.twin).map((r) => r.nick), h = $("#tc-twin"); if (tw.length) { h.hidden = false; h.textContent = "⚠ " + ZG.t("Схоже, під одним ніком двоє учнів: {0}. Їхні звіти стоять в одному рядку — попросіть одного з них змінити нік.", tw.join(", ")); } }

    const drawTable = () => {
      const val = (r, k) => (k === "nick" ? nk(r.nick) : k === "react" ? r.acks.length : k === "acc" ? (r.acc == null ? 99 : r.acc) : r[k]);
      const sorted = rows.slice().sort((a, b) => { const x = val(a, sortKey), y = val(b, sortKey); return (x < y ? -1 : x > y ? 1 : 0) * sortDir; });
      $("#tc-table").innerHTML = `<thead><tr>${COLS.map(([k]) => `<th><button data-k="${k}" aria-sort="${sortKey === k ? (sortDir > 0 ? "ascending" : "descending") : "none"}">${E(colName(k))}${sortKey === k ? (sortDir > 0 ? " ▲" : " ▼") : ""}</button></th>`).join("")}</tr></thead>
        <tbody>${sorted.length ? sorted.map((r) => `<tr${r.react === "help" ? ' class="needs"' : ""}>${COLS.map(([k]) => `<td class="c-${k}">${cell(r, k)}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${COLS.length}" class="mute">${E(ZG.t("У цій групі ще немає звітів."))}</td></tr>`}</tbody>`;
      ZG.$$("#tc-table th button").forEach((b) => (b.onclick = () => { const k = b.dataset.k; if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = k === "nick" || k === "acc" ? 1 : -1; } drawTable(); }));
    };
    drawTable();

    const csv = toCSV(rows);
    $("#tc-csvc").onclick = () => ZG.copy(csv);
    $("#tc-csvd").href = "data:text/csv;charset=utf-8," + encodeURIComponent("﻿" + csv);
    $("#tc-clear").onclick = () => {
      $("#tc-clearc").innerHTML = `<div class="tc-confirm" role="alertdialog"><p>${E(ZG.t("Видалити всі звіти й реакції з цього пристрою? Групи залишаться. Цю дію не можна скасувати."))}</p>
        <div class="row"><button class="btn alt sm" id="tc-y">${E(ZG.t("Так, видалити"))}</button><button class="btn ghost sm" id="tc-n">${E(ZG.t("Скасувати"))}</button></div></div>`;
      $("#tc-y").onclick = () => { ZG.store.del(KEY); filter = null; ZG.go("teacher"); ZG.toast(ZG.t("Звіти видалено")); };
      $("#tc-n").onclick = () => ($("#tc-clearc").innerHTML = "");
    };
  });

  ZG.teacher = { parse, cleanR, cleanA, buildRows, studentEng, parentEng, loadGroups: loadG, mergeGroups, hwStatus };
})();
