/* Зграя 2 — кабінет вчителя (маршрут "teacher"): звіти учнів (ZG1:) і підтвердження батьків (ZGP1:). Усе лише на цьому пристрої. */
(function () {
  "use strict";
  const ZG = window.ZG;
  if (!ZG) return;
  const E = ZG.esc;
  const $ = (s, r) => ZG.$(s, r);
  const KEY = "zg2:teacher:reports";
  const ACK_RE = /(?:ZGP1:|[?&]ack=)([A-Za-z0-9+\-$_]+)/g;

  const nk = (n) => String(n || "").trim().toLowerCase();
  const uid = (x) => x.gid + "|" + nk(x.n) + "|" + x.ts;
  const num = (v, d) => (typeof v === "number" && isFinite(v) ? v : d);
  const short = (v, n) => String(v == null ? "" : v).replace(/[<>]/g, "").slice(0, n);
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
    if (!o.ts) return null;
    return o;
  }
  /** Очищає підтвердження батьків. */
  function cleanA(o) {
    if (!o || typeof o !== "object" || !o.gid || !o.n || !o.ts) return null;
    const ts = num(o.ts, 0); if (!ts) return null;
    return { v: 1, gid: short(o.gid, 20), t: short(o.t, 80), n: ZG.cleanNick(o.n) || "?", ts, react: ["respect", "proud", "keep", "help"].indexOf(o.react) >= 0 ? o.react : "respect" };
  }
  const load = () => {
    const d = ZG.store.get(KEY, null) || {};
    /* очищаємо й уже збережене: старі записи могли потрапити сирими */
    return { r: (Array.isArray(d.r) ? d.r : []).map(cleanR).filter(Boolean), a: (Array.isArray(d.a) ? d.a : []).map(cleanA).filter(Boolean) };
  };
  const save = (d) => ZG.store.set(KEY, d);

  /** Розбирає вставлений текст. Повертає {r:[звіти], a:[підтвердження]} (уже очищені). */
  function parse(text) {
    const r = ZG.report.parseAll(text).map(cleanR).filter(Boolean);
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
    let nr = 0, na = 0;
    got.r.forEach((x) => { if (!seenR.has(uid(x))) { seenR.add(uid(x)); cur.r.push(x); nr++; } });
    got.a.forEach((x) => { if (!seenA.has(uid(x))) { seenA.add(uid(x)); cur.a.push(x); na++; } });
    if (nr + na) save(cur);
    if (ZG.track && nr + na) ZG.track("teacher_import", { n: nr + na });
    return { found: got.r.length + got.a.length, nr, na, dup: got.r.length + got.a.length - nr - na };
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
        nick: last ? last.n : pa[0].n, last, count: list.length, games: [...new Set(list.map((x) => x.t))],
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
      case "nick": return `<b>${E(r.nick)}</b>${r.games.length ? `<small class="mute">${E(r.games.slice(0, 2).join(", "))}${r.games.length > 2 ? "…" : ""}</small>` : ""}`;
      case "ts": return L ? `${E(fmtDate(L.ts))}<small class="mute">${E(ZG.t("звітів: {0}", r.count))}</small>` : "—";
      case "rating": return L ? `<b>${L.rating}</b><small class="lg" style="--lg:${E(ZG.league(L.rating).color)}">${E(ZG.t(L.league || ZG.league(L.rating).name))}</small>` : "—";
      case "mastery": return L ? `${L.master}/${L.total}<span class="bar mini"><i style="width:${Math.round(r.mastery * 100)}%"></i></span>` : "—";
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

  function summary(rows) {
    const st = rows.filter((r) => r.last);
    const n = st.length;
    const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
    const mas = avg(st.map((r) => r.mastery).filter((x) => x >= 0));
    const rat = avg(st.map((r) => r.rating));
    const accs = st.map((r) => r.acc).filter((x) => x != null);
    const acc = avg(accs);
    const par = n ? st.filter((r) => r.acks.length).length / n : null;
    const runs = st.reduce((a, r) => a + (r.last.runaways || 0), 0);
    const se = avg(st.map((r) => r.se));
    return { n, mas, rat, acc, accN: accs.length, par, runs, se, help: rows.filter((r) => r.react === "help").length };
  }

  function meetingText(s, gameT) {
    const pct = (x) => (x == null ? "—" : Math.round(x * 100) + "%");
    return [
      ZG.t("Звіт про тренування («Зграя»)") + (gameT ? ": " + gameT : ""),
      ZG.t("Дата: {0}", new Date().toLocaleDateString(ZG.creator && ZG.creator.locale ? ZG.creator.locale() : undefined)),
      ZG.t("Учнів, які надіслали звіт: {0}", s.n),
      ZG.t("Середня майстерність колоди: {0}", pct(s.mas)),
      ZG.t("Середній рейтинг знань: {0}", s.rat == null ? "—" : Math.round(s.rat)),
      ZG.t("Середня залученість учнів: {0} зі 100", s.se == null ? "—" : Math.round(s.se)),
      s.accN ? ZG.t("Точність прогнозу оцінки (симулятор): {0} (за {1} роботами)", pct(1 - s.acc), s.accN) : ZG.t("Точність прогнозу оцінки: ще немає даних"),
      ZG.t("Сімей, які підтримали тренування: {0}", pct(s.par)),
      ZG.t("Карток із повторними помилками на клас: {0}", s.runs),
      "",
      ZG.t("Дані узагальнені, без імен. Результати зберігаються на пристроях учнів; звіти надіслали самі учні."),
    ].join("\n");
  }

  const csvCell = (v) => { const s = String(v == null ? "" : v); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  function toCSV(rows) {
    const head = [ZG.t("Нік"), ZG.t("Гра"), ZG.t("Останній звіт"), ZG.t("Звітів"), ZG.t("Рейтинг"), ZG.t("Ліга"), ZG.t("Майстер"), ZG.t("Карток"), ZG.t("Втікачі"),
      ZG.t("Сесія: правильно"), ZG.t("Сесія: всього"), ZG.t("Прогноз"), ZG.t("Оцінка"), ZG.t("Робота"), ZG.t("Бейджі"), ZG.t("Реакцій батьків"), ZG.t("Остання реакція"),
      ZG.t("Залученість учня"), ZG.t("Залученість батьків")];
    const lines = [head.map(csvCell).join(";")];
    rows.forEach((r) => {
      const L = r.last || {};
      lines.push([r.nick, r.games.join(", "), L.ts ? new Date(L.ts).toISOString().slice(0, 10) : "", r.count, L.rating != null ? L.rating : "", L.league || "",
        L.master != null ? L.master : "", L.total != null ? L.total : "", L.runaways != null ? L.runaways : "", L.s ? L.s.right : "", L.s ? L.s.total : "",
        L.sim && L.sim.pred != null ? String(L.sim.pred).replace(".", ",") : "", L.sim && L.sim.real != null ? String(L.sim.real).replace(".", ",") : "", L.sim && L.sim.ex ? L.sim.ex : "",
        L.badges ? L.badges.length : "", r.acks.length, r.react ? reactLabel(r.react) : "", L.ts ? r.se : "", r.pe].map(csvCell).join(";"));
    });
    return lines.join("\r\n");
  }

  let sortKey = "ts", sortDir = -1, filter = null;

  ZG.route("teacher", () => {
    ZG.setTheme(ZG.myTheme());
    if (ZG.creator && ZG.creator.proChip) ZG.creator.proChip();
    const d = load();
    const games = {};
    d.r.concat(d.a).forEach((x) => { if (!games[x.gid]) games[x.gid] = { t: x.t, n: 0 }; games[x.gid].n++; });
    const gids = Object.keys(games);
    if (filter === null) filter = gids.length === 1 ? gids[0] : "";
    if (filter && !games[filter]) filter = "";
    const T = ZG.PLANS.teacher;
    const cc = (d.r[0] && d.r[0].cc) || (ZG.lang === "uk" ? "UA" : "XX");

    $("#app").innerHTML = `<div class="zg-teacher" data-route="teacher">
      <div class="cr-top"><button class="btn ghost sm" id="tc-home">← ${E(ZG.t("Головна"))}</button><button class="btn ghost sm" id="tc-new">${E(ZG.t("Нова гра для класу"))}</button></div>
      <h2>${E(ZG.t("Кабінет класу"))}</h2>
      <p class="tc-lead">${E(ZG.t("Учні після тренування натискають «Звіт вчителю» й надсилають вам посилання. Відкрийте його — звіт сам додасться сюди."))}<br>
      <span class="mute">${E(ZG.t("Або вставте сюди повідомлення учнів і батьків (можна кілька одразу) — звіти знайдуться самі."))}</span></p>

      <section class="panel">
        <label class="f" for="tc-in">${E(ZG.t("Вставте повідомлення учнів і батьків"))}</label>
        <textarea id="tc-in" rows="5" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="${E(ZG.t("Вставте повідомлення зі звітом"))}"></textarea>
        <div class="row"><button class="btn" id="tc-add">${E(ZG.t("Додати звіти"))}</button><span class="mute small" id="tc-cnt">${E(ZG.t("Збережено: звітів {0}, реакцій батьків {1}", d.r.length, d.a.length))}</span></div>
      </section>

      ${d.r.length || d.a.length ? `
      <section class="panel">
        ${gids.length > 1 ? `<label class="f" for="tc-f">${E(ZG.t("Гра"))}</label><select id="tc-f"><option value="">${E(ZG.t("Усі ігри"))}</option>${gids.map((g) => `<option value="${E(g)}"${g === filter ? " selected" : ""}>${E(games[g].t || g)} (${games[g].n})</option>`).join("")}</select>` : `<p class="mute small">${E(ZG.t("Гра"))}: <b>${E(games[gids[0]].t || gids[0])}</b></p>`}
        <div class="tc-sum" id="tc-sum"></div>
      </section>
      <section class="panel tc-tablep">
        <p class="tc-private">${E(ZG.t("Це бачите лише ви. Не публікуйте список — публічне порівняння шкодить мотивації."))}</p>
        <div class="scroll"><table class="tc-table" id="tc-table"></table></div>
        <p class="mute small">${E(ZG.t("Натисніть заголовок стовпця, щоб відсортувати. Залученість учня: свіжість, кількість звітів, майстерність, бейджі. Залученість батьків: кількість і свіжість реакцій."))}</p>
      </section>
      <section class="panel">
        <h3>${E(ZG.t("Звіт для батьківських зборів / школи"))}</h3>
        <p class="mute small">${E(ZG.t("Узагальнені дані без імен."))}</p>
        <pre class="cr-msg" id="tc-meet"></pre>
        <div class="row"><button class="btn sm" id="tc-meetc">${E(ZG.t("Копіювати звіт"))}</button></div>
      </section>
      <section class="panel">
        <h3>${E(ZG.t("Експорт у таблицю (CSV)"))}</h3>
        <p class="mute small">${E(ZG.t("Роздільник — крапка з комою, відкривається в Excel."))}</p>
        <div class="row"><button class="btn ghost sm" id="tc-csvc">${E(ZG.t("Копіювати CSV"))}</button><a class="btn ghost sm" id="tc-csvd" download="zgraya-class.csv">${E(ZG.t("Завантажити CSV"))}</a></div>
      </section>
      <section class="panel">
        <button class="btn ghost sm" id="tc-clear">${E(ZG.t("Очистити дані"))}</button><div id="tc-clearc"></div>
      </section>` : `<section class="panel tc-empty"><p><b>${E(ZG.t("Поки що порожньо."))}</b></p><p class="mute">${E(ZG.t("Створіть гру для класу, надішліть посилання, а отримані звіти вставте вище."))}</p></section>`}

      <a class="panel tc-pro" href="#pro" id="tc-pro"><b>${E(T.name)}</b>
        <span>${E(ZG.t("Автоматичний збір звітів без копіювання, залученість учнів і батьків, експорт — {0}.", ZG.pro.price(cc === "UA" ? "UA" : "EU", "teacher")))}</span>
        <span class="mute small">${E(ZG.t("Зараз усе працює вручну й безкоштовно."))}</span></a>
    </div>`;

    $("#tc-home").onclick = () => ZG.creator ? ZG.creator.nav("home") : (location.href = ZG.base);
    $("#tc-new").onclick = () => { ZG.store.set("zg2:creator", Object.assign(ZG.store.get("zg2:creator", {}), { role: "teacher" })); ZG.creator ? ZG.creator.nav("create") : (location.hash = "#create"); };
    $("#tc-pro").onclick = (e) => { e.preventDefault(); ZG.creator ? ZG.creator.nav("pro") : (location.hash = "#pro"); };
    $("#tc-add").onclick = async () => {
      const btn = $("#tc-add"); btn.disabled = true;
      let text = $("#tc-in").value;
      try { text = await ZG.report.expandText(text); } catch (e) {}
      btn.disabled = false;
      const res = importText(text);
      if (!res.found) { ZG.toast(ZG.t("Не знайшов жодного звіту. Скопіюйте повідомлення повністю — з посиланням або кодом."), true); ZG.haptic("error"); return; }
      ZG.haptic("success");
      ZG.go("teacher");
      ZG.toast(ZG.t("Додано: звітів {0}, реакцій {1}", res.nr, res.na) + (res.dup ? " · " + ZG.t("повторів пропущено: {0}", res.dup) : ""));
    };
    if (!d.r.length && !d.a.length) return;

    if ($("#tc-f")) $("#tc-f").onchange = () => { filter = $("#tc-f").value; ZG.go("teacher"); };
    const rows = buildRows(d, filter);
    const s = summary(rows);
    const pct = (x) => (x == null ? "—" : Math.round(x * 100) + "%");
    $("#tc-sum").innerHTML = [
      [ZG.t("Надіслали звіт"), s.n],
      [ZG.t("Середня майстерність"), pct(s.mas)],
      [ZG.t("Середній рейтинг"), s.rat == null ? "—" : Math.round(s.rat)],
      [ZG.t("Точність прогнозу"), s.accN ? pct(1 - s.acc) : "—"],
      [ZG.t("Батьки залучені"), pct(s.par)],
    ].map(([k, v]) => `<div class="kpi"><b>${E(v)}</b><small>${E(k)}</small></div>`).join("") +
      (s.help ? `<p class="tc-help">${E(ZG.t("Батьки просять допомоги: {0}. Варто поговорити з ними особисто.", s.help))}</p>` : "");

    const drawTable = () => {
      const val = (r, k) => (k === "nick" ? nk(r.nick) : k === "react" ? r.acks.length : k === "acc" ? (r.acc == null ? 99 : r.acc) : r[k]);
      const sorted = rows.slice().sort((a, b) => { const x = val(a, sortKey), y = val(b, sortKey); return (x < y ? -1 : x > y ? 1 : 0) * sortDir; });
      $("#tc-table").innerHTML = `<thead><tr>${COLS.map(([k]) => `<th><button data-k="${k}" aria-sort="${sortKey === k ? (sortDir > 0 ? "ascending" : "descending") : "none"}">${E(colName(k))}${sortKey === k ? (sortDir > 0 ? " ▲" : " ▼") : ""}</button></th>`).join("")}</tr></thead>
        <tbody>${sorted.map((r) => `<tr${r.react === "help" ? ' class="needs"' : ""}>${COLS.map(([k]) => `<td class="c-${k}">${cell(r, k)}</td>`).join("")}</tr>`).join("")}</tbody>`;
      ZG.$$("#tc-table th button").forEach((b) => (b.onclick = () => { const k = b.dataset.k; if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = k === "nick" || k === "acc" ? 1 : -1; } drawTable(); }));
    };
    drawTable();

    const meet = meetingText(s, filter && games[filter] ? games[filter].t : "");
    $("#tc-meet").textContent = meet;
    $("#tc-meetc").onclick = () => ZG.copy(meet);
    const csv = toCSV(rows);
    $("#tc-csvc").onclick = () => ZG.copy(csv);
    $("#tc-csvd").href = "data:text/csv;charset=utf-8," + encodeURIComponent("﻿" + csv);
    $("#tc-clear").onclick = () => {
      $("#tc-clearc").innerHTML = `<div class="tc-confirm" role="alertdialog"><p>${E(ZG.t("Видалити всі звіти й реакції з цього пристрою? Цю дію не можна скасувати."))}</p>
        <div class="row"><button class="btn alt sm" id="tc-y">${E(ZG.t("Так, видалити"))}</button><button class="btn ghost sm" id="tc-n">${E(ZG.t("Скасувати"))}</button></div></div>`;
      $("#tc-y").onclick = () => { ZG.store.del(KEY); filter = null; ZG.go("teacher"); ZG.toast(ZG.t("Дані кабінету видалено")); };
      $("#tc-n").onclick = () => ($("#tc-clearc").innerHTML = "");
    };
  });

  ZG.teacher = { parse, cleanR, cleanA, buildRows, studentEng, parentEng };
})();
