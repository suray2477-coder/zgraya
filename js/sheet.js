/* Шпаргалка: уся гра на одній сторінці A4 для повторення перед контрольною.
   Маршрут: ?g=<гра>&sheet=1 (учень, з персональним виділенням) або &sheet=class (для класу, без виділення).
   Усе формується на пристрої; на сервер іде лише анонімна подія друку. */
(function () {
  const ZG = window.ZG, E = ZG.esc, T = ZG.t;
  const MM = 3.7795; /* px у мм при 96 dpi */
  const PAGE_W = 204, PAGE_H = 277 + 12; /* аркуш на екрані = вміст 190×277 мм + поля 7/6 мм */ /* A4 мінус поля 10 мм */

  const alts = (a) => String(a == null ? "" : a).split("|").map((x) => x.trim()).filter(Boolean).join(" / ");
  const cut = (s, n) => { s = String(s || "").trim(); return s.length > n ? s.slice(0, n - 1).replace(/[\s,.;:–—-]+$/, "") + "…" : s; };
  const lev = (a, b) => {
    if (a === b) return 0;
    const m = a.length, n = b.length; if (!m || !n) return m || n;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  };
  /* хімічна формула з індексами, інакше звичайний текст з емодзі */
  const fmt = (s) => ZG.fmt(String(s));

  /** Пари «легко сплутати». З прогресу (що саме обирали неправильно), інакше — схожі на вигляд відповіді. */
  function confusions(G, P, personal) {
    const out = [], seen = new Set();
    const add = (a, b) => {
      const k = [ZG.norm(a), ZG.norm(b)].sort().join("|");
      if (!a || !b || ZG.norm(a) === ZG.norm(b) && a === b || seen.has(k) || out.length >= 6) return;
      seen.add(k); out.push([a, b]);
    };
    if (personal && P && P.conf) {
      G.p.forEach((p) => { const w = P.conf[ZG.cardKey(p)]; if (w && w[0]) add(alts(p[1]).split(" / ")[0], w[0]); });
    }
    if (out.length < 3) {
      const ans = [...new Set(G.p.map((p) => alts(p[1]).split(" / ")[0]).filter((a) => a.length >= 2 && a.length <= 14 && !/^[\d\s.,:–-]+$/.test(a)))]; /* дати й числа не «плутаємо» */
      for (let i = 0; i < ans.length && out.length < 6; i++)
        for (let j = i + 1; j < ans.length && out.length < 6; j++) {
          const a = ans[i], b = ans[j];
          if (a.toLowerCase() === b.toLowerCase()) { add(a, b); continue; } /* Co ≠ CO */
          const d = lev(a.toLowerCase(), b.toLowerCase());
          if (d === 1 && Math.min(a.length, b.length) <= 8) add(a, b); /* лише справді схожі: одна літера різниці */
        }
    }
    return out;
  }

  function eqHtml(L, R) {
    const c = ZG.solveEq(L, R) || [];
    const side = (arr, off) => arr.map((f, i) => (c[off + i] > 1 ? `<b>${c[off + i]}</b>` : "") + fmt(f)).join(" + ");
    return `${side(L, 0)} → ${side(R, L.length)}`;
  }

  /** Групи карток за темами (g.h = [[індекс першої картки, назва], …]). */
  function groups(G) {
    const h = Array.isArray(G.h) ? G.h.filter((x) => Array.isArray(x) && x[0] >= 0 && x[0] < G.p.length).sort((a, b) => a[0] - b[0]) : [];
    if (!h.length) return [{ t: "", rows: G.p.map((p, i) => i) }];
    const out = [];
    if (h[0][0] > 0) out.push({ t: "", rows: [...Array(h[0][0]).keys()] });
    h.forEach((x, i) => { const end = i + 1 < h.length ? h[i + 1][0] : G.p.length; out.push({ t: String(x[1] || ""), rows: [...Array(end - x[0]).keys()].map((k) => k + x[0]) }); });
    return out.filter((g) => g.rows.length);
  }

  function pageHtml(G, opt, level) {
    const kid = G.ag === "k";
    const hl = opt.hl, hasHl = hl.size > 0;
    const hintN = level >= 1 ? 38 : 60;
    const row = (i) => {
      const p = G.p[i], on = hl.has(i);
      const hint = level >= 3 || (level >= 2 && !on) ? "" : cut(p[2], hintN);
      return `<tr class="${on ? "hl" : ""}"><td class="q">${fmt(p[0])}</td><td class="a">${fmt(alts(p[1]))}${hint ? `<div class="h">${E(hint)}</div>` : ""}</td></tr>`;
    };
    let body;
    if (kid) {
      body = `<div class="sh-kid">${G.p.map((p, i) => `<div class="sh-kc${hl.has(i) ? " hl" : ""}"><div class="kq">${fmt(p[0])}</div><div class="ka">${fmt(alts(p[1]))}</div></div>`).join("")}</div>`;
    } else {
      const gr = groups(G);
      /* одна тема — ділимо навпіл, щоб заповнити дві колонки рівно */
      const halves = gr.length === 1 && !gr[0].t;
      const blocks = halves ? (() => { const r = gr[0].rows, m = Math.ceil(r.length / 2); return [{ t: "", rows: r.slice(0, m) }, { t: "", rows: r.slice(m) }].filter((b) => b.rows.length); })() : gr;
      body = `<div class="sh-cols${halves ? " two" : ""}">${blocks.map((b) => `<section class="sh-topic">${b.t ? `<h3>${E(b.t)}</h3>` : ""}
        <table><thead><tr><th>${E(G.q)}</th><th>${E(G.a)}</th></tr></thead><tbody>${b.rows.map(row).join("")}</tbody></table></section>`).join("")}</div>`;
    }
    const conf = kid ? [] : opt.conf;
    const eqs = !kid && G.e && G.e.length ? G.e.slice(0, 6) : [];
    const sub = [
      G.ex ? T("Тип роботи: {0}.", G.ex) : "",
      hasHl ? T("Жовтим — те, що варто повторити саме тобі.") : "",
      kid ? T("Подивись на картинку й скажи відповідь уголос.") : T("Закрий праву колонку й згадуй, потім перевір себе."),
    ].filter(Boolean).join(" ");
    return `<div class="sh-page${kid ? " kid" : ""}" data-fit="${level}">
      <header class="sh-hd"><div><h1>${E(T("Шпаргалка: {0}", G.t))}</h1><p>${E(sub)}</p></div>${opt.who ? `<div class="sh-who">${E(opt.who)}</div>` : ""}</header>
      ${body}
      ${conf.length || eqs.length ? `<div class="sh-extra">
        ${conf.length ? `<div class="sh-box sh-conf"><b>${E(T("Не сплутай!"))}</b><div>${conf.map((c) => `<span>${fmt(c[0])} ≠ ${fmt(c[1])}</span>`).join("")}</div></div>` : ""}
        ${eqs.length ? `<div class="sh-box sh-eq"><b>${E(T("Розстав коефіцієнти"))}</b>
          <ol><li>${E(T("Маленькі цифри (індекси) не чіпаєш — пишеш лише великі перед формулою."))}</li><li>${E(T("Спершу інші елементи, O і H — останніми."))}</li><li>${E(T("Після кожного кроку перерахуй атоми зліва й справа."))}</li><li>${E(T("Коефіцієнти — найменші цілі числа."))}</li></ol>
          <div class="sh-eqs">${eqs.map((e) => `<div>${eqHtml(e[0], e[1])}</div>`).join("")}</div></div>` : ""}
      </div>` : ""}
      <footer class="sh-ft"><div>${E(kid ? T("Потім пограй у гру — і перевір себе!") : T("Потім пограй у гру — вона повторить усе, що треба:"))}<br><span class="sh-link">${E(opt.linkText)}</span></div>${opt.qr ? `<img class="sh-qr${opt.long ? " big" : ""}" src="${opt.qr}" alt="QR">` : ""}</footer>
    </div>`;
  }

  ZG.sheetHtml = pageHtml; /* для тестів */
  ZG.route("sheet", function () {
    const app = ZG.$("#app");
    const G = ZG.loadGame();
    if (!G) { app.innerHTML = `<div class="panel"><h2>${E(T("Гру не вдалося відкрити"))}</h2><a class="btn" href="./">${E(T("На головну"))}</a></div>`; return; }
    try { ZG.library.add(G); } catch (e) {}
    const forClass = ZG.params.get("sheet") === "class";
    const P = forClass ? null : ZG.progress.load(G.id);
    const played = !!(P && Object.keys(P.cards || {}).length);
    const pro = ZG.pro.can("sheetpro");
    const personal = played && pro;
    /* що виділити: помилки й втікачі; якщо такого забагато — лише ті, де помилок найбільше */
    const hl = new Set();
    if (personal) {
      let idx = G.p.map((p, i) => [i, P.cards[ZG.cardKey(p)]]).filter(([, st]) => st && (st.lapses > 0 || ZG.mastery.isRunaway(st)));
      if (idx.length > G.p.length * 0.5) idx = idx.sort((a, b) => b[1].lapses - a[1].lapses).slice(0, Math.max(3, Math.round(G.p.length * 0.35)));
      idx.forEach(([i]) => hl.add(i));
    }
    const gameUrl = ZG.base + "?g=" + G.raw;
    const nick = P && P.nick ? P.nick : "";
    let myname = ""; try { myname = localStorage.getItem("zg2:myname") || ""; } catch (e) {}
    const st = { sign: false };
    const opt = { hl, conf: confusions(G, P, personal), qr: ZG.qr(gameUrl, 2), linkText: "" };
    const setLink = (u) => { const t = String(u || "").replace(/^https?:\/\//, ""); opt.long = t.length > 48; opt.linkText = opt.long ? T("zgraya.org — скануй QR-код") : t; };
    setLink(ZG.shortNow ? ZG.shortNow(gameUrl) : "");
    const who = () => (forClass ? "" : st.sign && myname ? myname : nick);

    const note = forClass ? T("Шпаргалка для класу: без персонального виділення.")
      : !played ? T("Пограй хоч раз — і шпаргалка виділить жовтим саме твої помилки.")
      : !pro ? T("Персональне виділення помилок і «Не сплутай!» з твоїх відповідей — у Pro.") : "";
    app.innerHTML = `<div class="sh-wrap">
      <div class="sh-bar">
        <button class="btn ghost" id="sh-back">← ${E(T("До меню гри"))}</button>
        <button class="btn" id="sh-print">${E(T("Друкувати / зберегти PDF"))}</button>
        <button class="btn alt" id="sh-share">${E(T("Поділитися"))}</button>
        ${!forClass && myname && pro ? `<label class="sh-sign"><input type="checkbox" id="sh-sign"> ${E(T("Підписати ім'ям"))}</label>` : ""}
      </div>
      ${note ? `<p class="sh-note">${E(note)}${!forClass && played && !pro ? ` <a href="#pro" id="sh-pro">${E(T("Що дає Pro"))}</a>` : ""}</p>` : ""}
      <p class="sh-note mute">${E(T("На iPhone: «Друкувати» → у вікні друку «Поділитися» → «Зберегти у Файли»."))}</p>
      <div class="sh-view"><div class="sh-scale" id="sh-scale"></div></div>
      <p class="sh-note mute" id="sh-pages"></p>
    </div>`;

    const holder = ZG.$("#sh-scale");
    ZG._sheetOpt = opt;
    function render() {
      opt.who = who();
      let level = 0, over = false;
      holder.style.zoom = 1;
      for (; level <= 4; level++) {
        holder.innerHTML = pageHtml(G, opt, level);
        const pg = holder.firstElementChild;
        if (pg.scrollHeight <= PAGE_H * MM + 1) break;
        if (level === 4) over = true;
      }
      const pages = ZG.$("#sh-pages");
      pages.textContent = over ? T("Шпаргалка не вміщається на 1 сторінку — це багато. Краще розділи тему на дві гри.") : "";
      fit();
    }
    function fit() {
      const w = Math.min(window.innerWidth, document.documentElement.clientWidth) - 24;
      holder.style.zoom = Math.min(1, w / (PAGE_W * MM));
    }
    render();
    window.addEventListener("resize", fit);
    if (ZG.short && ZG.shortable && ZG.shortable(gameUrl)) ZG.short(gameUrl).then((u) => { if (u && u !== gameUrl) { setLink(u); opt.qr = ZG.qr(u, 2); render(); } }).catch(() => {});

    const back = () => { if (history.state && history.state.zgsheet) { history.back(); return; } try { history.replaceState(null, "", gameUrl); } catch (e) {} ZG.params = new URLSearchParams(location.search); ZG.go("play"); };
    ZG.$("#sh-back").onclick = back;
    ZG.$("#sh-print").onclick = () => {
      try { ZG.track && ZG.track("share", { kind: "sheet", ch: "print", gid: G.id }); } catch (e) {}
      holder.style.zoom = 1;
      setTimeout(() => { window.print(); setTimeout(fit, 300); }, 50);
    };
    ZG.$("#sh-share").onclick = () => ZG.share(T("Шпаргалка «{0}» — уся тема на одній сторінці. Відкрий і збережи як PDF:", G.t), gameUrl + "&sheet=" + (forClass ? "class" : "1"));
    const sg = ZG.$("#sh-sign"); if (sg) sg.onchange = () => { st.sign = sg.checked; render(); };
    const pl = ZG.$("#sh-pro"); if (pl) pl.onclick = (e) => { e.preventDefault(); location.hash = "#pro"; ZG.go("pro"); };
  });

  /** Відкрити шпаргалку для гри (з меню гри, «Моїх ігор», конструктора). */
  ZG.openSheet = (raw, mode) => {
    const url = ZG.base + "?g=" + raw + "&sheet=" + (mode || "1");
    try { history.pushState({ zgsheet: 1 }, "", url); } catch (e) { location.href = url; return; }
    ZG.params = new URLSearchParams(location.search);
    ZG.go("sheet");
  };
})();
