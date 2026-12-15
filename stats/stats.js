/* Зграя — сторінка статистики для власника. Дані: GET /api/stats (ключ STATS_KEY). */
(function () {
  "use strict";
  const KEY = "zgstats:key";
  const root = document.getElementById("root");
  const tip = document.getElementById("tip");
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  /* 15.12.2026: курси «Підготовки до конкурсів» — що цікаво, а що ні, по кожній темі (етапу).
     view — відкрили сторінку курсу (n — % курсу); play — «Вчитися і грати» (n — тем у грі); play_topic — «Грати весь курс» з окремої теми;
     open — відкрили тему окремо; stage_start — почали етап; round / round_t — завершений раунд гри курсу / окремої теми (n — % правильних); stage_done — етап пройдено;
     quit — кинули раунд (кнопкою чи закрили вкладку; n — відповідей до виходу); leave — вийшли з гри без питання;
     ask_yes / ask_no — «Так, продовжити» / «Не зараз» (n — % етапу); like / dislike — «Тема була цікава?».
     У дужках «уч.» — скільки разів уперше на пристрої (≈ кількість учнів). */
  function courseTable(rows) {
    if (!rows.length) return "";
    const K = [["view", "Сторінка"], ["play", "Вчитися і грати"], ["play_topic", "Весь курс з теми"], ["open", "Тема окремо"], ["stage_start", "Етап почали"], ["round", "Раундів курсу"], ["round_t", "Раундів теми"], ["stage_done", "Етап пройдено"],
      ["quit", "Кинули раунд"], ["leave", "Вийшли"], ["ask_yes", "«Так, продовжити»"], ["ask_no", "«Не зараз»"], ["like", "👍"], ["dislike", "👎"]];
    const by = {}; rows.forEach((r) => { (by[r.route] = by[r.route] || {})[r.kind] = r; });
    const name = (rt) => { const m = /^crs:([a-z0-9]+)(?:\.(\d+))?$/.exec(rt || ""); return m ? m[1] + (m[2] != null ? " · тема " + (+m[2] + 1) : " · курс") : rt; };
    const num = (v) => (v == null ? 0 : v);
    const cell = (x, k) => {
      if (!x) return "";
      const f = num(x.f) ? ` <small>(${num(x.f)} уч.)</small>` : "", n = num(x.n);
      if (k === "round") return `${x.c} <small>(${n}%)</small>${f}`;
      if (k === "quit") return `${x.c} <small>(~${n} відп.)</small>`;
      if (k === "view") return `${x.c} <small>(${n}%)</small>${f}`;
      return String(x.c) + f;
    };
    return `<section class="panel"><h2>Курси: цікаво чи ні</h2><p class="sub">По кожній темі. «Раундів» — у дужках середній % правильних; «уч.» — уперше на пристрої (≈ учнів); «Кинули раунд» — сер. відповідей до виходу</p>
      <div style="overflow-x:auto"><table><thead><tr><th>Тема</th>${K.map(([, h]) => `<th class="n">${esc(h)}</th>`).join("")}</tr></thead><tbody>${Object.keys(by).sort().map((rt) =>
        `<tr><td>${esc(name(rt))}</td>${K.map(([k]) => `<td class="n">${cell(by[rt][k], k)}</td>`).join("")}</tr>`).join("")}</tbody></table></div></section>`;
  }
  const fmt = (n) => Number(n || 0).toLocaleString("uk-UA");
  let days = 30, data = null;

  const KIND = { game_link: "Посилання на гру", game_parents: "Повідомлення батькам (від учителя)", challenge: "Виклик другу", parent_card: "Картка результату батькам",
    report: "Звіт учителю", parent_ack: "Підтвердження батьків учителю", pro_gift: "Подарунок Pro", invite: "Запрошення до «Зграї»", other: "Інше" };
  const CH = { telegram: "Telegram", whatsapp: "WhatsApp", viber: "Viber", native: "Меню «Поділитися» телефону", copy: "Копіювання", qr: "QR-код", "": "—" };
  const ROLE = { teacher: "Учитель", parent: "Батьки", student: "Учень", tutor: "Репетитор", "": "Невідомо" };
  const AGE = { k: "3–6 років", p: "6–11 років", m: "12–15 років", t: "15–18 років", a: "Дорослі", "": "—" };
  const ROUTE = { home: "Головна", create: "Створення гри", play: "Гра", card: "Картка результату", teacher: "Кабінет учителя", pro: "Pro", legal: "Умови й приватність", "": "—" };
  const lbl = (map, k) => (k in map ? map[k] : k || "—");

  /* ---------- вхід ---------- */
  function login(msg) {
    root.innerHTML = `<div class="panel login"><h1>Зграя<small>Статистика використання</small></h1>
      <form id="lf" style="margin-top:18px"><label for="k">Ключ доступу</label>
      <input type="password" id="k" autocomplete="current-password" required>
      <div class="err" id="le">${esc(msg || "")}</div><button class="btn" type="submit">Увійти</button></form></div>`;
    document.getElementById("lf").onsubmit = (e) => { e.preventDefault(); localStorage.setItem(KEY, document.getElementById("k").value.trim()); load(); };
    document.getElementById("k").focus();
  }

  async function load() {
    const key = localStorage.getItem(KEY);
    if (!key) return login();
    let res;
    try { res = await fetch("https://zgraya-api.suray2477.workers.dev/api/stats?days=" + days, { headers: { authorization: "Bearer " + key } }); }
    catch (e) { return login("Немає зʼєднання з сервером."); }
    if (res.status === 401) { localStorage.removeItem(KEY); return login("Ключ не підходить."); }
    if (res.status === 503) return login("Ключ доступу ще не налаштовано на сервері.");
    if (!res.ok) return login("Помилка сервера (" + res.status + "). Спробуйте пізніше.");
    data = await res.json();
    render();
  }

  /* ---------- графіки ---------- */
  /** Горизонтальні смуги (одна серія): [{k, c}] */
  function hbars(rows, map) {
    rows = (rows || []).filter((r) => r.c > 0);
    if (!rows.length) return `<p class="empty">Поки немає даних.</p>`;
    const max = Math.max(...rows.map((r) => r.c));
    return `<div class="hb">${rows.map((r) => {
      const name = map ? lbl(map, r.k) : r.k || "—";
      return `<div class="l" title="${esc(name)}">${esc(name)}</div><div class="t" title="${esc(name)}: ${fmt(r.c)}"><div class="b" style="width:${Math.max(0.5, (88 * r.c) / max)}%"></div><span class="v">${fmt(r.c)}</span></div>`;
    }).join("")}</div>`;
  }
  const sumBy = (rows, key) => { const m = {}; (rows || []).forEach((r) => (m[r[key] || ""] = (m[r[key] || ""] || 0) + r.c)); return Object.entries(m).map(([k, c]) => ({ k, c })).sort((a, b) => b.c - a.c); };

  function dayList() {
    const out = [], now = new Date();
    for (let i = days - 1; i >= 0; i--) { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i)); out.push(d.toISOString().slice(0, 10)); }
    return out;
  }
  const niceMax = (m) => { if (m <= 4) return Math.max(1, m); const p = Math.pow(10, Math.floor(Math.log10(m))); const f = m / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };
  const dShort = (iso) => { const [, m, d] = iso.split("-"); return d + "." + m; };

  /** Стовпчики по днях для однієї події. Ширина — з контейнера. */
  function daily(el, type) {
    const list = dayList(), byDay = {};
    (data.daily || []).filter((r) => r.type === type).forEach((r) => (byDay[r.d] = r.c));
    const vals = list.map((d) => byDay[d] || 0);
    const W = Math.max(260, el.clientWidth || 300), H = 140, L = 30, B = 20, T = 8;
    const max = niceMax(Math.max(...vals, 0)), n = vals.length, step = (W - L) / n, bw = Math.max(1, step - 2);
    const y = (v) => H - B - ((H - B - T) * v) / max;
    const ticks = max >= 2 ? [0, max / 2, max] : [0, max];
    let s = ticks.map((t) => `<line class="gl" x1="${L}" x2="${W}" y1="${y(t)}" y2="${y(t)}"></line><text class="axis" x="${L - 6}" y="${y(t) + 3}" text-anchor="end">${fmt(Math.round(t))}</text>`).join("");
    vals.forEach((v, i) => {
      const x = L + i * step + 1, top = y(v), h = H - B - top, r = Math.min(4, bw / 2, h);
      const bar = v > 0 ? `<path class="bar" d="M${x},${H - B}V${top + r}Q${x},${top} ${x + r},${top}H${x + bw - r}Q${x + bw},${top} ${x + bw},${top + r}V${H - B}Z"></path>` : "";
      s += `<g data-i="${i}"><rect class="hit" x="${L + i * step}" y="${T}" width="${step}" height="${H - B - T}"></rect>${bar}</g>`;
    });
    const lab = [0, Math.floor((n - 1) / 2), n - 1].filter((v, i, a) => a.indexOf(v) === i);
    s += lab.map((i) => `<text class="axis" x="${L + i * step + step / 2}" y="${H - 5}" text-anchor="middle">${dShort(list[i])}</text>`).join("");
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="По днях">${s}</svg>`;
    el.querySelectorAll("g[data-i]").forEach((g) => {
      const i = +g.dataset.i;
      g.addEventListener("mousemove", (e) => { tip.style.display = "block"; tip.innerHTML = `${esc(dShort(list[i]))}: <b>${fmt(vals[i])}</b>`; tip.style.left = e.clientX + 12 + "px"; tip.style.top = e.clientY - 30 + "px"; });
      g.addEventListener("mouseleave", () => (tip.style.display = "none"));
    });
    return { list, vals };
  }

  /* ---------- сторінка ---------- */
  function render() {
    const T = {}; (data.totals || []).forEach((r) => (T[r.type] = r));
    const c = (t) => (T[t] ? T[t].c : 0);
    const shares = c("share"), rounds = c("round_end");
    const shareKinds = sumBy(data.shares, "kind").map((r) => ({ k: r.k, c: r.c }));
    const shareCh = sumBy(data.shares, "channel");
    const sharerRole = sumBy(data.sharers, "role");
    const resultShares = (data.shares || []).filter((r) => ["challenge", "parent_card", "report"].includes(r.kind)).reduce((a, r) => a + r.c, 0);
    const tile = (v, label, extra) => `<div class="tile"><b>${fmt(v)}</b><span>${esc(label)}${extra ? `<br><i>${extra}</i>` : ""}</span></div>`;

    root.innerHTML = `
      <header><h1><a href="/">Зграя</a><small>Статистика використання · оновлено ${esc(new Date(data.generatedAt).toLocaleString("uk-UA"))}</small></h1>
        <div class="controls"><div class="seg" id="rng">${[7, 30, 90, 365].map((d) => `<button data-d="${d}" aria-pressed="${d === days}">${d === 365 ? "Рік" : d + " дн."}</button>`).join("")}</div>
        <button class="btn ghost" id="out">Вийти</button></div></header>

      <div class="tiles">
        ${tile(c("visit"), "Відвідувань")}
        ${tile(c("game_create"), "Створено ігор")}
        ${tile(c("game_open"), "Відкриттів ігор", T.game_open ? fmt(T.game_open.first) + " нових пристроїв" : "")}
        ${tile(rounds, "Зіграно раундів")}
        ${tile(shares, "Натискань «Поділитися»", rounds ? "результатом поділились після " + Math.round((100 * resultShares) / rounds) + "% раундів" : "")}
        ${tile(c("card_open"), "Відкрито карток результату")}
        ${tile(T.teacher_import ? T.teacher_import.n : 0, "Звітів додано в кабінет учителя")}
        ${tile(c("pro_trial"), "Почали пробний Pro", c("pro_activate") ? fmt(c("pro_activate")) + " активували код" : "")}
        ${tile(c("app_build_done"), "Зібрано додатків", c("app_build_start") ? fmt(c("app_build_start")) + " почали збирати" : "")}
        ${tile(c("app_install"), "Встановлень додатка", c("app_open_offline") ? fmt(c("app_open_offline")) + " відкриттів без інтернету" : "")}
        ${tile(c("app_transfer"), "Перенесень на інший пристрій")}
      </div>
      ${courseTable(data.courses || [])}
      ${(data.app || []).length ? `<section class="panel"><h2>Офлайн-додаток</h2><p class="sub">Хто збирає (kid — учень/батьки, teacher — вчитель), де встановлюють, як переносять</p>${hbars((data.app || []).map((r) => ({ k: r.type.replace("app_", "") + (r.kind ? " · " + r.kind : ""), c: r.c })), {})}</section>` : ""}

      <div class="grid g2">
        <section class="panel"><h2>Відвідування</h2><p class="sub">Скільки разів відкривали сайт, по днях (UTC)</p><div class="daily" data-type="visit"></div></section>
        <section class="panel"><h2>Створені ігри</h2><p class="sub">Нові ігри по днях</p><div class="daily" data-type="game_create"></div></section>
        <section class="panel"><h2>Відкриття ігор</h2><p class="sub">Хтось відкрив гру за посиланням</p><div class="daily" data-type="game_open"></div></section>
        <section class="panel"><h2>Поширення</h2><p class="sub">Натискання «Поділитися», месенджерів і копіювання</p><div class="daily" data-type="share"></div></section>
      </div>
      <details class="panel"><summary>Таблиця по днях</summary><div class="scroll" id="dtab"></div></details>

      <div class="grid g3">
        <section class="panel"><h2>Чим діляться</h2><p class="sub">Що саме надсилали</p>${hbars(shareKinds, KIND)}</section>
        <section class="panel"><h2>Через що діляться</h2><p class="sub">Канал поширення</p>${hbars(shareCh, CH)}</section>
        <section class="panel"><h2>Хто ділиться</h2><p class="sub">Роль автора гри, якою поділилися</p>${hbars(sharerRole, ROLE)}</section>
      </div>

      <h2 style="margin:8px 0 10px">Які завдання створюють</h2>
      <div class="grid g3">
        <section class="panel"><h2>Хто створює</h2><p class="sub">Роль автора</p>${hbars(data.byRole, ROLE)}</section>
        <section class="panel"><h2>Для якого віку</h2><p class="sub">Вік гравців</p>${hbars(data.byAge, AGE)}</section>
        <section class="panel"><h2>Країна школи</h2><p class="sub">Як вказав автор</p>${hbars(data.byCountry)}</section>
        <section class="panel"><h2>До якої роботи готуються</h2><p class="sub">Тип контрольної</p>${hbars(data.byExam)}</section>
        <section class="panel"><h2>Звідки приходять</h2><p class="sub">Сайт, з якого перейшли (часто порожньо в месенджерах)</p>${hbars((data.referrers || []).map((r) => ({ k: r.k || "Напряму / невідомо", c: r.c })))}</section>
        <section class="panel"><h2>Розділи сайту</h2><p class="sub">Перегляди розділів</p>${hbars(data.views, ROUTE)}</section>
      </div>

      <section class="panel"><h2>Нові ігри</h2><p class="sub">Створені за період; «Гравців» — інші пристрої, де гру відкрили вперше</p><div class="scroll">${gamesTable(data.newGames, true)}</div></section>
      <section class="panel"><h2>Найактивніші ігри</h2><p class="sub">За кількістю гравців за період (включно з іграми, створеними до запуску статистики)</p><div class="scroll">${gamesTable(data.topGames, false)}</div></section>
      <p class="note">Статистика анонімна: без питань і відповідей, ніків, оцінок, IP-адрес та ідентифікаторів пристроїв. Користувачі, які вимкнули статистику або мають у браузері «Не відстежувати», не враховуються.</p>`;

    root.querySelectorAll("#rng [data-d]").forEach((b) => (b.onclick = () => { days = +b.dataset.d; load(); }));
    document.getElementById("out").onclick = () => { localStorage.removeItem(KEY); login(); };
    drawDaily();
  }

  function drawDaily() {
    const cols = [];
    root.querySelectorAll(".daily").forEach((el) => cols.push([el.closest("section").querySelector("h2").textContent, daily(el, el.dataset.type)]));
    const list = cols[0] ? cols[0][1].list : [];
    const tab = document.getElementById("dtab");
    if (tab) tab.innerHTML = `<table><thead><tr><th>День</th>${cols.map(([h]) => `<th class="n">${esc(h)}</th>`).join("")}</tr></thead><tbody>${list.slice().reverse().map((d, ri) => {
      const i = list.length - 1 - ri;
      return `<tr><td>${esc(d)}</td>${cols.map(([, r]) => `<td class="n">${fmt(r.vals[i])}</td>`).join("")}</tr>`;
    }).join("")}</tbody></table>`;
  }

  function gamesTable(rows, isNew) {
    if (!rows || !rows.length) return `<p class="empty">Поки немає даних.</p>`;
    const head = isNew
      ? `<th>Назва</th><th>Автор</th><th class="n">Карток</th><th>Вік</th><th>Країна</th><th>Робота</th><th>Створено</th><th class="n">Гравців</th><th class="n">Поширень</th>`
      : `<th>Назва</th><th>Автор</th><th class="n">Карток</th><th>Вік</th><th class="n">Гравців</th><th class="n">Відкриттів</th><th class="n">Раундів</th><th class="n">Поширень</th><th class="n">Карток батькам</th>`;
    const body = rows.map((g) => {
      const name = esc(g.title || "Без назви") + (isNew || g.created_here ? "" : `<span class="pill" title="Створено до запуску статистики">раніше</span>`);
      const cards = (g.cards || 0) + (g.equations || 0);
      return isNew
        ? `<tr><td>${name}</td><td>${esc(lbl(ROLE, g.role))}</td><td class="n">${fmt(cards)}</td><td>${esc(lbl(AGE, g.age_group))}</td><td>${esc(g.school_country || "—")}</td><td>${esc(g.exam || "—")}</td><td>${esc(g.created_at ? new Date(g.created_at).toLocaleDateString("uk-UA") : "—")}</td><td class="n">${fmt(g.devices)}</td><td class="n">${fmt(g.shares)}</td></tr>`
        : `<tr><td>${name}</td><td>${esc(lbl(ROLE, g.role))}</td><td class="n">${fmt(cards)}</td><td>${esc(lbl(AGE, g.age_group))}</td><td class="n">${fmt(g.devices)}</td><td class="n">${fmt(g.opens)}</td><td class="n">${fmt(g.rounds)}</td><td class="n">${fmt(g.shares)}</td><td class="n">${fmt(g.cards_opened)}</td></tr>`;
    }).join("");
    return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
  }

  let rt = 0;
  window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => data && drawDaily(), 150); });
  load();
})();
