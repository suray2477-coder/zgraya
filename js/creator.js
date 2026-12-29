/* Зграя 2 — головна (маршрут "home") і конструктор гри (маршрут "create"). */
(function () {
  "use strict";
  const ZG = window.ZG;
  if (!ZG) return;
  const E = ZG.esc;
  const $ = (s, r) => ZG.$(s, r);

  /* ================= спільне ================= */
  const hasGameParam = () => !!(ZG.params.get("g") || ZG.params.get("card"));
  /** Навігація між сторінками (hashchange для #create/#teacher/#pro/#legal обробляє legal.js). */
  function nav(name) {
    const h = name === "home" ? "" : "#" + name;
    if (hasGameParam()) { location.href = ZG.base + h; return; }
    if (name === "home") {
      if (location.hash && history.state && history.state.zgh) { history.back(); return; }
      if (location.hash) { try { history.pushState(null, "", ZG.base + location.search); } catch (e) {} }
      ZG.go("home"); return;
    }
    if (location.hash === h) ZG.go(name);
    else {
      location.hash = h;
      setTimeout(() => { if (!ZG.$("[data-route=" + name + "]") && location.hash === h) ZG.go(name); }, 80);
    }
  }
  /* «Назад» до порожнього хешу → головна. */
  window.addEventListener("hashchange", () => {
    if (!location.hash && !hasGameParam() && ZG.params.get("teacher") == null && !(ZG.consent && ZG.consent.ok && !ZG.consent.ok())) ZG.go("home");
  });

  /** Множина: uk/ru/custom — 3 форми, en — 2. Форми передавати вже перекладеними. */
  function plural(n, one, few, many) {
    if (ZG.lang === "en") return n + " " + (n === 1 ? one : many);
    const m10 = n % 10, m100 = n % 100;
    return n + " " + (m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many);
  }
  const nCards = (n) => plural(n, ZG.t("картка"), ZG.t("картки"), ZG.t("карток"));
  const nEqs = (n) => plural(n, ZG.t("рівняння"), ZG.t("рівняння"), ZG.t("рівнянь"));
  const nRun = (n) => plural(n, ZG.t("втікач"), ZG.t("втікачі"), ZG.t("втікачів"));
  const ago = (ts) => {
    if (!ts) return "";
    const d = Math.floor((ZG.now() - ts) / ZG.DAY);
    return d <= 0 ? ZG.t("сьогодні") : d === 1 ? ZG.t("вчора") : ZG.t("{0} дн. тому", d);
  };
  const locale = () => (ZG.lang === "en" ? "en-GB" : ZG.lang === "ru" ? "ru" : "uk-UA");
  const fmtDate = (ts) => { try { return new Date(ts).toLocaleDateString(locale(), { day: "numeric", month: "short" }); } catch (e) { return new Date(ts).toISOString().slice(0, 10); } };

  /** Чіп статусу Pro у шапці. */
  function proChip() {
    const el = $("#topright"); if (!el) return;
    const s = ZG.pro.state();
    let txt, cls;
    if (s.until > ZG.now()) { txt = ZG.t("Pro"); cls = "on"; }
    else {
      const l = ZG.pro.trialLeft();
      /* на вузькому екрані — коротко, щоб не тиснути лого й кнопку «Меню» */
      if (l > 0) { txt = window.innerWidth < 430 ? ZG.t("Pro · {0} дн.", l) : ZG.t("Pro · пробний, {0} дн.", l); cls = "trial"; } else { txt = ZG.t("Безкоштовно"); cls = "free"; }
    }
    el.innerHTML = `<a class="zg-prochip ${cls}" href="#pro" id="zg-prochip">${E(txt)}</a>`;
    $("#zg-prochip").onclick = (e) => { e.preventDefault(); nav("pro"); };
  }
  /* Pro щойно ввімкнули або вимкнули (від'єднали пристрій) — оновлюємо позначку без перезавантаження */
  document.addEventListener("zg:pro", () => { if ($("#zg-prochip")) proChip(); });
  /** Перекласти підписи кнопок, які генерує ядро (ZG.shareButtons). */
  function localizeShare(id) {
    const b = document.getElementById(id); if (!b) return;
    const c = b.querySelector("[data-sh=copy]"); if (c) c.textContent = ZG.t("Копіювати");
  }
  /** Тема гравця (якщо дозволена), інакше за віком: до 12 — kids, далі arena. */
  const myTheme = () => ZG.myTheme();
  const rerenderFoot = () => { if (ZG.renderFoot) { try { ZG.renderFoot(); } catch (e) {} } };

  ZG.creator = { nav, proChip, ago, plural, fmtDate, localizeShare, locale, sampleIds: () => allSampleIds() };

  /* ================= ПРИКЛАДИ =================
     По 3 приклади на вікову групу (гуманітарний, точні науки, творчість) з js/samples.js.
     Українська й російська — за програмою української школи, інші мови — європейські приклади.
     Набір підбирається за віком профілю й мовою; приклади іншого набору без прогресу прибираються.
     Зміст колод — навчальний матеріал, тому не перекладається. */
  const LEGACY_SAMPLE_IDS = ["vjht42", "5ju2ck", "1o0n1ld", "1dn9qc4"];
  const sampleRegion = () => {
    if (ZG.lang === "uk" || ZG.lang === "ru") return "ua";
    /* приклади мовою інтерфейсу, якщо є такий набір (12.12.2026: нідерландські), інакше англійські */
    const c = ZG.lang === "custom" ? ZG.customPack().code || "" : "";
    return c && ZG.SAMPLE_SETS && ZG.SAMPLE_SETS[c] ? c : "eu";
  };
  const sampleAge = () => { const a = ZG.profile.get().age; return ZG.AGES[a] ? a : "p"; };
  /** Стабільний об'єкт гри-прикладу (той самий raw → той самий id на кожному пристрої). */
  function sampleGame(s, ag) {
    const pr = ZG.parseMaterial(s.text);
    const g = { v: 2, t: s.t, au: "", r: "student", ag, cc: s.cc || "XX", ex: s.ex || "", q: s.q, a: s.a, cs: s.cs ? 1 : 0, p: pr.pairs, e: pr.eqs };
    if (pr.heads && pr.heads.length) g.h = pr.heads;
    if (pr.task) g.tk = pr.task; /* «Завдання: …» — малеча чує його перед раундом */
    if (pr.lang && pr.pairs.some((c) => Array.isArray(c[4]))) { g.l = pr.lang; g.tl = "uk"; } /* двомовний приклад: переклад українською */
    const raw = ZG.enc(g);
    return Object.assign(g, { raw, id: ZG.hash(raw), dir: s.d });
  }
  const sampleCache = {};
  function sampleSet(reg, ag) {
    const k = reg + ":" + ag;
    if (!sampleCache[k]) sampleCache[k] = ((ZG.SAMPLE_SETS && ZG.SAMPLE_SETS[reg] && ZG.SAMPLE_SETS[reg][ag]) || []).map((s) => sampleGame(s, ag));
    return sampleCache[k];
  }
  const samples = () => sampleSet(sampleRegion(), sampleAge());
  const sampleIds = () => samples().map((g) => g.id);
  let allIdsCache = null;
  /** Усі id прикладів (усі набори + старі), щоб упізнати приклад у «Моїх іграх». */
  function allSampleIds() {
    if (allIdsCache) return allIdsCache;
    const ids = LEGACY_SAMPLE_IDS.slice();
    Object.keys(ZG.SAMPLE_SETS || {}).forEach((reg) => Object.keys(ZG.SAMPLE_SETS[reg]).forEach((ag) => sampleSet(reg, ag).forEach((g) => ids.push(g.id))));
    return (allIdsCache = ids);
  }
  /** Напрям прикладу за id (для позначки в списку). */
  function sampleDir(id) {
    for (const k in sampleCache) { const g = sampleCache[k].find((x) => x.id === id); if (g) return g.dir; }
    return "";
  }
  /** Додає відсутні приклади поточного набору в кінець «Моїх ігор» (власні ігри лишаються вгорі). */
  function addSamples() {
    const lib = ZG.library.list(), have = lib.map((x) => x.id);
    const add = samples().filter((g) => have.indexOf(g.id) < 0).map((g) => ({ id: g.id, raw: g.raw, t: g.t, ts: ZG.now() }));
    if (add.length) ZG.store.set("zg2:lib", lib.concat(add).slice(0, 43));
  }
  /** Набір прикладів змінився (вік або мова): прибрати чужі приклади без прогресу й додати свої. */
  function seedSamples() {
    const key = sampleRegion() + ":" + sampleAge();
    if (ZG.store.get("zg2:samples:key", "") === key) return;
    const keep = sampleIds(), all = allSampleIds();
    /* приклади іншого віку/мови прибираємо зі списку; прогрес лишається в пам'яті й повернеться разом із набором */
    ZG.store.set("zg2:lib", ZG.library.list().filter((x) => all.indexOf(x.id) < 0 || keep.indexOf(x.id) >= 0));
    addSamples();
    ZG.store.set("zg2:samples:key", key);
  }
  function removeGame(id) {
    ZG.store.set("zg2:lib", ZG.library.list().filter((x) => x.id !== id));
    ZG.store.del(ZG.progress.key(id));
  }

  /* ================= ГОЛОВНА ================= */
  /* 20.12.2026 (рішення власника): ролі «Вчитель» немає — збережену роль teacher читаємо як «Репетитор» */
  const ROLE_KEYS = ["student", "parent", "tutor"];
  const roleName = (k) => ({ student: ZG.t("Учень"), parent: ZG.t("Батьки"), teacher: ZG.t("Вчитель"), tutor: ZG.t("Репетитор") }[k] || ZG.t("Учень"));
  const validRole = (r) => (r === "teacher" ? "tutor" : ROLE_KEYS.indexOf(r) >= 0 ? r : "student");
  /** Ім'я бачить лише власник пристрою: окремий ключ, не потрапляє ні в звіти, ні в картки, ні в посилання. */
  const NAME_KEY = "zg2:myname";
  const myName = () => String(ZG.store.get(NAME_KEY, "") || "");

  /* Улюблені ігри й предмети (06.12): на головній — лише вони, решта в повному списку */
  const FAV = "zg2:fav";
  const favs = () => { const f = ZG.store.get(FAV, null) || {}; return { g: Array.isArray(f.g) ? f.g : [], s: Array.isArray(f.s) ? f.s : [] }; };
  const isFav = (kind, id) => favs()[kind].indexOf(id) >= 0;
  const toggleFav = (kind, id) => { const f = favs(), i = f[kind].indexOf(id); if (i >= 0) f[kind].splice(i, 1); else f[kind].unshift(id); ZG.store.set(FAV, f); return i < 0; };
  const starBtn = (kind, id, name) => { const on = isFav(kind, id); return `<button type="button" class="fav-star" data-fav="${kind}" data-fid="${E(id)}" aria-pressed="${on}" aria-label="${E(on ? ZG.t("Прибрати з улюблених: {0}", name) : ZG.t("В улюблені: {0}", name))}">${on ? "★" : "☆"}</button>`; };
  /** «Українська мова: антоніми» → верхній рядок «Українська мова», назва «Антоніми» (06.12: назва гри нижче за предмет) */
  function splitTitle(t, sbInfo) {
    t = String(t || "").trim();
    const m = t.match(/^(.{2,40}?)\s*[:—–]\s+(.{2,})$/);
    if (m) return { top: m[1], name: m[2].charAt(0).toUpperCase() + m[2].slice(1) };
    return { top: sbInfo ? sbInfo.name : "", name: t };
  }

  function libRow(x, sids) {
    const g = ZG.dec(x.raw);
    if (!g || !Array.isArray(g.p)) return "";
    const href = ZG.libLink(x);
    const n = g.p.length + (Array.isArray(g.e) ? g.e.length : 0);
    const has = ZG.store.get(ZG.progress.key(x.id), null);
    let stats;
    if (has) {
      const s = ZG.progress.summary(g, ZG.progress.load(x.id));
      const pct = Math.round(s.masteryPct * 100);
      stats = `<span class="lib-rating"><b>${s.rating}</b><i class="lg" style="--lg:${E(s.league.color)}">${E(ZG.t(s.league.name))}</i></span>
        <span class="lib-m"><small>${E(ZG.t("Майстер {0}/{1}", s.master, s.total))}</small><span class="bar"><i style="width:${pct}%"></i></span></span>
        <span class="lib-run${s.runaways ? "" : " zero"}">${E(nRun(s.runaways))}</span>`;
    } else {
      stats = `<span class="lib-new">${E(ZG.gt("Ще не грав", "Ще не грала", "Ще без гри"))}</span>`;
    }
    const isSample = sids.indexOf(x.id) >= 0, dir = isSample ? sampleDir(x.id) : "";
    const sb = ZG.subjectInfo(ZG.subjectOf(x.id, g));
    const sbSel = `<select class="lib-sb" data-sb="${E(x.id)}" aria-label="${E(ZG.t("Предмет"))}"><option value="">${E(sb ? sb.emo + " " + sb.name : ZG.t("＋ предмет"))}</option>${ZG.SUBJECTS.map((s) => `<option value="${s[0]}">${s[2]} ${E(ZG.t(s[1]))}</option>`).join("")}</select>`;
    const tt = splitTitle(g.t || x.t || "", sb);
    return `<div class="lib-item" data-id="${E(x.id)}">${starBtn("g", x.id, g.t || x.t || "")}<a class="lib-row" href="${E(href)}">
      <span class="lib-main">${tt.top ? `<span class="lib-top">${sb ? sb.emo + " " : ""}${E(tt.top)}</span>` : ""}<b>${g.pv ? "🔒 " : ""}${E(tt.name)}</b>
        ${isSample ? `<span class="lib-chips"><i class="lib-chip">${E(ZG.t("приклад"))}</i>${dir && ZG.SAMPLE_DIRS ? `<i class="lib-chip">${E(ZG.t(ZG.SAMPLE_DIRS[dir]))}</i>` : ""}</span>` : ""}
        <small class="mute">${E(nCards(n))}${g.au ? " · " + E(g.au) : ""} · ${E(ago(x.ts))}${g.pv && x.pk ? ` · <span class="lib-pk">${E(ZG.t("код {0}", x.pk))}</span>` : ""}</small></span>
      <span class="lib-stats">${stats}</span><span class="lib-go" aria-hidden="true"></span></a>
      <div class="lib-act">${isSample ? "" : sbSel}<a class="lib-del lib-sheet" href="${E(ZG.libLink(x, { sheet: ["teacher", "tutor"].indexOf(validRole(ZG.profile.get().role)) >= 0 ? "class" : 1 }))}">📄 ${E(ZG.t("Шпаргалка"))}</a>${g.pv && x.pk ? `<button type="button" class="lib-del" data-pvs="${E(x.id)}">↗ ${E(ZG.t("Надіслати учням"))}</button>` : ""}<button type="button" class="lib-del" data-del="${E(x.id)}">${E(ZG.t("Видалити"))}</button></div></div>`;
  }

  /** Розбирає вставлене посилання або «сирий» код гри. */
  function parseLinkInput(s) {
    s = String(s || "").trim();
    if (!s) return null;
    const c = (s.match(/[?&]c=([A-Za-z0-9+\-$_]+)/) || [])[1];
    let m = s.match(/[?&#]g=([A-Za-z0-9+\-$_]+)/);
    if (m) return { g: m[1], c };
    m = s.match(/[?&]card=([A-Za-z0-9+\-$_]+)/);
    if (m) return { card: m[1] };
    const code = s.replace(/\s+/g, "");
    if (/^[A-Za-z0-9+\-$_]{8,}$/.test(code)) { const g = ZG.dec(code); if (g && Array.isArray(g.p)) return { g: code }; }
    return null;
  }

  /** Рядки для перекладу на «Іншу мову». */
  function stringsToTranslate() {
    const s = Array.isArray(window.ZG_STRINGS) && window.ZG_STRINGS.length ? window.ZG_STRINGS
      : window.ZG_STRINGS && !Array.isArray(window.ZG_STRINGS) && Object.keys(window.ZG_STRINGS).length ? Object.keys(window.ZG_STRINGS)
      : Object.keys((ZG.I18N && ZG.I18N.en) || {});
    const o = {};
    s.forEach((k) => { if (typeof k === "string" && k) o[k] = k; });
    return o;
  }

  const LANG_CHOICES = ["Español", "Italiano", "Nederlands", "Português", "Deutsch", "Polski", "Français", "Русский"];
  function renderLangPanel(box) {
    const pack = ZG.customPack();
    const want = ZG.store.get("zg2:langwant", ""), curCode = pack.code || ZG.autoLangByName(want);
    box.innerHTML = `<div class="lang-custom">
      <p class="mute small">${E(ZG.t("Обери мову — Зграя перекладе інтерфейс автоматично."))}</p>
      <div class="seg lc-auto" role="group" aria-label="${E(ZG.t("Мова"))}">${Object.keys(ZG.AUTO_LANGS).map((c) => `<button type="button" data-c="${c}" aria-pressed="${c === curCode && ZG.lang === "custom"}">${E(ZG.AUTO_LANGS[c])}</button>`).join("")}</div>
      <p class="mute small lc-st" id="lc-st" role="status"></p>
      <details class="lc-own"${pack.name && !pack.code ? " open" : ""}><summary>${E(ZG.t("Своя мова або власний переклад (JSON)"))}</summary>
      <p class="mute small">${E(ZG.t("Немає твоєї мови? Будь-який AI-чат перекладе інтерфейс за хвилину."))}</p>
      <div class="seg lc-chips" role="group" aria-label="${E(ZG.t("Назва мови"))}">${LANG_CHOICES.map((n) => `<button type="button" data-n="${E(n)}">${E(n)}</button>`).join("")}</div>
      <label class="f" for="lc-name">${E(ZG.t("Назва мови"))}</label>
      <input id="lc-name" maxlength="30" value="${E(pack.name || ZG.store.get("zg2:langwant", "") || "")}" placeholder="${E(ZG.t("Напр.: Nederlands, Polski, Deutsch"))}">
      <ol class="lc-steps">
        <li>${E(ZG.t("Скопіюй запит і встав його в AI-чат."))}</li>
        <li>${E(ZG.t("Скопіюй відповідь (JSON) і встав у поле нижче."))}</li>
      </ol>
      <button class="btn alt sm" id="lc-copy">${E(ZG.t("Скопіювати запит для AI"))}</button>
      <label class="f" for="lc-json">${E(ZG.t("Переклад (JSON)"))}</label>
      <textarea id="lc-json" rows="5" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder='{"…": "…"}'></textarea>
      <div class="row"><button class="btn sm" id="lc-save">${E(ZG.t("Увімкнути переклад"))}</button>
      ${pack.name && Object.keys(pack.dict || {}).length ? `<button class="btn ghost sm" id="lc-use">${E(ZG.t("Увімкнути збережений: {0}", pack.name))}</button>` : ""}</div>
      <p class="lc-err bad small" id="lc-err" role="alert"></p></details></div>`;
    const err = (t) => { $("#lc-err").textContent = t; if (t) ZG.haptic("error"); };
    let busy = false;
    ZG.$$(".lc-auto button").forEach((b) => (b.onclick = async () => {
      if (busy) return;
      const code = b.dataset.c, st = $("#lc-st");
      const cached = ZG.customPack();
      if (cached.code === code && cached.v === ZG.i18nHash(ZG.i18nStrings()) && Object.keys(cached.dict || {}).length) { enable(cached.name, cached.dict, cached); return; }
      busy = true;
      ZG.$$(".lc-auto button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      st.textContent = ZG.t("Перекладаю… Перший раз це може зайняти до хвилини.");
      try {
        const pk = await ZG.i18nFetch(code);
        st.textContent = "";
        enable(pk.name, pk.dict, pk);
        setTimeout(() => ZG.toast(ZG.t("Мову увімкнено: {0} ({1} рядків)", pk.name, Object.keys(pk.dict).length)), 50);
      } catch (e) {
        const fb = ZG.i18nFallback(code);
        enable(fb.name, fb.dict, fb);
        setTimeout(() => ZG.toast(ZG.t("Переклад ще готується. Поки інтерфейс англійською, мова підтягнеться автоматично.")), 50);
      }
      busy = false;
    }));
    ZG.$$(".lc-chips button").forEach((b) => (b.onclick = () => { $("#lc-name").value = b.dataset.n; ZG.$$(".lc-chips button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); err(""); }));
    $("#lc-copy").onclick = () => {
      const name = $("#lc-name").value.trim();
      if (!name) { err(ZG.t("Спершу напиши назву мови.")); $("#lc-name").focus(); return; }
      const src = stringsToTranslate();
      if (!Object.keys(src).length) { err(ZG.t("Список рядків для перекладу ще не готовий у цій версії.")); return; }
      err("");
      const prompt = ZG.t("Переклади інтерфейс навчальної гри для дітей з української на мову: «{0}».", name) + "\n" +
        ZG.t("Перекладай лише ЗНАЧЕННЯ, ключі залиш без змін. Фрагменти у фігурних дужках з цифрою всередині залиш як є. Пиши коротко, дружньо, для школярів.") + "\n" +
        ZG.t("Поверни тільки JSON, без пояснень і без форматування Markdown.") + "\n\n" + JSON.stringify(src, null, 0);
      ZG.copy(prompt);
    };
    const enable = (name, dict, full) => {
      ZG.store.set("zg2:langpack", full || { name, dict });
      ZG.setLang("custom");
      rerenderFoot();
      renderHome();
    };
    $("#lc-save").onclick = () => {
      const name = $("#lc-name").value.trim();
      if (!name) { err(ZG.t("Спершу напиши назву мови.")); return; }
      let txt = $("#lc-json").value.trim();
      const a = txt.indexOf("{"), b = txt.lastIndexOf("}");
      if (a < 0 || b <= a) { err(ZG.t("Не бачу JSON. Скопіюй відповідь AI повністю, від першої фігурної дужки до останньої.")); return; }
      txt = txt.slice(a, b + 1);
      let obj;
      try { obj = JSON.parse(txt); } catch (e) { err(ZG.t("JSON пошкоджений. Попроси AI повторити відповідь лише у форматі JSON.")); return; }
      if (!obj || typeof obj !== "object" || Array.isArray(obj)) { err(ZG.t("Очікую об'єкт JSON із перекладами.")); return; }
      const dict = {};
      Object.keys(obj).forEach((k) => { if (typeof obj[k] === "string" && obj[k].trim() && k.length < 2000) dict[k] = obj[k].replace(/[<>]/g, ""); });
      const src = stringsToTranslate(), known = Object.keys(src);
      const hit = known.length ? Object.keys(dict).filter((k) => src[k]).length : Object.keys(dict).length;
      if (!hit) { err(ZG.t("У перекладі немає жодного знайомого рядка. Перевір, що AI не змінив ключі.")); return; }
      enable(name, dict);
      setTimeout(() => ZG.toast(ZG.t("Мову увімкнено: {0} ({1} рядків)", name, hit)), 50);
    };
    if ($("#lc-use")) $("#lc-use").onclick = () => enable(pack.name, pack.dict);
  }

  /* ---------- файл → рядки матеріалу ---------- */
  const HEAD_RE = /^(слово|переклад|word|translation|meaning|woord|vertaling|питання|запитання|відповідь|пояснення|вопрос|ответ|объяснение|question|answer|explanation|hint|term|definition|vraag|antwoord|uitleg|begrip|frage|antwort|pytanie|odpowiedź|otázka|odpověď)$/i;
  /** Рядки таблиці → «кол1 ; кол2 ; кол3». Перший рядок-заголовок стає підписами колонок. */
  function rowsToMaterial(rows) {
    rows = rows.map((r) => (Array.isArray(r) ? r : []).map((c) => String(c == null ? "" : c).replace(/\s*\r?\n\s*/g, " ").replace(/;/g, ",").trim()))
      .map((r) => { while (r.length && !r[r.length - 1]) r.pop(); return r; })
      .filter((r) => r.some(Boolean));
    let head = null;
    if (rows.length > 1 && rows[0].length >= 2 && HEAD_RE.test(rows[0][0]) && HEAD_RE.test(rows[0][1])) head = rows.shift();
    const lines = rows.map((r) => r.filter((c, i) => c || i < 2).slice(0, 3).join(" ; "));
    return { text: lines.join("\n"), q: head ? head[0] : "", a: head ? head[1] : "" };
  }
  /** Простий розбір CSV з лапками. */
  function parseDelimited(text, d) {
    const rows = []; let row = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
      if (ch === '"' && !cell) q = true;
      else if (ch === d) { row.push(cell); cell = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  function textToMaterial(text, ext) {
    text = String(text || "").replace(/^﻿/, "");
    const sample = text.split(/\r?\n/).slice(0, 20).join("\n");
    if (ext === "tsv" || /\t/.test(sample)) return rowsToMaterial(parseDelimited(text, "\t"));
    if (ext === "csv") {
      const sc = (sample.match(/;/g) || []).length, cm = (sample.match(/,/g) || []).length;
      return rowsToMaterial(parseDelimited(text, sc >= cm ? ";" : ","));
    }
    return { text: text.replace(/\r\n?/g, "\n").trim(), q: "", a: "" };
  }
  /** UTF-8, а якщо файл зі старого Excel — windows-1251. */
  function decodeText(buf) {
    try { return new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch (e) {
      try { return new TextDecoder("windows-1251").decode(buf); } catch (e2) { return new TextDecoder().decode(buf); }
    }
  }
  const XLSX_URL = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
  let xlsxLoading = null;
  function loadXLSX() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (xlsxLoading) return xlsxLoading;
    xlsxLoading = new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = XLSX_URL; s.async = true;
      const to = setTimeout(() => { xlsxLoading = null; rej(new Error("timeout")); }, 20000);
      s.onload = () => { clearTimeout(to); window.XLSX ? res(window.XLSX) : (xlsxLoading = null, rej(new Error("no XLSX"))); };
      s.onerror = () => { clearTimeout(to); xlsxLoading = null; s.remove(); rej(new Error("load")); };
      document.head.appendChild(s);
    });
    return xlsxLoading;
  }
  /* ---------- Word (.docx) і OpenDocument (.odt): zip без бібліотек ---------- */
  async function unzipEntry(buf, want) {
    const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer);
    let e = u8.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error("zip");
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
    for (let k = 0; k < n; k++) {
      const method = dv.getUint16(p + 10, true), csz = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + el + cl;
      if (name !== want) continue;
      const lnl = dv.getUint16(off + 26, true), lel = dv.getUint16(off + 28, true);
      const data = u8.subarray(off + 30 + lnl + lel, off + 30 + lnl + lel + csz);
      if (method === 0) return new TextDecoder().decode(data);
      if (typeof DecompressionStream === "undefined") throw new Error("old");
      return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    }
    return "";
  }
  /** Текст документа: абзаци — рядками, таблиці — рядками з табуляцією між клітинками (як таблиця «питання ; відповідь»). */
  function docXmlToText(xml, odt) {
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const P = odt ? ["p", "h"] : ["p"], TR = odt ? "table-row" : "tr", TC = odt ? "table-cell" : "tc";
    const ln = (el) => el.localName;
    const textOf = (node) => {
      let t = "";
      node.childNodes.forEach((c) => {
        if (c.nodeType === 3) { if (odt) t += c.nodeValue; return; }
        if (c.nodeType !== 1) return;
        const n = ln(c);
        if (!odt && n === "t") t += c.textContent;
        else if (n === "tab") t += " ";
        else if (n === "br" || n === "line-break") t += " ";
        else if (odt && n === "s") t += " ";
        else t += textOf(c);
      });
      return t;
    };
    const out = [];
    const walk = (node) => {
      node.childNodes.forEach((c) => {
        if (c.nodeType !== 1) return;
        const n = ln(c);
        if (n === TR) {
          const cells = [...c.childNodes].filter((x) => x.nodeType === 1 && ln(x) === TC).map((x) => textOf(x).replace(/\s+/g, " ").trim());
          if (cells.some(Boolean)) out.push(cells.join("\t"));
        } else if (P.indexOf(n) >= 0) { const t = textOf(c).replace(/[ \u00a0]+/g, " ").trim(); if (t) out.push(t); }
        else walk(c);
      });
    };
    walk(doc.documentElement);
    return out.join("\n");
  }
  async function readMaterialFile(file) {
    const ext = (String(file.name).split(".").pop() || "").toLowerCase();
    if (file.size > 5 * 1024 * 1024) throw new Error(ZG.t("Файл завеликий (більше 5 МБ)."));
    if (ext === "xlsx" || ext === "xls") {
      let X;
      try { X = await loadXLSX(); } catch (e) { throw new Error(ZG.t("Не вдалося завантажити читач Excel. Перевір інтернет або збережи таблицю як CSV.")); }
      const wb = X.read(new Uint8Array(await file.arrayBuffer()), { type: "array" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      return rowsToMaterial(X.utils.sheet_to_json(ws, { header: 1, blankrows: false, defval: "", raw: false }));
    }
    if (ext === "docx" || ext === "odt") {
      let xml = "";
      try { xml = await unzipEntry(await file.arrayBuffer(), ext === "odt" ? "content.xml" : "word/document.xml"); } catch (e) { throw new Error(ZG.t("Не вдалося прочитати документ. Збережи його ще раз як .docx або скопіюй текст у поле «Матеріал».")); }
      const text = docXmlToText(xml, ext === "odt");
      if (!text.trim()) throw new Error(ZG.t("У документі не знайшлося тексту."));
      return Object.assign(textToMaterial(text, "txt"), { doc: true });
    }
    if (ext === "doc" || ext === "rtf" || ext === "pdf") throw new Error(ZG.t("Цей формат поки не читається. Збережи документ як .docx (у Word: Файл → Зберегти як → Документ Word) або скопіюй текст у поле «Матеріал»."));
    if (["txt", "csv", "tsv", "text"].indexOf(ext) < 0) throw new Error(ZG.t("Цей тип файлу не підходить. Підходять: .txt, .csv, .tsv, .xlsx, .docx"));
    return textToMaterial(decodeText(await file.arrayBuffer()), ext);
  }

  /* ---------- профіль на головній ---------- */
  const ui = { profOpen: null, themeOpen: false, linkOpen: false, custom: false, advOpen: false };
  const langLabel = (l) => (l === "custom" ? ZG.customPack().name || ZG.t("Інша мова") : ZG.LANGS[l]);

  /* Обов'язкові для «Готово» (рішення власника 20.12): мова, країна навчання, вік, «Я». Мова є завжди;
     стиль теж: одразу вибрано початковий стиль Зграї (рішення власника 25.12), «Готово» його зберігає. */
  function profMissing() {
    const pr = ZG.profile.get(), m = [];
    if (!(pr.cc && ZG.COUNTRIES[pr.cc])) m.push(["cc", ZG.t("Країна навчання")]);
    if (!ZG.AGES[pr.age]) m.push(["age", ZG.t("Вік")]);
    if (ROLE_KEYS.indexOf(pr.role === "teacher" ? "tutor" : pr.role) < 0) m.push(["role", ZG.t("хто користуватиметься телефоном")]);
    return m;
  }

  /** «Про себе» відкрите: перший вхід або натиснули на згорнутий рядок. Поки воно відкрите, решти блоків на головній не видно. */
  const profOpen = () => !ZG.profile.get().setup || !!ui.profEdit;
  function profileHTML() {
    const pr = ZG.profile.get(), nm = myName();
    const role = pr.role ? validRole(pr.role) : "";
    const theme = myTheme();
    /* після «Готово» блок згортається в рядок; дотик до рядка відкриває його знову, без кнопки «Змінити» (рішення власника 26.12) */
    if (!profOpen()) {
      const who = nm || pr.nick, ageN = ZG.AGES[pr.age] ? ZG.AGES[pr.age].replace(/[^0-9–]/g, "") : "";
      const sum = [who, pr.age === "a" ? "18+" : ageN, role ? roleName(role) : ""].filter(Boolean).join(" · ");
      return `<section class="panel prof mini strip" id="h-prof"><button type="button" class="pf-strip" id="pf-edit" aria-expanded="false">
        <span class="pf-ava" aria-hidden="true">${E((who || "?").trim().charAt(0).toUpperCase() || "?")}</span>
        <span class="pf-sum"><b>${E(ZG.t("Про себе"))}</b><small class="mute">${E(sum)}</small></span>
        <span class="pf-chev" aria-hidden="true">›</span></button></section>`;
    }
    const seg = (name, items, cur) => `<div class="seg pf-seg pf-${name}" role="group" data-pf="${name}">${items.map(([k, label]) => `<button type="button" data-v="${E(k)}" aria-pressed="${k === cur}">${E(label)}</button>`).join("")}</div>`;
    const langs = ["uk", "en", "custom"].map((l) => [l, langLabel(l)]);
    const ages = Object.keys(ZG.AGES).map((k) => [k, k === "a" ? "18+" : ZG.AGES[k].replace(/[^0-9–]/g, "")]);
    const roles = ROLE_KEYS.map((k) => [k, roleName(k)]);
    const genders = [["m", ZG.t("Хлопець")], ["f", ZG.t("Дівчина")]], g0 = ZG.gender();
    const hasSound = !!(ZG.sound && typeof ZG.sound.settingsUI === "function");
    const ccSet = !!(pr.cc && ZG.COUNTRIES[pr.cc]), ccCur = ccSet ? pr.cc : "";
    const miss = ui.profMiss || [];
    const M = (k) => (miss.indexOf(k) >= 0 ? " pf-miss" : "");
    /* перший вхід: мова, стиль, країна, вік, роль, звертання, ім'я; нік і звук — за кнопкою «Ще» (нік згенерується сам) */
    const X = !pr.setup && !ui.more ? " hidden" : "";
    return `<section class="panel prof" id="h-prof">
      <div class="pf-h"><h2>${E(pr.setup ? ZG.t("Про себе") : ZG.t("Привіт! Розкажи про себе"))}</h2>${pr.setup ? "" : `<p class="mute small">${E(ZG.t("Це займе 10 секунд. Можна змінити будь-коли."))}</p>`}</div>
      <fieldset class="pf-fs">
      <div class="pf-row"><span class="pf-l">${E(ZG.t("Мова"))}</span>${seg("lang", langs, ui.custom ? "custom" : ZG.lang)}</div>
      <div id="h-langc"></div>
      <div class="pf-row"><span class="pf-l">${E(ZG.t("Стиль"))}</span>
        <button type="button" class="pf-style" id="pf-style" aria-expanded="${ui.themeOpen}"><span class="sw sw-${E(theme)}"></span><b>${E(ZG.t(ZG.THEMES[theme]))}</b><i>${E(ui.themeOpen ? ZG.t("Сховати") : "›")}</i></button></div>
      <div id="pf-themes" class="pf-themes"${ui.themeOpen ? "" : " hidden"}></div>
      <div class="pf-row pf-cc${M("cc")}"><label class="pf-l" for="pf-cc">${E(ZG.t("Країна навчання"))}</label>
        <select id="pf-cc">${ccSet ? "" : `<option value="" selected disabled>${E(ZG.t("— обери країну —"))}</option>`}${Object.keys(ZG.COUNTRIES).map((k) => `<option value="${k}"${k === ccCur ? " selected" : ""}>${E(ZG.t(k === "XX" ? "Інша країна" : ZG.COUNTRIES[k].name))}</option>`).join("")}</select></div>
      <label class="ck pf-ua"${!ccSet || ccCur === "UA" ? ' style="display:none"' : ""}><input type="checkbox" id="pf-ua"${pr.ua ? " checked" : ""}> <span>${E(ZG.t("Також навчаюсь в українській школі"))}</span></label>
      <div class="pf-row${M("age")}"><span class="pf-l">${E(ZG.t("Вік"))}</span>${seg("age", ages, pr.age)}</div>
      <div class="pf-blk${M("role")}"><span class="pf-l">${E(ZG.t("Хто користуватиметься телефоном?"))}</span>${seg("role", roles, role)}</div>
      <div class="pf-blk"><div class="pf-lh"><span class="pf-l">${E(ZG.t("Звертання"))}</span><button type="button" class="pf-link pf-gnone" id="pf-gnone" aria-pressed="${!g0}">${E(ZG.t("Не вказувати"))}</button></div>${seg("gender", genders, g0)}</div>
      <div class="pf-names">
        <div><label class="f" for="pf-name">${E(ZG.t("Ім'я (можна не писати)"))}</label>
          <input id="pf-name" maxlength="30" autocomplete="off" value="${E(nm)}" placeholder="${E(ZG.t("Як тебе звати?"))}">
          <small class="pf-note">${E(ZG.t("Бачиш лише ти, нікуди не надсилається."))}</small></div>
        <div${X}><div class="pf-lh"><label class="f" for="pf-nick">${E(ZG.t("Нік у грі"))}</label><button type="button" class="pf-link" id="pf-rnd">${E(ZG.t("Згенерувати"))}</button></div>
          <input id="pf-nick" maxlength="20" autocapitalize="none" autocorrect="off" spellcheck="false" value="${E(pr.nick || "")}" placeholder="${E(ZG.t("Напр.: ЗорянийЛис-27"))}">
          <small class="pf-note">${E(ZG.t("Його бачать друзі. Без справжнього імені й телефону."))}</small></div>
      </div>
      ${X ? `<button type="button" class="pf-more" id="pf-more" aria-expanded="false">${E(ZG.t("Ще: нік, звук"))} ›</button>` : ""}
      ${hasSound ? `<div class="pf-row pf-sound"${X}><span class="pf-l">${E(ZG.t("Звук"))}</span><div id="pf-sound"></div></div>` : ""}
      </fieldset>
      ${miss.length ? `<p class="pf-err" role="alert">${E(ZG.t("Обери: {0}", (ui.profMissL || []).join(", ")))}</p>` : ""}
      <button type="button" class="btn wide pf-done" id="pf-done">${E(ZG.t("Готово"))}</button></section>`;
  }

  /** Роль і вік без анкети: кнопка «Грає дитина» на екрані входу (28.12). Вік гравців нової гри змінюється так само, як в анкеті. */
  function setWho(role, age) {
    const was = validRole(ZG.profile.get().role);
    ZG.profile.set({ role, age });
    const s = Object.assign(ZG.store.get("zg2:creator", {}), { role }); syncAg(s, role, age, was); ZG.store.set("zg2:creator", s);
  }
  /** Pro-стиль: на «Тарифи», а звідти кнопкою «Залишитися на безкоштовній» — назад туди ж (рішення 27.12). where: "prof" — анкета, "tune" — вікно «Стиль і складність». */
  const toPlans = (where) => { ui.backTo = { w: where, edit: !!ui.profEdit, more: !!ui.more }; nav("pro"); };
  /* «Назад» дає і popstate, і hashchange — головна малюється двічі поспіль, тож пам'ятаємо повернення ще пів секунди */
  const cameBack = (where) => {
    const b = ui.backTo; if (!b) return null;
    if (ZG.lastRoute === "pro") b.at = b.at || Date.now();
    if (!b.at || Date.now() - b.at > 600) { ui.backTo = null; return null; }
    return b.w === where ? b : null;
  };
  function bindProfile() {
    if ($("#pf-edit")) { $("#pf-edit").onclick = () => { ui.profEdit = true; renderProfile(); window.scrollTo(0, 0); const f = $("#h-prof button[aria-pressed=true]"); if (f) f.focus({ preventScroll: true }); }; return; }
    $("#pf-done").onclick = () => {
      const m = profMissing();
      if (m.length) {
        ui.profMiss = m.map((x) => x[0]); ui.profMissL = m.map((x) => x[1]);
        renderProfile();
        ZG.toast(ZG.t("Обери: {0}", ui.profMissL.join(", ")), true); /* рядок під полями ховається за липкою «Готово» */
        const first = ZG.$("#h-prof .pf-miss"); if (first) first.scrollIntoView({ block: "center", behavior: "smooth" });
        ZG.haptic && ZG.haptic("error");
        return;
      }
      const p = ZG.profile.get();
      if (!p.nick) ZG.profile.set({ nick: ZG.randomNick() });
      if (!p.theme) ZG.profile.set({ theme: myTheme() });
      ZG.profile.set({ setup: 1 });
      ui.profEdit = false; ui.themeOpen = false; ui.custom = false; ui.profMiss = null; ui.profMissL = null;
      renderHome(); window.scrollTo(0, 0);
      { const f = $("#pf-edit"); if (f) f.focus({ preventScroll: true }); }
      ZG.haptic("success");
    };
    const clearMiss = (k) => { if (ui.profMiss && ui.profMiss.indexOf(k) >= 0) { const i = ui.profMiss.indexOf(k); ui.profMiss.splice(i, 1); ui.profMissL.splice(i, 1); const row = k === "cc" ? ZG.$("#h-prof .pf-cc") : null; if (row) row.classList.remove("pf-miss"); const e = ZG.$("#h-prof .pf-err"); if (e) { if (ui.profMiss.length) e.textContent = ZG.t("Обери: {0}", ui.profMissL.join(", ")); else e.remove(); } } };
    ZG.$$("[data-pf] button").forEach((b) => (b.onclick = () => {
      const kind = b.parentNode.dataset.pf, v = b.dataset.v, gate0 = !!(ZG.needSignIn && ZG.needSignIn());
      if (kind === "lang") {
        if (v === "custom") { ui.custom = true; ZG.$$("[data-pf=lang] button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); renderLangPanel($("#h-langc")); return; }
        ui.custom = false; ZG.setLang(v); rerenderFoot(); renderHome(); return;
      }
      if (kind === "age") {
        ZG.profile.set({ age: v });
        /* вік гравців нової гри = вік з анкети лише для учня: батьки й репетитори роблять гру дітям, а не «Дорослим» (26.12) */
        { const s = ZG.store.get("zg2:creator", {}); syncAg(s, validRole(ZG.profile.get().role), v); ZG.store.set("zg2:creator", s); }
        ZG.setTheme(myTheme());
        clearMiss("age");
      }
      if (kind === "gender") { ZG.profile.set({ gender: v === "m" || v === "f" ? v : "" }); const gn = $("#pf-gnone"); if (gn) gn.setAttribute("aria-pressed", "false"); renderLib(); }
      if (kind === "role") {
        const was = validRole(ZG.profile.get().role);
        ZG.profile.set({ role: v });
        { const s = Object.assign(ZG.store.get("zg2:creator", {}), { role: v }); if (was !== v) syncAg(s, v, ZG.profile.get().age, was); ZG.store.set("zg2:creator", s); }
        clearMiss("role");
        renderExtra();
      }
      ZG.$$("button", b.parentNode).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      /* роль чи вік перемкнули між дорослим і дитиною: головна інша (вхід для дорослих, 20.12) */
      if ((kind === "age" || kind === "role") && gate0 !== !!(ZG.needSignIn && ZG.needSignIn())) return renderHome();
      if (kind === "age" || kind === "role") renderProfile();
    }));
    if (ui.custom) renderLangPanel($("#h-langc"));
    /* примітка під полем, раз показана, не ховається: інакше кнопки нижче тікають з-під пальця (26.12) */
    ZG.$$(".pf-names input").forEach((i) => i.addEventListener("focus", () => i.parentNode.classList.add("seen")));
    const nm = $("#pf-name");
    nm.oninput = () => ZG.store.set(NAME_KEY, nm.value.replace(/[<>]/g, "").slice(0, 30));
    const nk = $("#pf-nick");
    nk.oninput = () => ZG.profile.set({ nick: ZG.cleanNick(nk.value) });
    nk.onchange = () => { const c = ZG.cleanNick(nk.value); if (c !== nk.value.trim()) { const none = !c && nk.value.trim(); nk.value = c; ZG.toast(none ? ZG.t("Цей нік не підходить. Обери інший: без лайки, телефонів, посилань і @") : ZG.t("Нік без телефонів, посилань і @"), !!none); } ZG.profile.set({ nick: c }); };
    $("#pf-cc").onchange = () => {
      const cc = ZG.COUNTRIES[$("#pf-cc").value] ? $("#pf-cc").value : "UA";
      ZG.profile.set({ cc });
      ZG.store.set("zg2:creator", Object.assign(ZG.store.get("zg2:creator", {}), { cc }));
      const ua = ZG.$(".pf-ua"); if (ua) ua.style.display = cc === "UA" ? "none" : "";
      const ph = ZG.$('#pf-cc option[value=""]'); if (ph) ph.remove();
      clearMiss("cc");
    };
    $("#pf-ua").onchange = () => ZG.profile.set({ ua: $("#pf-ua").checked });
    $("#pf-gnone").onclick = () => { ZG.profile.set({ gender: "" }); ZG.$$("[data-pf=gender] button").forEach((x) => x.setAttribute("aria-pressed", "false")); $("#pf-gnone").setAttribute("aria-pressed", "true"); renderLib(); };
    if ($("#pf-more")) $("#pf-more").onclick = () => { ui.more = true; renderProfile(); const f = $("#pf-nick"); if (f) f.focus(); };
    $("#pf-rnd").onclick = () => { const n = ZG.randomNick(); nk.value = n; ZG.profile.set({ nick: n }); };
    $("#pf-style").onclick = () => { ui.themeOpen = !ui.themeOpen; renderProfile(); };
    if (ui.themeOpen) ZG.themePicker($("#pf-themes"), () => { ui.themeOpen = false; renderProfile(); }, myTheme(), () => toPlans("prof"));
    if ($("#pf-sound")) { try { ZG.sound.settingsUI($("#pf-sound"), { noCustom: true }); } catch (e) { const r = $(".pf-sound"); if (r) r.remove(); } }
  }
  function renderProfile() {
    const box = $("#h-prof"); if (!box) return;
    box.outerHTML = profileHTML();
    { const h = $(".zg-home"); if (h) h.classList.toggle("pf-open", profOpen()); }
    bindProfile();
  }

  /* ---------- «Зробити гру» ---------- */
  /* Піктограми в стилі телефона (лінійні SVG): камера, документ, посилання */
  const ICO = {
    cam: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.2-1.8c.3-.4.7-.7 1.2-.7h3c.5 0 .9.3 1.2.7L15.9 6h1.6A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5z"/><circle cx="12" cy="12.5" r="3.4"/></svg>',
    doc: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.5h6.5L18 8v11a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19V5a1.5 1.5 0 0 1 1-1.5z"/><path d="M13.5 3.5V8H18M9 12h6M9 15.5h6"/></svg>',
    link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
  };
  /** Налаштування «За Зграєю» (рішення власника 06.12): середня складність, стандартна кількість, картинки для малечі за змістом, звук увімкнено на максимум. */
  function applyAutoSettings() {
    const st = ZG.store.get("zg2:creator", {});
    st.pc = "std"; st.pd = "norm"; st.pt = "short"; delete st.pi; st.fun = 0; /* «Стандартні» вимикають і веселу гру (28.12) */
    ZG.store.set("zg2:creator", st);
    if (ZG.sound) { try { ZG.sound.setEnabled(true); ZG.sound.setVolume(1); } catch (e) {} }
  }
  /** «Весела гра: Ні / Так» — головна й вікно «Стиль і складність»; той самий st.fun, що й прапорець у «Розширених налаштуваннях» конструктора. */
  const funRow = (on) => `<div class="sw-row"><span class="sw-l">😄 ${E(ZG.t("Весела гра"))}</span><div class="seg cr-sw" role="group" aria-label="${E(ZG.t("Весела гра"))}" data-fun="1"><button type="button" data-v="" aria-pressed="${!on}">${E(ZG.t("Ні"))}</button><button type="button" data-v="1" aria-pressed="${!!on}">${E(ZG.t("Так"))}</button></div>
    <small class="mute sw-note">${E(ZG.t("У кожній картці буде один дотепний варіант відповіді."))}</small></div>`;
  const bindFun = (root, set) => ZG.$$("[data-fun] button", root).forEach((b) => (b.onclick = () => { set(b.dataset.v ? 1 : 0); ZG.$$("button", b.parentNode).forEach((x) => x.setAttribute("aria-pressed", String(x === b))); }));
  /** Зміна з вікна «Стиль і складність» на головній: зі «Стандартних» переходимо на «Розширені». */
  const tuneSave = (k, v) => { const s0 = ZG.store.get("zg2:creator", {}); if (s0.mset !== "adv") { s0.pc = "std"; s0.pd = "norm"; s0.pt = "short"; delete s0.pi; s0.fun = 0; } s0[k] = v; s0.mset = "adv"; ZG.store.set("zg2:creator", s0); };
  /* предмет, обраний для попередньої гри, до нової не переходить: інакше AI пише «Мистецтво» і для хімії (29.12) */
  const sbOld = (st) => !st.sbFresh && !!(st.made || !ZG.store.get("zg2:creator:v4", 0));
  function makeHTML() {
    const st = ZG.store.get("zg2:creator", {}); if (sbOld(st)) { st.sb = ""; st.msb = "auto"; }
    const msb = st.msb === "own" ? "own" : "auto", mset = st.mset === "adv" ? "adv" : "auto", mt = st.mt === "own" ? "own" : "auto";
    const two = (k, cur, a, b) => `<div class="seg mk-seg" role="group" data-mk="${k}"><button type="button" data-v="${a[0]}" aria-pressed="${cur === a[0]}">${E(a[1])}</button><button type="button" data-v="${b[0]}" aria-pressed="${cur === b[0]}">${E(b[1])}</button></div>`;
    const L = swLabels(), ag = st.ag || (ZG.profile.get().age || "m");
    const sw = (key, vals, title) => `<div class="sw-row"><span class="sw-l">${E(title)}</span><div class="seg cr-sw" role="group" aria-label="${E(title)}" data-msw="${key}">${vals.map((v, i) =>
      `<button type="button" data-v="${v}" aria-pressed="${(key === "pi" ? piOf(Object.assign({ ag }, st)) : st[key] || { pc: "std", pd: "norm", pt: "short" }[key]) === v}">${E(L[key][i][0])}${L[key][i][1] ? `<small>${E(L[key][i][1])}</small>` : ""}</button>`).join("")}</div></div>`;
    return `<section class="panel mk" id="h-make">
      <h2 class="mk-h">${E(ZG.t("Зробити гру"))}</h2>
      ${tuneBtn("mk-tune")}
      <div class="mk-blk"><span class="mk-l">${E(ZG.t("Назва гри"))}</span>${two("mt", mt, ["auto", ZG.t("За Зграєю")], ["own", ZG.t("Власна")])}
        <div class="mk-more" id="mk-tbox"${mt === "own" ? "" : " hidden"}><input id="mk-t" maxlength="60" aria-label="${E(ZG.t("Назва гри"))}" placeholder="${E(ZG.t("Напр.: Тема 5, контрольна в п'ятницю"))}" value="${E(mt === "own" && !st.made ? st.t || "" : "")}"></div>
        <p class="mk-hint mute small" id="mk-th"${mt === "auto" ? "" : " hidden"}>${E(ZG.t("Назву візьмемо з матеріалу — потім можна змінити."))}</p></div>
      <div class="mk-blk"><span class="mk-l">${E(ZG.t("Предмет"))}</span>${two("msb", msb, ["auto", ZG.t("За Зграєю")], ["own", ZG.t("Власний")])}
        <div class="mk-more" id="mk-sbbox"${msb === "own" ? "" : " hidden"}><select id="mk-sb" aria-label="${E(ZG.t("Предмет"))}"><option value="">${E(ZG.t("— обери предмет —"))}</option>${ZG.SUBJECTS.map((x) => `<option value="${x[0]}"${x[0] === st.sb ? " selected" : ""}>${x[2]} ${E(ZG.t(x[1]))}</option>`).join("")}</select></div>
        <p class="mk-hint mute small" id="mk-sbh"${msb === "auto" ? "" : " hidden"}>${E(ZG.t("Зграя сама визначить предмет із матеріалу — потім можна виправити."))}</p></div>
      <div class="mk-blk"><span class="mk-l">${E(ZG.t("Налаштування карток"))}</span>${two("mset", mset, ["auto", ZG.t("Стандартні")], ["adv", ZG.t("Розширені")])}
        <p class="mk-hint mute small" id="mk-seth"${mset === "auto" ? "" : " hidden"}>${E(ZG.t("Середня складність, озвучка на повну гучність, для малечі — малюнки там, де вони потрібні."))}</p>
        ${mset === "adv" && !ui.advOpen ? (() => {
          /* згорнуто, як «Про себе»: короткий підсумок, дотик відкриває (12.12.2026, без «Змінити» з 26.12) */
          const cur = (key, vals) => { const v = key === "pi" ? piOf(Object.assign({ ag }, st)) : st[key] || { pc: "std", pd: "norm", pt: "short" }[key]; const i = Math.max(0, vals.indexOf(v)); return L[key][i][0]; };
          const sum = [cur("pc", PC), cur("pd", PD), cur("pt", PT), cur("pi", PI)].concat(st.fun ? [ZG.t("Весела гра")] : []).join(" · ");
          return `<button type="button" class="mk-advsum" id="mk-advedit" aria-expanded="false" aria-label="${E(ZG.t("Розширені") + ": " + sum)}"><small class="mute">${E(sum)}</small><span class="pf-chev" aria-hidden="true">›</span></button>`;
        })() : ""}
        <div class="mk-more mk-adv" id="mk-adv"${mset === "adv" && ui.advOpen ? "" : " hidden"}>
          ${sw("pc", PC, ZG.t("Кількість питань"))}
          ${sw("pd", PD, ZG.t("Складність"))}
          ${sw("pt", PT, ZG.t("Скорочення тексту"))}
          ${sw("pi", PI, ZG.t("Картинки"))}
          ${funRow(st.fun)}
          ${ZG.sound && ZG.sound.settingsUI ? `<div id="mk-voice"></div>` : ""}
          <button type="button" class="btn wide mk-advok" id="mk-advok">${E(ZG.t("Готово"))}</button>
        </div></div>
      <div class="mk-ways">
        <button type="button" class="btn mk-way mk-way1" id="mk-sheet"><span class="mk-ico">${ICO.cam}</span><b>${E(ZG.t("З аркуша"))}</b></button>
        <button type="button" class="mk-way" id="mk-file-way"><span class="mk-ico">${ICO.doc}</span><b>${E(ZG.t("З файлу"))}</b></button>
        <button type="button" class="mk-way" id="mk-link"><span class="mk-ico">${ICO.link}</span><b>${E(ZG.t("За посиланням"))}</b></button>
      </div></section>`;
  }
  /* ---------- стиль і складність на будь-якому етапі створення (рішення власника 26.12) ---------- */
  const tuneBtn = (id) => `<button type="button" class="btn ghost sm cr-tune" id="${id}" aria-haspopup="dialog">🎨 ${E(ZG.t("Стиль і складність"))}</button>`;
  let tuneClose = null;
  /** o: get()/set(v) — складність карток, fun()/setFun(v) — «Весела гра», adv() — відкрити «Розширені налаштування» (лише кроки створення),
      done() — після закриття. Стиль — той самий, що в «Про себе». */
  function tuneSheet(o) {
    if (tuneClose) return;
    const L = swLabels().pd, cur = o.get(), prev = document.activeElement;
    const d = document.createElement("div"); d.className = "s-blvp s-gs"; d.id = "cr-ts";
    d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-labelledby", "cr-ts-h");
    d.innerHTML = `<div class="s-blvp-bg"></div><div class="s-blvp-box">
      <div class="s-gs-top"><h3 id="cr-ts-h">${E(ZG.t("Стиль і складність"))}</h3><button type="button" class="btn ghost sm" id="cr-ts-x" aria-label="${E(ZG.t("Закрити"))}">✕</button></div>
      <section><h4>${E(ZG.t("Складність"))}</h4><div class="seg s-gs-dif" role="group" aria-label="${E(ZG.t("Складність"))}">${PD.map((v, i) => `<button type="button" data-tpd="${v}" aria-pressed="${v === cur}">${E(L[i][0])}</button>`).join("")}</div>
        <p class="mute small">${E(ZG.t("Діє на картки, які AI ще зробить. Під час гри складність теж можна змінити — кнопка ⚙️."))}</p>
        ${o.setFun ? funRow(o.fun()) : ""}
        ${o.adv ? `<button type="button" class="btn ghost wide sm" id="cr-ts-adv">⚙️ ${E(ZG.t("Розширені налаштування"))}</button>` : ""}</section>
      <section><h4>${E(ZG.t("Стиль"))}</h4><div id="cr-ts-th"></div></section>
      <div class="s-gs-ok"><button type="button" class="btn wide" id="cr-ts-ok">${E(ZG.t("Готово"))}</button></div></div>`;
    document.body.appendChild(d);
    const release = ZG.trapFocus(d);
    const close = () => {
      if (tuneClose !== close) return;
      tuneClose = null; d.remove(); release(); document.removeEventListener("keydown", esc, true);
      if (prev && prev.isConnected) { try { prev.focus({ preventScroll: true }); } catch (e) {} }
      if (o.done) o.done();
    };
    const esc = (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
    document.addEventListener("keydown", esc, true);
    tuneClose = close;
    d.querySelector(".s-blvp-bg").onclick = d.querySelector("#cr-ts-x").onclick = d.querySelector("#cr-ts-ok").onclick = close;
    d.querySelectorAll("[data-tpd]").forEach((b) => (b.onclick = () => { o.set(b.dataset.tpd); d.querySelectorAll("[data-tpd]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); }));
    if (o.setFun) bindFun(d, o.setFun);
    { const a = d.querySelector("#cr-ts-adv"); if (a) a.onclick = () => { close(); o.adv(); }; }
    const th = d.querySelector("#cr-ts-th"); ZG.themePicker(th, null, myTheme(), () => { o.done = null; close(); toPlans("tune"); });
    d.querySelector("#cr-ts-x").focus({ preventScroll: true });
  }
  function renderMake() { const box = $("#h-make"); if (!box) return; box.outerHTML = makeHTML(); bindMake(); }
  function bindMake() {
    $("#mk-tune").onclick = () => tuneSheet({
      get: () => { const s0 = ZG.store.get("zg2:creator", {}); return s0.mset === "adv" && s0.pd || "norm"; },
      set: (v) => tuneSave("pd", v),
      fun: () => { const s0 = ZG.store.get("zg2:creator", {}); return s0.mset === "adv" && !!s0.fun; }, setFun: (v) => tuneSave("fun", v),
      done: () => { renderMake(); const b = $("#mk-tune"); if (b) b.focus({ preventScroll: true }); } });
    ZG.$$("[data-mk] button").forEach((b) => (b.onclick = () => {
      const k = b.parentNode.dataset.mk, v = b.dataset.v, st = ZG.store.get("zg2:creator", {});
      st[k] = v;
      if (k === "msb") st.sbFresh = 1;
      if (k === "msb" && v === "auto") { st.sb = ""; st.sbAuto = 1; }
      if (k === "msb" && v === "own" && $("#mk-sb")) { st.sb = $("#mk-sb").value; st.sbAuto = st.sb ? 0 : 1; }
      ZG.store.set("zg2:creator", st);
      if (k === "mset" && v === "auto") applyAutoSettings();
      ZG.$$("button", b.parentNode).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      if (k === "msb") { $("#mk-sbbox").hidden = v !== "own"; $("#mk-sbh").hidden = v !== "auto"; }
      if (k === "mt") {
        const s2 = ZG.store.get("zg2:creator", {}); s2.tAuto = v === "own" ? 0 : 1; s2.t = v === "own" ? $("#mk-t").value.trim() : ""; if (v === "own" && s2.t) s2.tFresh = 1; ZG.store.set("zg2:creator", s2);
        $("#mk-tbox").hidden = v !== "own"; $("#mk-th").hidden = v !== "auto"; if (v === "own") $("#mk-t").focus();
      }
      if (k === "mset") { ui.advOpen = v === "adv"; renderMake(); }
    }));
    if ($("#mk-t")) $("#mk-t").oninput = () => { const s2 = ZG.store.get("zg2:creator", {}); s2.t = $("#mk-t").value.replace(/[<>]/g, "").slice(0, 60); s2.tAuto = 0; s2.mt = "own"; s2.tFresh = 1; ZG.store.set("zg2:creator", s2); };
    if ($("#mk-sb")) $("#mk-sb").onchange = () => { const st = ZG.store.get("zg2:creator", {}); st.sb = $("#mk-sb").value; st.msb = "own"; st.sbFresh = 1; st.sbAuto = st.sb ? 0 : 1; ZG.store.set("zg2:creator", st); };
    ZG.$$("[data-msw] button").forEach((b) => (b.onclick = () => {
      const st = ZG.store.get("zg2:creator", {}); st[b.parentNode.dataset.msw] = b.dataset.v; ZG.store.set("zg2:creator", st);
      ZG.$$("button", b.parentNode).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    }));
    bindFun($("#h-make"), (v) => { const st = ZG.store.get("zg2:creator", {}); st.fun = v; ZG.store.set("zg2:creator", st); });
    if ($("#mk-advedit")) $("#mk-advedit").onclick = () => { ui.advOpen = true; renderMake(); const a = $("#mk-adv"); if (a) { const f = a.querySelector("button"); if (f) f.focus(); } };
    if ($("#mk-advok")) $("#mk-advok").onclick = () => { ui.advOpen = false; renderMake(); ZG.haptic("success"); const m = $("#h-make"); if (m) m.scrollIntoView({ block: "nearest", behavior: "smooth" }); };
    if ($("#mk-voice")) { try { ZG.sound.settingsUI($("#mk-voice"), { customOnly: true }); } catch (e) { $("#mk-voice").remove(); } }
    $("#mk-sheet").onclick = () => { const s0 = ZG.store.get("zg2:creator", {}); if (s0.src) { delete s0.src; delete s0.srcName; } if (s0.tF) { if (s0.t === s0.tF) s0.t = ""; delete s0.tF; } /* назва з файлу — лише для гри з файлу (26.12) */ ZG.store.set("zg2:creator", s0); ui.crStep = 2; nav("create"); };
    $("#mk-file-way").onclick = () => { ui.way = "file"; ui.crStep = 2; nav("create"); };
    $("#mk-link").onclick = () => nav("openlink");
  }

  const FILE_ACCEPT = ".txt,.csv,.tsv,.xlsx,.docx,.odt,text/plain,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.oasis.opendocument.text,application/msword";
  /* ---------- «З файлу»: вибір файлу тепер у своєму блоці конструктора ---------- */
  async function importFile(fi, busy) {
    const f = fi.files && fi.files[0]; if (!f) return;
    busy.textContent = ZG.t("Читаю файл…");
    try {
      const m = await readMaterialFile(f);
      const r = ZG.parseMaterial(m.text);
      const name = String(f.name).replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim().slice(0, 60);
      /* назва з файлу не стирає власну; tF — щоб прибрати її, якщо гру з файлу так і не створили (26.12) */
      const fileTitle = (n) => { const s = ZG.store.get("zg2:creator", {}), t = (s.t || "").trim(); return t && !s.tAuto && t !== s.tF && (!s.made || s.tFresh) ? { tF: "" } : { t: n, tF: n }; };
      const docTask = (t) => { const ls = t.split("\n").map(x => x.trim()).filter(Boolean); const isRow = (x) => /\t| ; /.test(x); const tl = ls.filter(isRow).length; const prose = ls.filter(x => !isRow(x) && x.length > 40).length; return tl === 0 || prose >= 3 || tl < ls.length * 0.6; };
      const isTask = m.doc ? docTask(m.text) : r.pairs.length + r.eqs.length < 2; /* Word: завдання/конспект (навіть із таблицями) → через AI-чат; лише чиста таблиця → картки */
      if (m.text && isTask && m.text.length > 30) {
        /* документ із завданням/конспектом, а не готові картки → текст іде в запит для AI */
        const st0 = Object.assign(ZG.store.get("zg2:creator", {}), { text: "" }, fileTitle(name), { cs: null, src: m.text.slice(0, 15000), srcName: f.name, made: 0 });
        ZG.store.set("zg2:creator", st0); ZG.store.set("zg2:creator:v3", 1); /* інакше конструктор очистить поля як «після створеної гри» */
        busy.textContent = ""; ui.way = "file"; ui.crStep = 2; ZG.go("create");
        setTimeout(() => ZG.toast(ZG.t("Текст із файлу додано в запит для AI — скопіюй його й встав у AI-чат")), 150);
        fi.value = ""; return;
      }
      if (!m.text || (!r.pairs.length && !r.eqs.length)) throw new Error(ZG.t("У файлі не знайшлося рядків «питання ; відповідь». Потрібні хоча б дві колонки."));
      const st = Object.assign(ZG.store.get("zg2:creator", {}), { text: m.text }, fileTitle(name), { cs: null, made: 0 });
      ZG.store.set("zg2:creator:v3", 1);
      if (m.q) st.q = m.q.slice(0, 24); if (m.a) st.a = m.a.slice(0, 24);
      ZG.store.set("zg2:creator", st);
      busy.textContent = "";
      ui.way = "file"; ui.crStep = 3; ZG.go("create");
      setTimeout(() => ZG.toast(ZG.t("З файлу: {0}", nCards(r.pairs.length + r.eqs.length))), 120);
    } catch (e) {
      busy.textContent = "";
      ZG.toast((e && e.message) || ZG.t("Не вдалося прочитати файл."), true); ZG.haptic("error");
    }
    fi.value = "";
  }


  /* ---------- «Сьогодні повторити»: картки, що чекають повтору в усіх іграх (інтервали WAIT) ---------- */
  function todayHTML() {
    const rows = [];
    ZG.library.list().forEach((x) => {
      const raw = ZG.store.get(ZG.progress.key(x.id), null); if (!raw) return;
      const p = ZG.progress.load(x.id), ks = Object.keys(p.cards || {});
      const due = ks.filter((k) => p.cards[k] && p.cards[k].seen > 0 && ZG.mastery.isDue(p.cards[k])).length;
      if (due > 0) rows.push({ x, due });
    });
    if (!rows.length) return `<div id="h-today" hidden></div>`;
    rows.sort((a, b) => b.due - a.due);
    const total = rows.reduce((a, r) => a + r.due, 0);
    const list = rows.slice(0, 3).map((r) => `<a class="today-it" href="${E(ZG.libLink(r.x))}"><span class="today-t">${E(r.x.t || "")}</span><span class="today-n">${E(ZG.t("Чекає повтору: {0}", r.due))}</span><b class="today-go" aria-hidden="true">▶</b></a>`).join("");
    return `<section class="panel home-today" id="h-today"><div class="sec-h"><h2>${E(ZG.t("Сьогодні повторити"))}</h2><span class="pill">${total}</span></div>
      <p class="mute small">${E(ZG.t("Повтор через день, три дні, тиждень — так запам'ятовується надовго."))}</p><div class="today-list">${list}</div></section>`;
  }
  /* ---------- «Завдання від батьків»: ігри, отримані за посиланням від батьків (позначка from в бібліотеці) ---------- */
  function parentTasksHTML() {
    const rows = [];
    ZG.library.list().forEach((x) => {
      if (!x || x.from !== "parent") return;
      let g = null; try { g = ZG.dec(String(x.raw).replace(/ /g, "+")); } catch (e) { g = null; }
      if (!g || !Array.isArray(g.p)) return;
      const p = ZG.progress.load(x.id), s = ZG.progress.summary(Object.assign({}, g, { p: g.p }), p);
      rows.push({ x, g, s, played: Object.keys(p.cards || {}).length > 0 });
    });
    if (!rows.length) return `<div id="h-ptask" hidden></div>`;
    const list = rows.slice(0, 3).map((r) => {
      const pm = ZG.cleanText(r.g.pm || "", 140, { phones: false, bad: false });
      return `<a class="today-it" href="${E(ZG.libLink(r.x))}"><span class="today-t">${E(r.x.t || "")}${pm ? `<small class="mute ptask-pm">💬 ${E(pm)}</small>` : ""}</span><span class="today-n">${E(r.played ? ZG.t("Опановано: {0} з {1}", r.s.master, r.s.total) : ZG.gt("Ще не грав", "Ще не грала", "Ще без гри"))}</span><b class="today-go" aria-hidden="true">▶</b></a>`;
    }).join("");
    return `<section class="panel home-today" id="h-ptask"><div class="sec-h"><h2>${E(ZG.t("Завдання від батьків"))}</h2><span class="pill">${rows.length}</span></div><div class="today-list">${list}</div></section>`;
  }
  /* ---------- «Мої ігри» ---------- */
  function libHTML() {
    /* свої ігри — зверху (свіжі першими), 3 приклади поточного віку — під ними; приклади можна сховати */
    const lib = ZG.library.list(), sids = allSampleIds(), cur = sampleIds(), hide = !!ZG.store.get("zg2:samplehide", 0);
    const own = lib.filter((x) => sids.indexOf(x.id) < 0);
    const smp = cur.map((id) => lib.find((x) => x.id === id)).filter(Boolean);
    const all = own.concat(hide ? [] : smp), fv = favs().g;
    const favList = all.filter((x) => fv.indexOf(x.id) >= 0).sort((a, b) => fv.indexOf(a.id) - fv.indexOf(b.id));
    const useFav = favList.length > 0 && favList.length < all.length;
    const shown = useFav && !ui.libAll ? favList : all;
    const rows = shown.map((x) => libRow(x, sids)).filter(Boolean).join("");
    const more = useFav ? `<p class="lib-restore"><button type="button" class="linkbtn" id="h-liball" aria-expanded="${!!ui.libAll}">${E(ui.libAll ? ZG.t("Лише улюблені") : ZG.t("Усі ігри ({0})", all.length))}</button></p>`
      : all.length > 2 && !favList.length ? `<p class="mute small fav-hint">${E(ZG.t("Познач ☆ улюблені ігри — на головній лишаться лише вони, решта — у повному списку."))}</p>` : "";
    const missing = !hide && smp.length < cur.length;
    const restore = missing ? `<p class="lib-restore"><button type="button" class="linkbtn" id="h-restore">${E(ZG.t("Повернути приклади"))}</button></p>` : "";
    const tog = hide ? `<p class="lib-restore"><button type="button" class="linkbtn" id="h-smp">${E(ZG.t("Показати приклади"))}</button></p>`
      : smp.length ? `<button type="button" class="linkbtn" id="h-smp">${E(ZG.t("Сховати приклади"))}</button>` : "";
    return `<section class="panel home-lib" id="h-lib">
      <div class="sec-h"><h2>${E(ZG.t("Мої ігри"))}</h2>${rows ? `<span class="pill">${all.length}</span>` : ""}${hide ? "" : tog}</div>
      ${rows ? `<div class="lib-list">${rows}</div>` : `<div class="lib-empty"><p><b>${E(ZG.t("Тут поки порожньо."))}</b></p>
        <p class="mute">${E(ZG.t("Зроби першу гру з аркуша, файлу чи посилання — це хвилина."))}</p>
        <button class="btn wide" id="h-first">${E(ZG.t("Зробити гру"))}</button></div>`}
      ${more}${restore}${hide ? tog : ""}</section>`;
  }
  function bindFav(root, rerender) {
    ZG.$$("[data-fav]", root).forEach((b) => (b.onclick = (e) => {
      e.preventDefault(); e.stopPropagation();
      const on = toggleFav(b.dataset.fav, b.dataset.fid);
      ZG.haptic("success"); ZG.toast(on ? ZG.t("Додано в улюблені") : ZG.t("Прибрано з улюблених"));
      rerender();
    }));
  }
  function bindLib() {
    const sec = $("#h-lib"); if (!sec) return;
    bindFav(sec, renderLib);
    if ($("#h-liball")) $("#h-liball").onclick = () => { ui.libAll = !ui.libAll; renderLib(); };
    /* приватна колода: посилання й код лишаються під рукою і після закриття сторінки (26.12) */
    ZG.$$("[data-pvs]", sec).forEach((b) => (b.onclick = () => { const x = ZG.library.list().find((y) => y.id === b.dataset.pvs); if (x) ZG.share(ZG.t("Тренування: «{0}».", x.t || "") + "\n" + ZG.t("Код для входу: {0}", x.pk), ZG.libLink(x)); }));
    ZG.$$("[data-del]", sec).forEach((b) => (b.onclick = () => {
      const id = b.dataset.del, item = b.closest(".lib-item"), act = $(".lib-act", item);
      const title = ($(".lib-main b", item) || {}).textContent || "";
      item.classList.add("confirm");
      act.innerHTML = `<span class="lib-q">${E(ZG.t("Видалити «{0}»? Прогрес у цій грі теж зникне.", title))}</span>
        <span class="lib-qb"><button type="button" class="btn sm lib-yes">${E(ZG.t("Так, видалити"))}</button><button type="button" class="btn ghost sm lib-no">${E(ZG.t("Ні"))}</button></span>`;
      $(".lib-no", act).onclick = () => renderLib();
      $(".lib-yes", act).onclick = () => { removeGame(id); renderLib(); ZG.toast(ZG.t("Гру видалено")); };
    }));
    ZG.$$("[data-sb]", sec).forEach((s) => (s.onchange = () => { if (s.value) { ZG.setSubject(s.dataset.sb, s.value); renderLib(); ZG.toast(ZG.t("Предмет збережено")); } }));
    if ($("#h-smp")) $("#h-smp").onclick = () => { const h = !ZG.store.get("zg2:samplehide", 0); ZG.store.set("zg2:samplehide", h ? 1 : 0); if (!h) addSamples(); renderLib(); };
    if ($("#h-restore")) $("#h-restore").onclick = () => { addSamples(); renderLib(); ZG.toast(ZG.t("Приклади повернуто")); };
    if ($("#h-first")) $("#h-first").onclick = () => { const m = $("#h-make"); if (m) { try { m.scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) {} m.classList.add("pulse"); setTimeout(() => m.classList.remove("pulse"), 1200); } };
  }
  function renderSubj() { const sj = $("#h-subj"); if (!sj) return; sj.outerHTML = subjHTML(); bindSubj(); }
  function bindSubj() {
    const sj = $("#h-subj"); if (!sj) return;
    bindFav(sj, renderSubj);
    if ($("#h-subjall")) $("#h-subjall").onclick = () => { ui.subjAll = !ui.subjAll; renderSubj(); };
  }
  function renderLib() { const s = $("#h-lib"); if (!s) return; s.outerHTML = libHTML(); bindLib(); renderSubj(); }

  /* ---------- «Мої предмети»: рівень за опановані теми ----------
     Тема (гра від 5 карток) опанована, коли ≥ 80% її карток на «Знаю» чи «Майстер». Повтор однієї гри рівень не піднімає. */
  const SUBJ_LV = [[0, "Старт"], [1, "Учень"], [2, "Знавець"], [4, "Досвідчений"], [7, "Експерт"], [10, "Майстер предмета"]];
  function subjStats() {
    const by = {};
    ZG.library.list().forEach((x) => {
      const g = ZG.dec(x.raw); if (!g || !Array.isArray(g.p)) return;
      const k = ZG.subjectOf(x.id, g); if (!k) return;
      const has = ZG.store.get(ZG.progress.key(x.id), null); if (!has) return;
      const s = ZG.progress.summary(g, ZG.progress.load(x.id));
      const b = by[k] || (by[k] = { k, played: 0, done: 0 });
      b.played++;
      if (s.total >= 5 && s.known / s.total >= 0.8) b.done++;
    });
    return Object.keys(by).map((k) => by[k]).sort((a, b) => b.done - a.done || b.played - a.played);
  }
  function subjHTML() {
    const all = subjStats();
    if (!all.length) return `<div id="h-subj" hidden></div>`;
    const fv = favs().s, favList = all.filter((b) => fv.indexOf(b.k) >= 0);
    const useFav = favList.length > 0 && favList.length < all.length;
    const list = useFav && !ui.subjAll ? favList : all;
    const more = useFav ? `<p class="lib-restore"><button type="button" class="linkbtn" id="h-subjall" aria-expanded="${!!ui.subjAll}">${E(ui.subjAll ? ZG.t("Лише улюблені") : ZG.t("Усі предмети ({0})", all.length))}</button></p>`
      : all.length > 2 && !favList.length ? `<p class="mute small fav-hint">${E(ZG.t("Познач ☆ улюблені предмети — на головній лишаться лише вони."))}</p>` : "";
    const rows = list.map((b) => {
      const info = ZG.subjectInfo(b.k) || { emo: "📘", name: b.k };
      let i = 0; SUBJ_LV.forEach((l, j) => { if (b.done >= l[0]) i = j; });
      const nx = SUBJ_LV[i + 1], cur = SUBJ_LV[i];
      const pct = nx ? Math.round((b.done / nx[0]) * 100) : 100;
      return `<div class="subj-row"><div class="subj-h"><b>${info.emo} ${E(info.name)}</b><span class="subj-lv">${E(ZG.t(cur[1]))}</span>${starBtn("s", b.k, info.name)}</div>
        <div class="bar"><i style="width:${Math.max(3, pct)}%"></i></div>
        <small class="mute">${E(ZG.t("Опановано тем: {0}", b.done))}${nx ? " · " + E(ZG.t("до «{0}» — ще {1}", ZG.t(nx[1]), nx[0] - b.done)) : ""}</small></div>`;
    }).join("");
    return `<section class="panel home-subj" id="h-subj"><div class="sec-h"><h2>${E(ZG.t("Мої предмети"))}</h2></div>
      <div class="subj-list">${rows}</div>${more}
      <p class="mute small subj-note">${E(ZG.t("Рівень у предметі росте, коли опановуєш нові теми: тема зараховується, коли 80% її карток на «Знаю». Повтор однієї гри рівень не піднімає."))}</p></section>`;
  }

  /* ---------- низ сторінки ---------- */
  /* нижній блок ролей прибрано: «Гра для дитини» дублювала «З аркуша», решта є в меню; лишено порожню позначку для вставки */
  function extraHTML() { return `<div id="h-extra"></div>`; }
  function bindExtra() {}
  function renderExtra() { const s = $("#h-extra"); if (!s) return; s.outerHTML = extraHTML(); bindExtra(); }

  /* ---------- відео «Як це працює» (список легко доповнювати: файли в media/) ---------- */
  ZG.VIDEOS = ZG.VIDEOS || [{ id: "instrukciya-2", src: "media/instrukciya-2.mp4", poster: "media/instrukciya-2.jpg", t: "Як зробити гру й вчитися граючи · 1,8 хв" }];
  function videoHTML() {
    if (!ZG.VIDEOS.length) return "";
    /* сховане відео не зникає назовсім: лишається рядок, щоб відкрити знову */
    if (ZG.store.get("zg2:vidhide", 0)) return `<section class="panel home-vid vid-min" id="h-vid"><button type="button" class="vid-open" id="h-vidopen">▶ ${E(ZG.t("Як це працює"))} <span>${E(ZG.t("відео"))}</span></button></section>`;
    return `<section class="panel home-vid" id="h-vid"><div class="sec-h"><h2>${E(ZG.t("Як це працює"))}</h2><button type="button" class="linkbtn" id="h-vidx">${E(ZG.t("Сховати"))}</button></div>
      <div class="vid-row">${ZG.VIDEOS.map((v) => `<figure class="vid-card"><video controls playsinline preload="none" poster="${E(v.poster)}" src="${E(v.src)}" data-vid="${E(v.id)}"></video><figcaption>${E(ZG.t(v.t))}</figcaption></figure>`).join("")}</div></section>`;
  }
  function bindVideo() {
    const swap = () => { const s = $("#h-vid"); if (s) { s.outerHTML = videoHTML(); bindVideo(); } };
    const x = $("#h-vidx"); if (x) x.onclick = () => { ZG.store.set("zg2:vidhide", 1); swap(); };
    const o = $("#h-vidopen"); if (o) o.onclick = () => { ZG.store.set("zg2:vidhide", 0); swap(); const v = $("[data-vid]"); if (v) v.scrollIntoView({ block: "center" }); };
    ZG.$$("[data-vid]").forEach((v) => v.addEventListener("play", () => { try { if (!v.dataset.seen) { v.dataset.seen = 1; ZG.track && ZG.track("view", { route: "video:" + v.dataset.vid }); } } catch (e) {} }));
  }
  /* ---------- новорічна іграшка під логотипом (грудень — середина січня); по дотику — пісенька ---------- */
  function nyOn() { const d = new Date(), m = d.getMonth(), t = d.getDate(); return m === 11 || (m === 0 && t <= 15); }
  function nyHTML() {
    if (!nyOn()) return "";
    return `<div class="ny-wrap"><button type="button" class="ny-toy" id="ny-toy" aria-expanded="false" aria-label="${E(ZG.t("Новорічний сюрприз"))}">
      <svg viewBox="0 0 44 70" width="34" height="54" aria-hidden="true"><defs><linearGradient id="nyg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7a45"/><stop offset=".55" stop-color="#d946ef"/><stop offset="1" stop-color="#4f8cff"/></linearGradient></defs>
      <path d="M22 0v22" stroke="#9fb0d8" stroke-width="1.5" fill="none"/><rect x="16" y="20" width="12" height="8" rx="2.5" fill="#c6f932"/><circle cx="22" cy="48" r="20" fill="url(#nyg)"/>
      <path d="M3 44c8 6 30 6 38 0M4 54c8 6 28 6 36 0" stroke="#fff" stroke-opacity=".55" stroke-width="2.5" fill="none" stroke-linecap="round"/><ellipse cx="14" cy="38" rx="4.5" ry="7" fill="#fff" fill-opacity=".4" transform="rotate(25 14 38)"/>
      <path d="M22 41l2.2 4.6 5 .6-3.7 3.4 1 5L22 52.2 17.5 54.6l1-5-3.7-3.4 5-.6z" fill="#c6f932"/></svg></button>
      <div class="ny-pop" id="ny-pop" hidden role="dialog" aria-label="${E(ZG.t("Новорічний сюрприз"))}"><div class="sec-h"><h3>🎁 ${E(ZG.t("Новорічний сюрприз"))}</h3><button type="button" class="linkbtn" id="ny-x">${E(ZG.t("Закрити"))}</button></div>
        <p class="mute">${E(ZG.t("Пісенька «Картки знань» від Зграї. З наступаючим Новим роком!"))}</p><audio controls preload="none" src="media/kartky-znan.mp3"></audio></div></div>`;
  }
  function bindNy() {
    const t = $("#ny-toy"); if (!t) return;
    const pop = $("#ny-pop"), au = pop.querySelector("audio");
    const set = (open) => { pop.hidden = !open; t.setAttribute("aria-expanded", open ? "true" : "false"); t.classList.toggle("on", open); if (open) { try { au.play(); } catch (e) {} try { ZG.track && ZG.track("view", { route: "song:kartky-znan" }); } catch (e) {} } else { try { au.pause(); } catch (e) {} } };
    t.onclick = () => set(pop.hidden); $("#ny-x").onclick = () => { set(false); t.focus(); };
  }

  function renderHome() {
    ZG.setTheme(myTheme());
    proChip();
    seedSamples();
    if (ZG.needSignIn && ZG.needSignIn() && ZG.acctUI) {
      /* дорослий без входу: налаштування, вхід, пробні ігри й «Як це працює» (core.js ZG.needSignIn) */
      $("#app").innerHTML = `<div class="zg-home${profOpen() ? " pf-open" : ""}" data-route="home">${nyHTML()}${ZG.brand ? `<p class="zg-slogan">${E(ZG.brand().line)}</p>` : ""}${profileHTML()}${ZG.acctUI.gateHTML("h-gacct")}${libHTML()}${videoHTML()}</div>`;
      bindNy(); bindProfile(); bindVideo(); bindLib();
      ZG.acctUI.render("h-gacct", () => renderHome());
      return;
    }
    $("#app").innerHTML = `<div class="zg-home${profOpen() ? " pf-open" : ""}" data-route="home">${nyHTML()}${ZG.brand ? `<p class="zg-slogan">${E(ZG.brand().line)}</p>` : ""}${profileHTML()}${parentTasksHTML()}${todayHTML()}${makeHTML()}${subjHTML()}${libHTML()}${videoHTML()}${extraHTML()}</div>`;
    bindNy(); bindProfile(); bindMake(); bindVideo(); bindLib(); bindSubj(); bindExtra();
  }
  ZG.route("home", () => {
    const b = cameBack("prof"), t = !b && cameBack("tune");
    ui.linkOpen = false; ui.themeOpen = !!b; ui.profEdit = !!(b && b.edit); if (b) ui.more = b.more;
    renderHome();
    if (b) { const s = $("#pf-style"); if (s) { s.scrollIntoView({ block: "start" }); s.focus({ preventScroll: true }); } }
    if (t && !tuneClose && $("#mk-tune")) $("#mk-tune").click();
  });

  /* «За посиланням»: свій блок для відкриття гри за посиланням або кодом */
  ZG.route("openlink", () => {
    ZG.setTheme(myTheme());
    $("#app").innerHTML = `<div class="zg-create" data-route="openlink">
      <div class="cr-top"><button class="btn ghost sm" id="ol-home">← ${E(ZG.t("Головна"))}</button></div>
      <section class="panel"><h2>🔗 ${E(ZG.t("Гра за посиланням"))}</h2>
        <p class="mute">${E(ZG.t("Встав посилання на гру або код: гра відкриється, а прогрес збережеться на цьому пристрої."))}</p>
        <div class="open-row"><input id="h-link" placeholder="${E(ZG.t("Встав посилання або код"))}" autocapitalize="none" autocorrect="off" spellcheck="false" inputmode="url" aria-label="${E(ZG.t("Посилання на гру"))}">
        <button class="btn" id="h-open">${E(ZG.t("Відкрити"))}</button></div></section></div>`;
    $("#ol-home").onclick = () => nav("home");
    const open = () => {
      const r = parseLinkInput($("#h-link").value);
      if (!r) { ZG.toast(ZG.t("Не бачу посилання на гру. Скопіюй його повністю."), true); ZG.haptic("error"); return; }
      location.href = ZG.link(r);
    };
    $("#h-open").onclick = open;
    $("#h-link").onkeydown = (e) => { if (e.key === "Enter") open(); };
    if (ZG.touched) $("#h-link").focus();
  });
  window.addEventListener("hashchange", () => { if (location.hash === "#openlink" && (!ZG.consent || ZG.consent.ok())) ZG.go("openlink"); });
  Object.assign(ZG.creator, { parseLinkInput, readMaterialFile, setWho, buildMaterialPrompt: (o) => buildMaterialPrompt(o) });

  /* ================= КОНСТРУКТОР ================= */
  /** Вік гравців нової гри після зміни анкети. Учень грає сам — його вік; дорослий робить гру дітям, тож «Дорослі» не підставляємо.
      Вік, який дорослий вибрав сам (agx), на час ролі «Учень» відкладаємо в agk і потім повертаємо (26.12). */
  function syncAg(s, role, age, was) {
    if (role === "student") {
      if (!age) return;
      if (s.agx && s.agk == null) { if (was && was !== "student") s.agk = s.ag; else delete s.agx; }
      s.ag = age;
    } else if (s.agx && s.agk != null) { s.ag = s.agk; delete s.agk; }
    else if (!s.agx) delete s.ag;
  }
  const roleInfo = (k) => ({
    student: { name: ZG.t("Учень"), hint: ZG.t("Зроби гру зі свого конспекту і кинь виклик друзям."), au: ZG.t("твій нік") },
    parent: { name: ZG.t("Батьки"), hint: ZG.t("Зробіть гру з матеріалу дитини — вона відкриє її за посиланням, без реєстрації."), au: ZG.t("Тато, Мама") },
    teacher: { name: ZG.t("Вчитель"), hint: ZG.t("Гра для групи учнів: посилання, QR і готовий текст для батьків."), au: ZG.t("пані Олена") },
    tutor: { name: ZG.t("Репетитор"), hint: ZG.t("Тренування для учнів між заняттями, зі звітом для вас. Колоду можна зробити приватною — лише за вашим кодом."), au: ZG.t("Андрій, репетитор") },
  }[k]);

  /* ---------- промпт для AI ---------- */
  const PC = ["few", "std", "many"], PD = ["easy", "norm", "hard"], PT = ["full", "short", "min"], PI = ["txt", "emo"];
  /** Картинки-емодзі в AI-промпті: за замовчуванням для 4–11 років. */
  const piOf = (st) => (PI.indexOf(st.pi) >= 0 ? st.pi : st.ag === "k" ? "emo" : "txt");
  const swLabels = () => ({
    pc: [[ZG.t("Мало"), "8–10"], [ZG.t("Стандарт"), "15–20"], [ZG.t("Багато"), "25–30"]],
    pd: [[ZG.t("Легше"), ""], [ZG.t("Як у темі"), ""], [ZG.t("Складніше"), ZG.t("з пастками")]],
    pt: [[ZG.t("Без скорочень"), ""], [ZG.t("Коротко й по суті"), ""], [ZG.t("Мінімум тексту"), ""]],
    pi: [[ZG.t("Лише текст"), ""], [ZG.t("Емодзі-картинки"), ZG.t("для малечі")]],
  });
  /** Мова завдань за замовчуванням — мова школи. */
  const defTaskLang = (cc) => ({ NL: ZG.t("нідерландська"), DE: ZG.t("німецька"), PL: ZG.t("польська"), CZ: ZG.t("чеська"), UA: ZG.t("українська"), CA: ZG.t("англійська або французька, як у матеріалі") }[cc] || ZG.t("та сама, що в матеріалі"));
  /* ---------- запит v3 для малечі 4–6 (ще не читає): гра читає все вголос, дитина торкається картинки ---------- */
  /* Власні картинки Зграї для запиту малечі: «Житла: {будка} {курник} …» — AI пише назву у фігурних дужках. */
  const picList = (l) => (ZG.PICS ? ZG.PICS.cats.map(([c, uk, en, ru]) => "- " + ({ uk, en, ru }[l] || uk) + ": " + ZG.PICS.names(c, "uk").map((n) => "{" + n + "}").join(" ")) : []);
  const KIDS_PROMPT = {
    uk: (o) => [
      "Ти — помічник, який робить навчальні ігри «Зграя» для дітей 4–6 років, які ще НЕ ВМІЮТЬ ЧИТАТИ. Гра читає дитині все вголос, а дитина лише торкається картинки.",
      "Перетвори матеріал нижче (фото аркуша, малюнок або текст) на таку гру.",
      "",
      "КРОК 1. ЗРОЗУМІЙ ЗАВДАННЯ АРКУША і обери тип гри:",
      "- Пари «хто де живе», «хто що їсть», «що для чого» → картка на кожну пару: у питанні тварина, у відповіді житло чи їжа.",
      "- «Мама і дитинча» → «{корова} Де дитинча корови?», відповідь — дитинча з розділу «Дитинчата», хибні — дитинчата інших тварин.",
      "- «Одяг за погодою» → «{дощ} Що вдягнути, коли йде дощ?», відповідь — одяг для цієї погоди, хибні — одяг для іншої погоди.",
      "- «Овоч чи фрукт» → «Де фрукт?» або «Де овоч?», відповідь — одна картинка потрібного виду, хибні — три іншого.",
      "- «Порахуй» → картка на кожен ряд предметів, відповідь — цифра.",
      "- «Що далі?» (закономірність) → у питанні ряд із 4–6 емодзі і «?» у кінці.",
      "- «Що зайве?» → у питанні 4 емодзі, відповідь — зайве емодзі.",
      "- «Якого кольору / якої форми» → відповідь — кольоровий кружечок чи квадратик або фігура: 🔴 🟢 🔵 🟡 🟥 🔺 ⚪.",
      "- Інше → прості питання з відповіддю-картинкою.",
      "",
      "КРОК 2. ПЕРШІ ДВА РЯДКИ:",
      "Назва: 2–4 слова, як на аркуші (наприклад: Назва: Житла тварин).",
      "Завдання: 1–2 коротких речення до дитини — що робити в усій грі. Гра прочитає їх уголос на початку. Наприклад: Завдання: Допоможи тваринам знайти їхній дім. Слухай питання і торкнись правильної картинки.",
      "",
      "КРОК 3. КАРТКИ, кожна з нового рядка:",
      "емодзі і коротке питання ; відповідь-картинка ; пояснення ; хибна1 | хибна2 | хибна3",
      "- Питання: спершу картинка Зграї чи емодзі того, про кого питаєш, далі 3–6 простих слів: «🐦 Де живе пташка?», «🍎 🍎 🍎 Скільки яблук?», «🚌 🚗 🚌 🚗 ? Що далі?». Гра покаже емодзі великим і прочитає слова. Ніколи не пиши питання без слів.",
      "- Відповідь — ОДНА картинка (для лічби — цифра): картинка Зграї у фігурних дужках, наприклад {будка}, або поширене емодзі. Не давай кількох правильних відповідей через «|».",
      "- Картинка-відповідь показує саму річ чи місце, а не тварину чи людину: на «Де живе собака?» — {будка}, а не собака (🐕‍🦺 — це теж собака). Тварина чи людина в питанні, річ чи місце — у відповіді й хибних варіантах. Виняток — «мама і дитинча»: там відповідь і хибні варіанти — дитинчата.",
      "- КАРТИНКИ ЗГРАЇ — намальовані спеціально для малечі. Для житла, їжі, тварин і дитинчат, овочів, фруктів, погоди, одягу й транспорту бери ЛИШЕ їх (емодзі там неоднозначні: курник, хлів і стайню емодзі не розрізнити); емодзі — тільки коли потрібної картинки в списку немає. Пиши назву точно як у списку, у фігурних дужках, без інших слів поруч:",
      ...picList("uk"),
      "- Пояснення — одне коротке речення, яке гра прочитає після відповіді: «Пташка живе в гнізді на дереві.»",
      "- Хибні варіанти — 3 картинки того самого типу (теж житла, теж їжа, теж числа), які точно НЕПРАВИЛЬНІ саме для цієї картки. Не давай хибним те, що теж підходить (якщо собака може жити в будинку — будинок не можна давати хибним для собаки).",
      o.fun ? "- ВЕСЕЛА ГРА: один із трьох хибних варіантів у кожній картці зроби кумедним, щоб дитина усміхнулась (наприклад, на «🐦 Де живе пташка?» хибним може бути 🍳 сковорідка). Він теж того самого типу і з теми картки, без страшного й образливого." : "",
      "- Кожна картинка в грі має одне значення: різні картки не можуть мати однакову відповідь (кіт і собака не можуть обидва відповідати 🏠).",
      "- Лише поширені емодзі, які є на всіх телефонах. НЕ використовуй нові: 🪹 🪺 🪷 🫎 🪿 🫏 🪼 🪻 🫚 🫛 🩷 🩵 🩶 🫧.",
      "- Для решти (предмети, кольори, фігури) — поширені емодзі.",
      "- Якщо потрібної картинки немає ні серед картинок Зграї, ні серед поширених емодзі — пиши СЛОВОМ (гра прочитає його вголос), а не схожим емодзі. Ніколи не зображай героя чи предмет простою фігурою чи кольоровим кружком (🟡 ⚪ ⬛ 🔴 🟦): колобок — це {колобок}, а не 🟡.",
      "- Казки: для героїв і речей з українських казок є картинки Зграї в розділі «Казки» — бери їх.",
      "- 7–8 карток (якщо на аркуші менше пар — стільки, скільки є). Без підсумкових і повторних рядків, без заголовків ##, без стрілок.",
      "",
      "ПАРАМЕТРИ:",
      "- Вік гравця: " + o.age + ", дитина ще не читає.",
      "- Мова назви, завдання, питань і пояснень: " + o.taskLang + ".",
      "",
      "ПРИКЛАД ФОРМАТУ (не з твого матеріалу):",
      "Назва: Хто що їсть",
      "Завдання: Нагодуй тваринок! Слухай питання і торкнись правильної їжі.",
      "🐰 Що їсть зайчик? ; {морква} ; Зайчик любить хрумтіти морквою. ; {кістка} | {риба} | {сир}",
      "🐶 Що гризе песик? ; {кістка} ; Песик любить гризти кісточку. ; {морква} | {банан} | {мед}",
      "🐴 Де живе коник? ; {стайня} ; Коник живе у стайні. ; {вулик} | {гніздо} | {акваріум}",
      "{корова} Де дитинча корови? ; {теля} ; У корови — телятко. ; {лоша} | {порося} | {курча}",
      "{сніг} Що вдягнути, коли йде сніг? ; {пуховик} ; Узимку вдягаємо теплий пуховик. ; {футболка} | {шорти} | {купальник}",
      "🍎 🍎 🍎 Скільки яблук? ; 3 ; Рахуємо: один, два, три. ; 2 | 4 | 5",
      "",
      "Без нумерації і будь-якого іншого тексту — тільки рядки «Назва:», «Завдання:» і рядки карток.",
      "",
      "Матеріал:",
      (o.material || "").trim() || "[встав сюди текст або прикріпи фото аркуша]",
    ],
    en: (o) => [
      "You are an assistant who makes learning games for “Zgraya” for children aged 4–6 who CANNOT READ yet. The game reads everything aloud and the child only taps a picture.",
      "Turn the material below (a worksheet photo, a picture or text) into such a game.",
      "",
      "STEP 1. UNDERSTAND THE WORKSHEET TASK and choose the game type:",
      "- Pairs “who lives where”, “who eats what”, “what is it for” → one card per pair: an animal in the question, a home or food in the answer.",
      "- “Mother and baby” → “{корова} Where is the cow’s baby?”, the answer is a baby from the “Baby animals” list, wrong options are babies of other animals.",
      "- “Clothes for the weather” → “{дощ} What do we wear when it rains?”, the answer is clothing for that weather, wrong options are clothes for other weather.",
      "- “Vegetable or fruit” → “Where is the fruit?” or “Where is the vegetable?”, one picture of the right kind, three of the other kind.",
      "- “Count” → one card per row of objects, the answer is a digit.",
      "- “What comes next?” (pattern) → the question is a row of 4–6 emoji with “?” at the end.",
      "- “Odd one out” → 4 emoji in the question, the answer is the odd emoji.",
      "- “What colour / what shape” → the answer is a coloured circle or square or a shape: 🔴 🟢 🔵 🟡 🟥 🔺 ⚪.",
      "- Anything else → simple questions with a picture answer.",
      "",
      "STEP 2. THE FIRST TWO LINES:",
      "Title: 2–4 words, as on the worksheet (for example: Title: Animal homes).",
      "Task: 1–2 short sentences to the child — what to do in the whole game. The game reads them aloud at the start. For example: Task: Help the animals find their home. Listen to the question and tap the right picture.",
      "",
      "STEP 3. CARDS, each on a new line:",
      "emoji and a short question ; picture answer ; explanation ; wrong1 | wrong2 | wrong3",
      "- Question: first a Zgraya picture or emoji of who you ask about, then 3–6 simple words: “🐦 Where does the bird live?”, “🍎 🍎 🍎 How many apples?”, “🚌 🚗 🚌 🚗 ? What comes next?”. The game shows the emoji big and reads the words. Never write a question without words.",
      "- Answer — ONE picture (a digit for counting): a Zgraya picture in curly braces, for example {будка}, or a common emoji. Do not give several correct answers with “|”.",
      "- The answer picture shows the thing or place itself, not an animal or a person: for “Where does the dog live?” — {будка}, not a dog (🐕‍🦺 is also a dog). Animals and people go in the question; things and places go in the answer and the wrong options. Exception — “mother and baby”: there the answer and the wrong options are baby animals.",
      "- ZGRAYA PICTURES are drawn especially for little kids. For homes, food, animals and babies, vegetables, fruit, weather, clothes and transport use ONLY them (emoji are ambiguous there); use emoji only when the list has no such picture. Write the name exactly as in the list (in Ukrainian), in curly braces, with no other words next to it:",
      ...picList("en"),
      "- Explanation — one short sentence the game reads after the answer: “The bird lives in a nest in a tree.”",
      "- Wrong options — 3 pictures of the same kind (also homes, also food, also numbers) that are definitely WRONG for this card. Never use as wrong something that also fits.",
      o.fun ? "- FUN GAME: in every card make one of the three wrong options funny, so the child smiles (for “🐦 Where does the bird live?” a wrong option could be a 🍳 frying pan). It is still the same kind of picture and on the card's topic, nothing scary or hurtful." : "",
      "- Each picture has one meaning in the game: different cards cannot have the same answer.",
      "- Only common emoji that exist on all phones. Do NOT use new ones: 🪹 🪺 🪷 🫎 🪿 🫏 🪼 🪻 🫚 🫛 🩷 🩵 🩶 🫧.",
      "- For everything else (objects, colours, shapes) use common emoji.",
      "- If there is no fitting Zgraya picture or common emoji, write a WORD (the game reads it aloud) instead of a look-alike emoji. Never depict a character or object with a plain shape or coloured circle (🟡 ⚪ ⬛ 🔴 🟦): Kolobok is {колобок}, not 🟡.",
      "- Fairy tales: Ukrainian fairy-tale characters and things have Zgraya pictures in the “Fairy tales” list — use them.",
      "- 7–8 cards (fewer if the worksheet has fewer pairs). No summary or repeated lines, no ## headings, no arrows.",
      "",
      "PARAMETERS:",
      "- Player age: " + o.age + ", the child cannot read yet.",
      "- Language of the title, task, questions and explanations: " + o.taskLang + ".",
      "",
      "FORMAT EXAMPLE (not from your material):",
      "Title: Who eats what",
      "Task: Feed the animals! Listen to the question and tap the right food.",
      "🐰 What does the bunny eat? ; {морква} ; The bunny loves crunching carrots. ; {кістка} | {риба} | {сир}",
      "🐶 What does the puppy chew? ; {кістка} ; The puppy loves chewing a bone. ; {морква} | {банан} | {мед}",
      "🐴 Where does the horse live? ; {стайня} ; The horse lives in a stable. ; {вулик} | {гніздо} | {акваріум}",
      "{корова} Where is the cow’s baby? ; {теля} ; The cow’s baby is a calf. ; {лоша} | {порося} | {курча}",
      "{сніг} What do we wear when it snows? ; {пуховик} ; In winter we wear a warm coat. ; {футболка} | {шорти} | {купальник}",
      "🍎 🍎 🍎 How many apples? ; 3 ; Let's count: one, two, three. ; 2 | 4 | 5",
      "",
      "No numbering and no other text — only the “Title:” and “Task:” lines and the card lines.",
      "",
      "Material:",
      (o.material || "").trim() || "[paste the text here or attach a worksheet photo]",
    ],
    ru: (o) => [
      "Ты — помощник, который делает обучающие игры «Зграя» для детей 4–6 лет, которые ещё НЕ УМЕЮТ ЧИТАТЬ. Игра читает ребёнку всё вслух, а ребёнок только касается картинки.",
      "Преврати материал ниже (фото листа, рисунок или текст) в такую игру.",
      "",
      "ШАГ 1. ПОЙМИ ЗАДАНИЕ ЛИСТА и выбери тип игры:",
      "- Пары «кто где живёт», «кто что ест», «что для чего» → карточка на каждую пару: в вопросе животное, в ответе жилище или еда.",
      "- «Мама и детёныш» → «{корова} Где детёныш коровы?», ответ — детёныш из раздела «Детёныши», неверные — детёныши других животных.",
      "- «Одежда по погоде» → «{дощ} Что надеть, когда идёт дождь?», ответ — одежда для этой погоды, неверные — одежда для другой погоды.",
      "- «Овощ или фрукт» → «Где фрукт?» или «Где овощ?», ответ — одна картинка нужного вида, неверные — три другого.",
      "- «Посчитай» → карточка на каждый ряд предметов, ответ — цифра.",
      "- «Что дальше?» (закономерность) → в вопросе ряд из 4–6 эмодзи и «?» в конце.",
      "- «Что лишнее?» → в вопросе 4 эмодзи, ответ — лишнее эмодзи.",
      "- «Какого цвета / какой формы» → ответ — цветной кружок или квадратик или фигура: 🔴 🟢 🔵 🟡 🟥 🔺 ⚪.",
      "- Другое → простые вопросы с ответом-картинкой.",
      "",
      "ШАГ 2. ПЕРВЫЕ ДВЕ СТРОКИ:",
      "Название: 2–4 слова, как на листе (например: Название: Жилища животных).",
      "Задание: 1–2 коротких предложения ребёнку — что делать во всей игре. Игра прочитает их вслух в начале. Например: Задание: Помоги животным найти их дом. Слушай вопрос и коснись правильной картинки.",
      "",
      "ШАГ 3. КАРТОЧКИ, каждая с новой строки:",
      "эмодзи и короткий вопрос ; ответ-картинка ; пояснение ; неверный1 | неверный2 | неверный3",
      "- Вопрос: сначала картинка Зграи или эмодзи того, о ком спрашиваешь, затем 3–6 простых слов: «🐦 Где живёт птичка?», «🍎 🍎 🍎 Сколько яблок?», «🚌 🚗 🚌 🚗 ? Что дальше?». Игра покажет эмодзи крупно и прочитает слова. Никогда не пиши вопрос без слов.",
      "- Ответ — ОДНА картинка (для счёта — цифра): картинка Зграи в фигурных скобках, например {будка}, или распространённое эмодзи. Не давай нескольких правильных ответов через «|».",
      "- Картинка-ответ показывает саму вещь или место, а не животное или человека: на «Где живёт собака?» — {будка}, а не собака (🐕‍🦺 — это тоже собака). Животное или человек — в вопросе, вещь или место — в ответе и неверных вариантах. Исключение — «мама и детёныш»: там ответ и неверные варианты — детёныши.",
      "- КАРТИНКИ ЗГРАИ — нарисованы специально для малышей. Для жилищ, еды, животных и детёнышей, овощей, фруктов, погоды, одежды и транспорта бери ТОЛЬКО их (эмодзи там неоднозначны); эмодзи — только если нужной картинки в списке нет. Пиши название точно как в списке (по-украински), в фигурных скобках, без других слов рядом:",
      ...picList("ru"),
      "- Пояснение — одно короткое предложение, которое игра прочитает после ответа: «Птичка живёт в гнезде на дереве.»",
      "- Неверные варианты — 3 картинки того же типа (тоже жилища, тоже еда, тоже числа), которые точно НЕПРАВИЛЬНЫ именно для этой карточки. Не давай неверным то, что тоже подходит.",
      o.fun ? "- ВЕСЁЛАЯ ИГРА: один из трёх неверных вариантов в каждой карточке сделай забавным, чтобы ребёнок улыбнулся (например, на «🐦 Где живёт птичка?» неверной может быть 🍳 сковородка). Он тоже того же типа и по теме карточки, без страшного и обидного." : "",
      "- Каждая картинка в игре имеет одно значение: разные карточки не могут иметь одинаковый ответ.",
      "- Только распространённые эмодзи, которые есть на всех телефонах. НЕ используй новые: 🪹 🪺 🪷 🫎 🪿 🫏 🪼 🪻 🫚 🫛 🩷 🩵 🩶 🫧.",
      "- Для остального (предметы, цвета, фигуры) — распространённые эмодзи.",
      "- Если подходящей картинки нет ни среди картинок Зграи, ни среди распространённых эмодзи — пиши СЛОВОМ (игра прочитает его вслух), а не похожим эмодзи. Никогда не изображай героя или предмет простой фигурой или цветным кружком (🟡 ⚪ ⬛ 🔴 🟦): колобок — это {колобок}, а не 🟡.",
      "- Сказки: для героев и вещей из украинских сказок есть картинки Зграи в разделе «Сказки» — бери их.",
      "- 7–8 карточек (если на листе меньше пар — сколько есть). Без итоговых и повторных строк, без заголовков ##, без стрелок.",
      "",
      "ПАРАМЕТРЫ:",
      "- Возраст игрока: " + o.age + ", ребёнок ещё не читает.",
      "- Язык названия, задания, вопросов и пояснений: " + o.taskLang + ".",
      "",
      "ПРИМЕР ФОРМАТА (не из твоего материала):",
      "Название: Кто что ест",
      "Задание: Накорми зверят! Слушай вопрос и коснись правильной еды.",
      "🐰 Что ест зайчик? ; {морква} ; Зайчик любит хрустеть морковкой. ; {кістка} | {риба} | {сир}",
      "🐶 Что грызёт щенок? ; {кістка} ; Щенок любит грызть косточку. ; {морква} | {банан} | {мед}",
      "🐴 Где живёт лошадка? ; {стайня} ; Лошадка живёт в конюшне. ; {вулик} | {гніздо} | {акваріум}",
      "{корова} Где детёныш коровы? ; {теля} ; У коровы — телёнок. ; {лоша} | {порося} | {курча}",
      "{сніг} Что надеть, когда идёт снег? ; {пуховик} ; Зимой надеваем тёплый пуховик. ; {футболка} | {шорти} | {купальник}",
      "🍎 🍎 🍎 Сколько яблок? ; 3 ; Считаем: один, два, три. ; 2 | 4 | 5",
      "",
      "Без нумерации и любого другого текста — только строки «Название:», «Задание:» и строки карточек.",
      "",
      "Материал:",
      (o.material || "").trim() || "[вставь сюда текст или прикрепи фото листа]",
    ],
  };
  function buildMaterialPrompt(o) {
    if (o.kid) return (KIDS_PROMPT[ZG.lang] || KIDS_PROMPT.uk)(o).join("\n");
    const count = { few: ZG.t("8–10 питань — по одному на кожен ключовий пункт матеріалу"), std: ZG.t("15–20 питань — рівномірно по всій темі"), many: ZG.t("25–30 питань — детально, включно з дрібними фактами") }[o.pc];
    const diff = { easy: ZG.t("легше — прості формулювання і базові поняття"), norm: ZG.t("як у темі — ключові поняття, зв'язки і приклади, як на контрольній"), hard: ZG.t("складніше — каверзні питання, типові помилки учнів і пастки на уважність") }[o.pd];
    const trim = { full: ZG.t("без скорочень — збережи всі важливі деталі й терміни"), short: ZG.t("коротко й по суті — прибери воду, залиш головне"), min: ZG.t("мінімум тексту — дуже короткі питання й відповіді для швидкої гри") }[o.pt];
    const emo = o.pi === "emo";
    const bil = o.bil || "lesson"; /* двомовна гра (рішення власника 28.12): "on" — так; "off" — ні; "lesson" — лише якщо матеріал виявиться уроком іноземної мови */
    return [
      ZG.t("Ти — помічник, який робить навчальні картки для гри-тренажера «Зграя»."),
      ZG.t("Перетвори матеріал нижче (фото аркуша, текст, таблицю або файл) на картки для тренування."),
      "",
      ZG.t("КРОК 0. ЩО САМЕ БРАТИ З ФОТО (найважливіше правило):"),
      "- " + ZG.t("Знайди на сторінці заголовки розділів. Текст ДО першого заголовка — це кінець попередньої теми: його НЕ бери."),
      "- " + ZG.t("Візьми лише ОДИН розділ — перший, у якого є заголовок і текст повністю до наступного заголовка. Усі наступні розділи, навіть повні, НЕ бери. Обрізаний наприкінці розділ теж НЕ бери."),
      "- " + ZG.t("Підрозділи одного розділу (5.7.1, 5.7.2…) — це один розділ, бери їх разом. Сусідню сторінку й обрізані краї ігноруй."),
      "- " + ZG.t("Якщо на сторінці немає заголовків або це одна таблиця чи список — бери все. Якщо кілька фото продовжують одну тему — об'єднай їх."),
      "",
      ZG.t("КРОК 1. ВИЗНАЧ, ЩО ЦЕ ЗА МАТЕРІАЛ, і працюй відповідно:"),
      "- " + ZG.t("Контрольна, тест, самостійна чи домашнє завдання → кожне завдання — окрема картка. Питання — суть завдання коротко й своїми словами, відповідь — правильна відповідь. Якщо відповідей у матеріалі немає — розв'яжи сам і перевір себе. У задачах відповідь — кінцевий результат з одиницями, а хід розв'язку — в поясненні."),
      "- " + ZG.t("Параграф, конспект, теорія → не переписуй речення. Виділи ключові поняття, визначення, факти, дати, формули, причини й наслідки і зроби з кожного коротке питання."),
      "- " + ZG.t("Словник, таблиця, список термінів чи слів → картки «термін ; значення або переклад», як у матеріалі."),
      "- " + ZG.t("Вправи (встав слово, перетвори, переклади) → кожна вправа — картка з правильною відповіддю."),
      "- " + ZG.t("Якщо типи змішані — обробляй кожну частину за своїм правилом."),
      "",
      ZG.t("КРОК 2. НАЗВА ГРИ. Першим рядком напиши «Назва: …» — 2–6 слів про предмет і тему з матеріалу (наприклад: Назва: Прості й складні речовини). Без лапок і без слова «гра»."),
      ZG.t("Другим рядком напиши «Предмет: …» — шкільний предмет за назвою з української програми (Українська мова, Українська література, Зарубіжна література, Англійська мова, Математика, Алгебра, Геометрія, Я досліджую світ, Пізнаємо природу, Біологія, Хімія, Фізика, Географія, Історія, Громадянська освіта, Інформатика, Мистецтво або Інше)."),
      "- " + ZG.t("Предмет визначай за тим, ЯКЕ МИСЛЕННЯ потрібне для розв'язання, а не за словами з теми. Задачі, які розв'язують діями з числами (додавання, віднімання, множення, ділення, пропорції, відсотки, переведення одиниць) за даними з умови й простим правилом, — це Математика, навіть якщо сюжет про атмосферний тиск, гроші, карту чи природу. Фізика чи Хімія — лише коли потрібні закони й формули цих наук (швидкість, сила, густина, кількість речовини, рівняння реакцій). Тож якщо на фото задачі на обчислення («Розв'яжи задачі», дано числа, треба знайти величину), у рядку «Предмет:» пиши Математика, навіть коли додаєш до них картки з теорії. Матеріал без обчислень (поняття, факти, процеси) — за змістом: клімат, рельєф, материки → Географія."),
      "",
      ZG.t("КРОК 3. ЛАКОНІЧНО, ПО СУТІ ТЕМИ:"),
      "- " + ZG.t("Одна картка — один факт або одне вміння."),
      "- " + ZG.t("Питання — до 12 слів, відповідь — 1–5 слів, число з одиницями, формула чи дата. Не підказуй відповідь у самому питанні."),
      "- " + ZG.t("Якщо тексту багато — не розбивай його на рядки механічно: обери найважливіше для теми, без повторів."),
      "",
      ZG.t("КРОК 4. ХИБНІ ВАРІАНТИ. Для кожної картки дай 3 правдоподібні неправильні відповіді з того самого предмета й теми, того самого типу й формату, що й правильна: числа — близькі за величиною й з тими ж одиницями, слова — та сама частина мови, формули — схожі. Вони мають бути неправильними для того, хто знає тему, але не абсурдними і не збігатися з правильною."),
      emo ? "- " + ZG.t("Для карток з емодзі хибні варіанти — теж емодзі.") : "",
      o.fun ? "- " + ZG.t("ВЕСЕЛА ГРА: у кожній картці щонайменше один із трьох хибних варіантів зроби дотепним — таким, щоб гравець усміхнувся. Це виняток із правила «не абсурдні»: дотепний варіант очевидно неправильний для того, хто знає тему, але стосується саме теми й питання картки, а не випадкового жарту. Без образ, грубощів, страшного й дорослих жартів. Решта хибних — правдоподібні, як зазвичай.") : "",
      o.fun ? "- " + ZG.t("Приклад дотепного варіанта: «Що буде з вороною, коли їй мине сім років? ; піде восьмий ; … ; помре | стане сорокою | піде шостий» — тут «стане сорокою» викликає посмішку і водночас перевіряє уважність.") : "",
      "",
      ...(bil === "on" ? [] : [ZG.t("МОВА ГРИ. Питання, відповіді, хибні варіанти й пояснення пиши мовою: {0}, навіть якщо матеріал (ноти, схема, стаття, підписи) іншою мовою. Перекладай зміст, а не роби двомовних карток.", (o.taskLang || "").toLowerCase()),
        "- " + ZG.t("Власні назви й терміни, які в предметі вживають мовою оригіналу (наприклад, Allegro non molto), лишай як є, а що вони означають — поясни в поясненні."),
        bil === "off" ? "- " + ZG.t("Не пиши рядка «Мова:» і не став « // » у картках.") : "- " + ZG.t("Виняток лише один: матеріал — це урок іноземної мови (слова, граматика, читання чи вправи іноземною). Тоді роби двомовну гру, як описано нижче. В усіх інших предметах не пиши рядка «Мова:» і не став « // »."), ""]),
      ...(bil === "off" ? [] : [
      bil === "on" ? ZG.t("ІНОЗЕМНА МОВА. Якщо матеріал написано іншою мовою, ніж {0} (наприклад, англійською), роби двомовну гру:", (o.explLang || "").toLowerCase()) : ZG.t("ДВОМОВНА ГРА (лише для уроку іноземної мови):"),
      "- " + ZG.t("Після рядка «Предмет:» додай рядок «Мова: код» — код мови матеріалу (en, de, nl, pl, fr…)."),
      "- " + ZG.t("Кожне поле картки (питання, відповідь, пояснення, кожну хибну) пиши як «оригінал // переклад»: оригінал — мовою матеріалу, переклад — {0}. Роздільник — « // » з пробілами з обох боків. У перекладі не став крапку з комою.", (o.explLang || "").toLowerCase()),
      "- " + ZG.t("Хибні варіанти: «A // переклад A | B // переклад B | C // переклад C». Заголовки тем: «## Original // Переклад»."),
      "- " + ZG.t("У двомовній грі «Мова питань і відповідей» з параметрів — це мова оригіналу."),
      "- " + ZG.t("Терміни перекладай послідовно. Якщо матеріал вже мовою {0} — нічого цього не роби, пиши як зазвичай.", (o.explLang || "").toLowerCase()),
      ""]),
      ZG.t("ПАРАМЕТРИ:"),
      "- " + ZG.t("Вік гравця: {0}", o.age),
      o.country ? "- " + ZG.t("Школа й програма: {0}. Добирай терміни, позначення і приклади за програмою цієї країни.", o.country) : "",
      o.exam ? "- " + ZG.t("Готуємось до роботи: {0}. Добирай завдання в її стилі й рівні.", ZG.t(o.exam)) : "",
      o.role && o.role !== "student" ? "- " + ZG.t("Гру створює: {0}. Гравці — діти або учні, пояснення пиши для них.", o.role) : "",
      o.subject ? "- " + ZG.t("Предмет задав користувач: {0}. У рядку «Предмет:» напиши саме його.", o.subject) : "",
      o.title ? "- " + ZG.t("Назву гри задав користувач: {0}. У рядку «Назва:» напиши саме її.", o.title) : "",
      "- " + ZG.t("Мова питань і відповідей: {0}", o.taskLang),
      "- " + ZG.t("Мова пояснень: {0}", o.explLang),
      "- " + ZG.t("Кількість питань: {0}", count),
      "- " + ZG.t("Складність: {0}", diff),
      "- " + ZG.t("Обсяг тексту: {0}", trim),
      "",
      ZG.t("ФОРМАТ — ПЕРШИЙ РЯДОК НАЗВА, ДАЛІ КОЖНА КАРТКА З НОВОГО РЯДКА:"),
      ZG.t("Назва: назва гри"),
      ZG.t("Предмет: шкільний предмет"),
      ZG.t("питання ; відповідь ; пояснення ; хибна1 | хибна2 | хибна3"),
      "- " + ZG.t("Розділювач частин — крапка з комою (;). Усередині питання чи відповіді крапки з комою не став."),
      "- " + ZG.t("Кожна картка — ОКРЕМИЙ РЯДОК рівно з чотирма частинами. Після хибних варіантів — Enter. Не склеюй картки в один абзац і не став «;» у кінці рядка."),
      "- " + ZG.t("Групуй картки за темами: перед кожною групою — рядок «## Назва теми» (2–6 тем). Якщо тема одна — не пиши заголовків."),
      "- " + ZG.t("Якщо правильних відповідей кілька, розділи їх вертикальною рискою в полі відповіді: варіант1 | варіант2. Формули пиши як є (наприклад 360 / КОБ), тут коса риска — це ділення."),
      emo ? "" : "- " + ZG.t("Хімічні рівняння пиши окремими рядками зі стрілкою -> і без коефіцієнтів, наприклад: H2 + O2 -> H2O"),
      ZG.t("ПІДХІД ДО РОЗВ'ЯЗАННЯ. Для кожного завдання спершу визнач, яке мислення воно перевіряє, і розв'язуй та пояснюй саме так. Пояснення — до 300 символів, мітки пиши саме цими словами з двокрапкою, кожну частину коротко:"),
      "- " + ZG.t("Обчислення (математика, фізика, хімія або задача з числами в будь-якому предметі): «Формула: … Розв'язання: … Пояснення: …». Формула — буквами чи словами з правила (h = Δp · 10 м), розв'язання — підстановка чисел і результат з одиницями (45 · 10 = 450 м), пояснення — одне речення, чому так. Спершу розв'яжи крок за кроком, потім пиши відповідь."),
      "- " + ZG.t("Правило мови (орфографія, граматика, переклад): «Правило: … Приклад: …»."),
      "- " + ZG.t("Подія, дата, історичний факт: «Факт: … Причина: … Наслідок: …» — лише ті частини, що є в матеріалі."),
      "- " + ZG.t("Поняття, процес чи явище (біологія, природознавство, географія без обчислень): «Суть: … Приклад: …»."),
      "- " + ZG.t("Література: «Доказ: …» — епізод або коротка цитата з твору, що підтверджує відповідь."),
      "- " + ZG.t("Словник, термін, переклад: одне коротке речення-приклад без міток."),
      ZG.t("У поясненні не став крапку з комою."),
      "- " + ZG.t("Пиши пояснення простими словами для віку {0}; порожні фрази на кшталт «Запам'ятай: …» не додавай.", o.age),
      "",
      ZG.t("ПЕРЕД ВІДПОВІДДЮ ПЕРЕВІР КОЖНУ КАРТКУ:"),
      ZG.t("1. Відповідь збігається з матеріалом."),
      ZG.t("2. Розрахунки, формули, рівняння й одиниці правильні."),
      ZG.t("3. Питання зрозуміле без підручника та малюнка, усі дані є в ньому."),
      ZG.t("4. Жоден хибний варіант не є правильним."),
      ZG.t("5. Правдоподібність: підстав відповідь назад в умову й оціни, чи має результат сенс у реальному світі (тиск, висота, швидкість, температура, вік, ціна). Якщо шкільне спрощене правило дає нереальне число (наприклад, «1 мм рт. ст. на кожні 10 м» для висоти 8 км), відповідь дай за правилом підручника, у поясненні коротко скажи, що це шкільне наближення, і додай рядок «? …»."),
      ZG.t("Якщо фото розмите, текст обрізаний, умова неповна або розрахунок чи факт викликає сумнів, одразу після картки додай окремий рядок:"),
      ZG.t("? коротка причина, що саме перевірити"),
      "",
      "- " + ZG.t("Хибні варіанти не можуть бути теж правильними за текстом (наприклад, інший ізотоп, який теж згадано, чи інша допустима одиниця). Числа пиши з десятковою комою, як у матеріалі; формули — символами (φ, ′, ², √, ≠, Δ, →), а не словами «phi», «delta»."),
      "- " + ZG.t("Пиши грамотно, без вигаданих слів і без символів інших абеток."),
      "- " + ZG.t("Факти бери лише з матеріалу, нічого не вигадуй (власні тут — тільки розв'язки завдань і хибні варіанти)."),
      ...(emo ? ["", ZG.t("КАРТИНКИ-ЕМОДЗІ (гравці ще малі й краще сприймають картинки, ніж текст):"),
        "- " + ZG.t("Малюнки з аркуша заміни кольоровими емодзі, найближчими за змістом: 🐶 🍎 🚗 ☀️ 🏠."),
        "- " + ZG.t("Питання — емодзі або ряд емодзі через пробіл. Відповідь — одне емодзі або 1–2 прості слова."),
        "- " + ZG.t("Типи завдань:"),
        "  " + ZG.t("«Що далі?» — ряд із 5–6 емодзі з закономірністю і знаком ? у кінці: 🚌 🚗 🚌 🚗 🚌 ? ; 🚗"),
        "  " + ZG.t("пари «хто де живе», «хто що їсть»: 🐰 ; 🥕"),
        "  " + ZG.t("«порахуй»: 🍎 🍎 🍎 ; 3"),
        "  " + ZG.t("«якого кольору»: 🍋 ; 🟨"),
        "- " + ZG.t("Пояснення — коротке речення, яке можна прочитати дитині вголос."),
        "- " + ZG.t("Не став стрілок у картках."),
      ] : []),
      "",
      ZG.t("ПРИКЛАД ФОРМАТУ (не з твого матеріалу):"),
      ZG.t("Назва: Річки України"),
      ZG.t("Предмет: Географія"),
      ZG.t("Найдовша річка України ; Дніпро ; Тече через усю країну з півночі на південь. ; Дністер | Десна | Південний Буг"),
      ZG.t("Площа квадрата зі стороною 5 см ; 25 см² ; Формула: S = a · a. Розв'язання: 5 · 5 = 25 см². Пояснення: площа квадрата — це сторона, помножена сама на себе. ; 20 см² | 10 см² | 30 см²"),
      "",
      ...(bil === "off" ? [] : [bil === "on" ? ZG.t("ПРИКЛАД ДЛЯ МАТЕРІАЛУ АНГЛІЙСЬКОЮ (двомовна гра):") : ZG.t("ПРИКЛАД ДЛЯ УРОКУ АНГЛІЙСЬКОЇ МОВИ (двомовна гра):"),
      "Мова: en",
      "What is the main idea of the passage? // Яка головна ідея уривка? ; Memory shapes identity // Пам'ять формує ідентичність ; The author links remembered events to a sense of self. // Автор пов'язує пережиті події з відчуттям себе. ; A new law // Новий закон | A weather report // Прогноз погоди | A travel guide // Путівник"]),
      "- " + ZG.t("Без нумерації, пояснень від себе і будь-якого іншого тексту — тільки рядок «Назва:», заголовки тем і рядки карток."),
      "",
      ZG.t("Матеріал:"),
      (o.material || "").trim() || ZG.t("[встав сюди текст або прикріпи фото аркуша]"),
    ].join("\n");
  }

  const DEF = { role: "student", text: "", t: "", au: "", ag: "m", cc: "UA", ex: "", q: "", a: "", cs: null, th: "", ul: "", pc: "std", pd: "norm", pt: "short", tl: "", fun: 0 };
  /** Колода «хімічна», якщо більшість відповідей схожі на символи/формули або є рівняння. */
  const looksChem = (r) => {
    if (r.eqs.length) return true;
    if (!r.pairs.length) return false;
    const an = r.pairs.map((p) => String(p[1]).split(/\s+\/\/\s+/)[0].trim());
    if (an.filter((x) => ZG.isIon(x)).length >= 2) return true; /* 29.12: йони й рівняння у відповідях — точно хімія */
    return an.filter((x) => ZG.isChem(x)).length / an.length >= 0.5;
  };
  const MAXLEN = 3500;

  ZG.route("create", () => {
    const hs = history.state || {};
    const way = (ui.way || hs.way) === "file" ? "file" : "sheet"; ui.way = ""; /* який плитці відповідає блок: «З аркуша» чи «З файлу» */
    ZG.setTheme(myTheme());
    proChip();
    const pr = ZG.profile.get();
    /* вік гравців: учень грає сам — його вік; батьки й репетитори роблять гру для дітей — не «Дорослі» */
    const roleNow = validRole(pr.role);
    const agDef = roleNow === "student" ? (ZG.AGES[pr.age] ? pr.age : DEF.ag) : roleNow === "parent" ? (ZG.AGES[pr.age] && pr.age !== "a" ? pr.age : "p") : "m";
    const st = Object.assign({}, DEF, { role: roleNow, ag: agDef, cc: ZG.studyCountry() }, ZG.store.get("zg2:creator", {}));
    if (st.role === "teacher") st.role = "tutor";
    if (roleNow !== "student" && st.ag === "a" && !st.agx) st.ag = agDef; /* «Дорослі» з анкети батьків, збережене до 26.12 */
    if (ROLE_KEYS.indexOf(st.role) < 0) st.role = "student";
    if (!ZG.COUNTRIES[st.cc]) st.cc = ZG.studyCountry();
    if (!ZG.AGES[st.ag]) st.ag = "m";
    if (PC.indexOf(st.pc) < 0) st.pc = DEF.pc;
    if (PD.indexOf(st.pd) < 0) st.pd = DEF.pd;
    if (PT.indexOf(st.pt) < 0) st.pt = DEF.pt;
    /* «Налаштування: За Зграєю» на головній (06.12) — стандартні значення запиту */
    if (st.mset !== "adv") { st.pc = "std"; st.pd = "norm"; st.pt = "short"; delete st.pi; st.fun = 0; }
    /* після створення гри поле «Матеріал» і назва наступного разу порожні — не треба виділяти й стирати старе */
    /* після створення гри (і один раз після оновлення) поле «Матеріал», назва, підписи колонок і тип роботи
       знову порожні — щоб у нову гру не потрапили тексти з попередньої чи з прикладу */
    /* F5 на готовій грі: матеріал лишається, щоб гру можна було виправити (26.12) */
    if (sbOld(st) && !(hs.crs === 4 && !ui.crStep && st.last)) { st.sb = ""; st.msb = "auto"; st.sbAuto = 1; }
    delete st.sbFresh; ZG.store.set("zg2:creator:v4", 1);
    if ((st.made && !(hs.crs === 4 && !ui.crStep && st.last)) || !ZG.store.get("zg2:creator:v3", 0)) { st.text = ""; if (!st.tFresh) st.t = ""; st.q = ""; st.a = ""; st.ex = ""; delete st.bi; delete st.made; ZG.store.set("zg2:creator:v3", 1); }
    delete st.tFresh; /* назву щойно вписали на головній — її не стираємо (20.12) */
    if (["uk", "en"].indexOf(st.ul) < 0) st.ul = ["uk", "en"].indexOf(ZG.lang) >= 0 ? ZG.lang : "uk";
    const save = () => ZG.store.set("zg2:creator", st);
    /* 20.12: назва й предмет — «За Зграєю» (з матеріалу) або «Власна/Власний»; вибір із головної зберігається (правило 5) */
    const tMode = st.mt === "own" ? "own" : st.mt === "auto" ? "auto" : (st.t || "").trim() && !st.tAuto ? "own" : "auto";
    const sbMode = st.msb === "own" ? "own" : st.msb === "auto" ? "auto" : st.sb && !st.sbAuto ? "own" : "auto";
    if (tMode === "auto") st.tAuto = 1; else st.tAuto = 0;
    if (sbMode === "auto") st.sbAuto = 1; else if (st.sb) st.sbAuto = 0;

    const roleBtns = ROLE_KEYS.map((k) => `<button type="button" data-role="${k}" aria-pressed="${st.role === k}">${E(roleInfo(k).name)}</button>`).join("");
    const ageOpts = Object.keys(ZG.AGES).map((k) => `<option value="${k}">${E(ZG.t(ZG.AGES[k]))}</option>`).join("");
    const ageSeg = `<div class="seg cr-agseg" role="group" aria-label="${E(ZG.t("Вік гравця"))}">${["k", "p", "m", "t", "a"].map((k) => `<button type="button" data-agv="${k}">${E(ZG.t(ZG.AGES[k]).replace(/ років| лет| years/, ""))}</button>`).join("")}</div>`;
    const ccOpts = Object.keys(ZG.COUNTRIES).map((k) => `<option value="${k}">${E(ZG.t(ZG.COUNTRIES[k].name))}</option>`).join("");
    const ulOpts = ["uk", "en"].map((l) => `<option value="${l}">${E(ZG.LANGS[l])}</option>`).join("");
    const L = swLabels();
    const sw = (key, vals, title) => `<div class="sw-row"><span class="sw-l">${E(title)}</span><div class="seg cr-sw" role="group" aria-label="${E(title)}" data-sw="${key}">${vals.map((v, i) =>
      `<button type="button" data-v="${v}" aria-pressed="${(key === "pi" ? piOf(st) : st[key]) === v}">${E(L[key][i][0])}${L[key][i][1] ? `<small>${E(L[key][i][1])}</small>` : ""}</button>`).join("")}</div></div>`;

    $("#app").innerHTML = `<div class="zg-create" data-route="create">
      <div class="cr-top"><button class="btn ghost sm" id="cr-home">← ${E(ZG.t("Головна"))}</button>${tuneBtn("cr-tune")}</div>
      <nav class="cr-nav" aria-label="${E(ZG.t("Кроки створення гри"))}">${[ZG.t("Назва"), way === "file" ? ZG.t("Файл") : ZG.t("Фото"), ZG.t("Матеріал"), ZG.t("Гра")].map((x, i) => `<button type="button" data-go="${i + 1}"${i === 3 ? " disabled" : ""}><i>${i + 1}</i><span>${E(x)}</span></button>`).join("")}</nav>
      <div class="cr-step" data-step="1" tabindex="-1" hidden>
      <details class="panel cr-adv" id="cr-adv"><summary><span>${E(ZG.t("Розширені налаштування"))}</span><small class="mute">${E(ZG.t("роль, вік, країна, стиль…"))}</small></summary>
        <p class="mute small cr-adv-l">${E(ZG.t("Я створюю гру як:"))}</p>
        <div class="seg cr-roles" role="group" aria-label="${E(ZG.t("Роль"))}">${roleBtns}</div>
        <p class="cr-rolehint" id="cr-rolehint"></p>
        <label class="f" for="cr-au">${E(ZG.t("Підпис автора"))}</label>
        <input id="cr-au" maxlength="30">
        <div id="cr-pmrow" hidden><label class="f" for="cr-pm">${E(ZG.t("Повідомлення дитині (необов'язково)"))}</label>
          <input id="cr-pm" maxlength="140" placeholder="${E(ZG.t("Напр.: Ти впораєшся! Потренуйся 10 хвилин."))}"></div>
        <div class="grid2">
          <div><label class="f" for="cr-ag">${E(ZG.t("Вік гравців"))}</label><select id="cr-ag">${ageOpts}</select></div>
          <div><label class="f" for="cr-cc">${E(ZG.t("Країна школи"))}</label><select id="cr-cc">${ccOpts}</select></div>
          <div><label class="f" for="cr-ex">${E(ZG.t("До якої роботи готуємось"))}</label><select id="cr-ex"></select></div>
          <div><label class="f" for="cr-th">${E(ZG.t("Стиль гри"))}</label><select id="cr-th"></select></div>
          <div><label class="f" for="cr-q">${E(ZG.t("Підпис колонки 1"))}</label><input id="cr-q" maxlength="24" placeholder="${E(ZG.t("Питання"))}"></div>
          <div><label class="f" for="cr-a">${E(ZG.t("Підпис колонки 2"))}</label><input id="cr-a" maxlength="24" placeholder="${E(ZG.t("Відповідь"))}"></div>
          <div><label class="f" for="cr-ul">${E(ZG.t("Мова інтерфейсу для дитини"))}</label><select id="cr-ul">${ulOpts}</select></div>
        </div>
        <label class="cr-check"><input type="checkbox" id="cr-cs"><span><b>${E(ZG.t("Великі й малі літери важливі"))}</b><small class="mute">${E(ZG.t("Для хімії обов'язково: Co (кобальт) і CO (чадний газ) — різні речовини."))}</small></span></label>
        <label class="cr-check"><input type="checkbox" id="cr-fun"><span><b>😄 ${E(ZG.t("Весела гра"))}</b><small class="mute">${E(ZG.t("AI додасть у кожну картку хоча б один дотепний варіант відповіді, щоб викликати посмішку. Тема картки не змінюється."))}</small></span></label>
        <div id="cr-pvrow" hidden>
          <label class="cr-check"><input type="checkbox" id="cr-pv"><span><b>🔒 ${E(ZG.t("Приватна колода"))}</b><small class="mute">${E(ZG.t("Відкривається лише з кодом, який ви дасте учням. У посиланні й на сервері лежить тільки шифр, а кнопок «Кинути виклик» у грі немає."))}</small></span></label>
          <div id="cr-pkrow" hidden><label class="f" for="cr-pk">${E(ZG.t("Код для учнів"))}</label>
            <div class="pv-row"><input id="cr-pk" maxlength="16" autocapitalize="characters" autocorrect="off" spellcheck="false" autocomplete="off"><button type="button" class="btn ghost sm" id="cr-pkgen">🎲 ${E(ZG.t("Новий код"))}</button></div>
            <p class="mute small">${E(ZG.t("Щонайменше 4 символи. Один код можна давати на всі колоди групи."))}</p></div>
        </div>
        <p class="mute small cr-langnote">${E(ZG.t("Пояснення можна писати українською, навіть якщо питання іншою мовою: так дитина краще зрозуміє свою помилку."))}</p>
        <button type="button" class="btn wide cr-ok" id="cr-advok">${E(ZG.t("Готово"))}</button>
      </details>

      <section class="panel cr-title">
        <span class="f cr-tl">${E(ZG.t("Назва гри"))}</span>
        <div class="seg cr-mode" role="group" aria-label="${E(ZG.t("Назва гри"))}" data-crm="t"><button type="button" data-v="auto" aria-pressed="${tMode === "auto"}">${E(ZG.t("За Зграєю"))}</button><button type="button" data-v="own" aria-pressed="${tMode === "own"}">${E(ZG.t("Власна"))}</button></div>
        <p class="mk-hint mute small" id="cr-th-auto"${tMode === "auto" ? "" : " hidden"}>${E(ZG.t("Назву візьмемо з матеріалу — потім можна змінити."))}</p>
        <input id="cr-t" maxlength="60" aria-label="${E(ZG.t("Назва гри"))}" placeholder="${E(ZG.t("Напр.: Тема 5, контрольна в п'ятницю"))}"${tMode === "own" ? "" : " hidden"}>
        <span class="f cr-tl">${E(ZG.t("Предмет"))}</span>
        <div class="seg cr-mode" role="group" aria-label="${E(ZG.t("Предмет"))}" data-crm="sb"><button type="button" data-v="auto" aria-pressed="${sbMode === "auto"}">${E(ZG.t("За Зграєю"))}</button><button type="button" data-v="own" aria-pressed="${sbMode === "own"}">${E(ZG.t("Власний"))}</button></div>
        <p class="mk-hint mute small" id="cr-sbh-auto"${sbMode === "auto" ? "" : " hidden"}>${E(ZG.t("Зграя сама визначить предмет із матеріалу — потім можна виправити."))}</p>
        <select id="cr-sb" aria-label="${E(ZG.t("Предмет"))}"${sbMode === "own" ? "" : " hidden"}><option value="">${E(ZG.t("— обери предмет —"))}</option>${ZG.SUBJECTS.map((s) => `<option value="${s[0]}">${s[2]} ${E(ZG.t(s[1]))}</option>`).join("")}</select>
        <details class="cr-set cr-set-top" id="cr-set"><summary><span>⚙️ ${E(ZG.t("Налаштування карток"))}</span><small>${E(ZG.t("вік, кількість, складність, картинки"))}</small></summary>
          ${validRole(ZG.profile.get().role) !== "student" ? `<div class="cr-agrow"><span class="sw-l">${E(ZG.t("Для якого віку гра?"))}</span>
            ${ageSeg}</div>` : ""}
          ${sw("pc", PC, ZG.t("Кількість питань"))}
          ${sw("pd", PD, ZG.t("Складність"))}
          ${sw("pt", PT, ZG.t("Скорочення тексту"))}
          ${sw("pi", PI, ZG.t("Картинки"))}
          <div class="sw-row"><label class="sw-l" for="cr-tlang">${E(ZG.t("Мова завдань"))}</label>
            <input id="cr-tlang" maxlength="30" autocomplete="off"></div>
          <label class="cr-check"><input type="checkbox" id="cr-bi"><span><b>${E(ZG.t("Двомовна гра"))}</b><small class="mute">${E(ZG.t("Кожна картка мовою матеріалу з перекладом. Для уроку іноземної мови вмикається сама."))}</small></span></label>
          <details class="cr-ptxt"><summary>${E(ZG.t("Показати текст запиту"))}</summary>
            <textarea id="cr-prompt" readonly rows="8" aria-label="${E(ZG.t("Промпт для AI"))}"></textarea></details>
        </details>
        <button type="button" class="btn wide cr-ok" id="cr-ok1">${E(ZG.t("Готово"))}</button>
      </section></div>

      <div class="cr-step" data-step="2" tabindex="-1" hidden><section class="panel cr-aibox">
        <div class="cr-agrow cr-ag2"><span class="sw-l">${E(ZG.t("Вік гравця"))}</span>${ageSeg}
          <p class="mute small" id="cr-agk" hidden>${E(ZG.t("Для 4–6 років AI зробить гру з картинками, без читання."))}</p></div>
        ${way === "file" ? `<h3>${E(ZG.t("Картки з файлу"))}</h3>
        <p class="mute small">${E(ZG.t("Готова таблиця «питання ; відповідь» (txt, csv, xlsx) стане картками одразу. Текст або завдання (docx, odt) піде в запит для AI."))}</p>
        <label class="btn alt cr-filebtn" for="cr-file">📄 ${E(ZG.t("Вибрати файл"))}</label>
        <input type="file" id="cr-file" class="vh" accept="${FILE_ACCEPT}">
        <p class="mk-busy mute small" id="cr-filebusy" aria-live="polite"></p>` : `<h3>${E(ZG.t("Картки з фото аркуша"))}</h3>
        ${ZG.PHOTO_AI && ZG.photoAI ? ZG.photoAI.html() : ""}`}
        <ol class="cr-how">
          <li><button type="button" class="btn ghost" id="cr-ai">📋 ${E(ZG.t("Копіювати запит"))}</button></li>
          <li>${E(way === "file" ? ZG.t("Відкрий будь-який AI-чат (ChatGPT, Gemini, Claude) і встав запит: текст файлу вже в ньому.") : ZG.t("Відкрий будь-який AI-чат (ChatGPT, Gemini, Claude), встав запит і додай фото аркуша."))}</li>
          <li>${E(ZG.t("Скопіюй відповідь AI, повернись сюди й натисни:"))} <button type="button" class="btn ghost cr-toans" id="cr-toans">📥 ${E(ZG.t("Вставити відповідь AI"))}</button></li>
        </ol>
        <details class="cr-src"><summary>${E(ZG.t("Де взяти матеріал"))}</summary>${ZG.sourcesHTML()}</details>
        <div id="cr-aiout" class="cr-aiout"></div>
      </section></div>

      <div class="cr-step" data-step="3" tabindex="-1" hidden><section class="panel">
        <label class="f cr-tl" for="cr-text">${E(ZG.t("Матеріал"))}</label>
        <textarea id="cr-text" rows="10" enterkeyhint="enter" inputmode="text" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="${E(ZG.t("Встав відповідь AI або свої рядки: питання ; відповідь"))}"></textarea>
        <div class="cr-tools"><button type="button" class="btn ghost sm" id="cr-paste">${E(ZG.t("Вставити з буфера"))}</button><button type="button" class="btn ghost sm" id="cr-clear">${E(ZG.t("Очистити все"))}</button></div>
        <div class="cr-stats" id="cr-stats" aria-live="polite"></div>
        <div class="cr-preview" id="cr-preview"></div>
        <div class="cr-wiki" id="cr-wiki" aria-live="polite"></div>
      </section>


      <button class="btn wide cr-go" id="cr-go">${E(ZG.t("Створити гру"))}</button></div>
      <div class="cr-step" data-step="4" tabindex="-1" hidden><div id="cr-result"></div></div></div>`;

    /* Кроки (рішення власника 26.12): на екрані лише активний блок; підтверджений закривається, відкривається наступний за флоу.
       Крок лежить в історії браузера, тож «Назад» телефона веде на попередній крок, а F5 лишає на місці. */
    let step = 0;
    const show = (n) => {
      step = n;
      const b4 = $("[data-go='4']"); if (n === 4) b4.disabled = false;
      ZG.$$(".cr-step").forEach((x) => (x.hidden = +x.dataset.step !== n));
      ZG.$$(".cr-nav button").forEach((b) => { const k = +b.dataset.go; b.classList.toggle("past", k < n); if (k === n) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current"); });
      window.scrollTo(0, 0);
    };
    const go = (n) => {
      if (n === step) return;
      const h = history.state || {};
      try { history.pushState(Object.assign({}, h, { crs: n, crd: (h.crd || 0) + 1, way }), "", location.href); } catch (e) {}
      show(n);
      const el = $(`.cr-step[data-step="${n}"]`); if (el) el.focus({ preventScroll: true });
    };
    ui.crGo = go;
    let advFrom = 0; /* крок, з якого відкрили «Розширені налаштування»: «Готово» повертає туди (28.12) */
    ui.crPop = (n) => { if (advFrom) { advFrom = 0; advShow(false); } if (n === 4 && !$("#cr-result").innerHTML) n = 3; show(n || 1); };
    const advShow = (open) => { $("#cr-adv").open = open; $(".cr-title").hidden = open; };
    ui.crAdv = () => { const from = step; go(1); advShow(true); advFrom = from > 1 ? from : 0; window.scrollTo(0, 0); { const x = $("#cr-adv summary"); if (x) x.focus({ preventScroll: true }); } };
    $("#cr-adv").addEventListener("toggle", () => { $(".cr-title").hidden = $("#cr-adv").open; });
    $("#cr-advok").onclick = () => { const back = advFrom; advFrom = 0; advShow(false); window.scrollTo(0, 0); ZG.haptic("success"); if (back) go(back); };
    $("#cr-ok1").onclick = () => { $("#cr-set").open = false; ZG.haptic("success"); go(2); };
    ZG.$$(".cr-nav button").forEach((b) => (b.onclick = () => go(+b.dataset.go)));

    const ta = $("#cr-text");
    let biUndo = "", tmr = 0;
    const fireInput = () => ta.dispatchEvent(new Event("input", { bubbles: true }));
    const tidy = () => { const n = ZG.normalizeMaterial(ta.value); if (n !== ta.value) { ta.value = n; fireInput(); } };
    $("#cr-clear").onclick = () => { ta.value = ""; fireInput(); ta.focus(); };
    /* картки, що злиплися в один рядок, розкладаємо самі: після вставляння й коли вийшли з поля */
    ta.addEventListener("change", tidy);
    const paste = () => {
      if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then((t) => {
        if (t.trim() && t.replace(/\s+/g, "") === $("#cr-prompt").value.replace(/\s+/g, "")) { ZG.toast(ZG.t("У буфері ще запит, а не відповідь. Скопіюй відповідь в AI-чаті."), true); return; }
        go(3);
        if (!t.trim()) { ta.focus(); return; }
        ta.value = ZG.normalizeMaterial(t); fireInput();
      }).catch(() => { go(3); ta.focus(); ZG.toast(ZG.t("Дозволь доступ до буфера або встав вручну: затисни поле → «Вставити»")); });
      else { go(3); ta.focus(); ZG.toast(ZG.t("Затисни поле й обери «Вставити»")); }
    };
    $("#cr-paste").onclick = paste; $("#cr-toans").onclick = paste;
    ta.addEventListener("paste", () => setTimeout(tidy, 0));
    const setRole = (r) => {
      st.role = r; save();
      ZG.$$(".cr-roles button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.role === r)));
      $("#cr-rolehint").textContent = roleInfo(r).hint;
      $("#cr-au").placeholder = ZG.t("Напр.: {0}", roleInfo(r).au);
      $("#cr-pmrow").hidden = r !== "parent";
      { const pr = $("#cr-pvrow"); if (pr) pr.hidden = !(r === "tutor" || r === "teacher") || !(ZG.priv && ZG.priv.supported()); }
      if (typeof refreshPrompt === "function" && $("#cr-prompt")) refreshPrompt();
    };
    const fillEx = () => {
      const ex = ZG.COUNTRIES[st.cc].exams;
      if (st.ex && ex.indexOf(st.ex) < 0) st.ex = "";
      $("#cr-ex").innerHTML = `<option value="">${E(ZG.t("— не важливо —"))}</option>` + ex.map((x) => `<option value="${E(x)}"${x === st.ex ? " selected" : ""}>${E(ZG.t(x))}</option>`).join("");
    };
    const fillTh = () => {
      const order = ZG.TOP10.concat(["space", "kids"]).filter((k) => ZG.THEMES[k]);
      $("#cr-th").innerHTML = `<option value="">${E(ZG.t("Автоматично — обирає гравець"))}</option>` +
        order.map((k) => `<option value="${k}"${k === st.th ? " selected" : ""}>${E(ZG.t(ZG.THEMES[k]))}</option>`).join("");
    };
    const fillTL = () => { const el = $("#cr-tlang"); el.placeholder = defTaskLang(st.cc); el.value = st.tl || ""; };
    const fillForm = () => {
      ta.value = st.text; $("#cr-t").value = st.t; $("#cr-sb").value = st.sb || ""; $("#cr-au").value = st.au; $("#cr-pm").value = st.pm || ""; $("#cr-ag").value = st.ag; $("#cr-cc").value = st.cc;
      $("#cr-q").value = st.q; $("#cr-a").value = st.a; $("#cr-ul").value = st.ul;
      fillEx(); fillTh(); fillTL(); setRole(st.role);
    };

    const renderParse = () => {
      const parsed = ZG.parseMaterial(st.text);
      /* назва від AI («Назва: …») — якщо користувач не вписав свою */
      if (parsed.title && (!(st.t || "").trim() || st.tAuto)) {
        st.t = st.tP = parsed.title; st.tAuto = 1; save();
        const ti = $("#cr-t"); if (ti && document.activeElement !== ti) ti.value = st.t; { const h = $("#cr-th-auto"); if (h) h.textContent = ZG.t("З матеріалу: «{0}»", st.t); }
      }
      else if (!parsed.title && st.tAuto && st.tP && st.t === st.tP) {
        /* назва прийшла з попереднього матеріалу, а в новому її немає — чужу не лишаємо (26.12) */
        st.t = st.tP = ""; save(); const ti = $("#cr-t"), h = $("#cr-th-auto"); if (ti) ti.value = ""; if (h) h.textContent = ZG.t("Назву візьмемо з матеріалу — потім можна змінити.");
      }
      /* предмет: від AI або здогадка, якщо людина не обрала сама */
      if (!st.sb || st.sbAuto) {
        const sb = parsed.subject || ZG.guessSubject(parsed.title || st.t, parsed.pairs);
        if (sb !== (st.sb || "")) { st.sb = sb; st.sbAuto = 1; save(); const se = $("#cr-sb"); if (se) se.value = sb; }
      }
      const n = parsed.pairs.length, m = parsed.eqs.length, b = parsed.bad.length;
      ZG.setChem(st.sb, parsed.pairs);
      $("#cr-cs").checked = st.cs == null ? looksChem(parsed) : !!st.cs;
      if (!n && !m && !b) { $("#cr-stats").innerHTML = `<span class="mute small">${E(ZG.t("Встав сюди відповідь AI або свої рядки."))}</span>`; $("#cr-preview").innerHTML = ""; return; }
      const total = n + m;
      const noHint = parsed.pairs.filter((p) => !p[2]).length;
      $("#cr-stats").innerHTML = `<span class="st ok">${E(nCards(n)).replace(/^(\d+)/, "<b>$1</b>")}</span><span class="st">${E(nEqs(m)).replace(/^(\d+)/, "<b>$1</b>")}</span>
        ${b ? `<span class="st bad">${E(ZG.t("Не розпізнано рядки: {0}", parsed.bad.slice(0, 8).join(", ") + (b > 8 ? "…" : "")))}</span>` : ""}
        ${parsed.autoHeads.length ? `<span class="st">${E(ZG.t("Теми: {0}", parsed.autoHeads.map((x) => "«" + x + "»").join(", ")))}</span>` : ""}
        ${total > 60 ? `<span class="st warn">${E(ZG.t("Більше 60 рядків: краще розбити на дві гри"))}</span>` : total && total < 5 ? `<span class="st warn">${E(ZG.t("Мало карток: додай хоча б 8–10"))}</span>` : ""}
        ${parsed.task ? `<span class="st ok">🔊 ${E(ZG.t("Завдання: {0}", parsed.task))}</span>` : st.ag === "k" && n ? `<span class="st warn">${E(ZG.t("Для малечі додай рядок «Завдання: …» — гра прочитає його дитині на початку"))}</span>` : ""}
        ${ZG.unknownPics && ZG.unknownPics(st.text).length ? `<span class="st warn">${E(ZG.t("Немає такої картинки: {0} — буде просто слово", ZG.unknownPics(st.text).slice(0, 6).map((x) => "{" + x + "}").join(" ")))}</span>` : ""}
        ${st.ag === "k" && ZG.newEmoji(st.text).length ? `<span class="st warn">${E(ZG.t("Ці емодзі можуть не показатися на старих телефонах: {0}", ZG.newEmoji(st.text).join(" ")))}</span>` : ""}
        ${n && noHint === n ? `<span class="st warn">${E(ZG.t("Додай пояснення після другої крапки з комою — це найкраще допомагає після помилки"))}</span>` : ""}`;
      const cards = parsed.pairs.slice(0, 5).map((p) => `<div class="pv-card"><span class="pv-q">${ZG.fmt(p[0])}</span><span class="pv-a">${ZG.fmt(p[1])}</span>${p[2] ? `<span class="pv-h">${ZG.chemHtml(p[2])}</span>` : `<span class="pv-h none">${E(ZG.t("без пояснення"))}</span>`}${p[3] ? `<span class="pv-d">${E(ZG.t("Хибні варіанти: {0}", "\u0001")).replace("\u0001", ZG.fmt(p[3]))}</span>` : ""}</div>`).join("");
      const eqs = parsed.eqs.slice(0, 4).map(([Lf, R]) => {
        const c = ZG.solveEq(Lf, R) || [];
        const side = (arr, off) => arr.map((f, i) => (c[off + i] > 1 ? `<b>${c[off + i]}</b>` : "") + ZG.fmt(f)).join(" + ");
        return `<div class="pv-eq">${side(Lf, 0)} → ${side(R, Lf.length)}</div>`;
      }).join("");
      const nDoubt = Object.keys(parsed.doubts || {}).length;
      const nTr = parsed.pairs.filter((x) => Array.isArray(x[4])).length;
      const bilMsg = nTr && !parsed.lang ? ZG.t("Є переклади « // », але немає рядка «Мова: en» — гра не стане двомовною.")
        : parsed.lang && !nTr ? ZG.t("Є рядок «Мова: {0}», але жодна картка не має перекладу « // ».", parsed.lang)
        : nTr && nTr < n ? ZG.t("Двомовна гра: {0} із {1} карток мають переклад.", nTr, n) : "";
      if (bilMsg) $("#cr-stats").insertAdjacentHTML("beforeend", `<span class="st warn">${E(bilMsg)}</span>`);
      else if (nTr) $("#cr-stats").insertAdjacentHTML("beforeend", `<span class="st ok">${E(ZG.t("Двомовна гра: усі картки з перекладом"))}</span>`);
      if (nTr) {
        $("#cr-stats").insertAdjacentHTML("beforeend", `<button type="button" class="btn ghost sm cr-onebtn" id="cr-one">${E(ZG.lang === "custom" ? ZG.t("Лишити тільки переклад") : ZG.t("Лишити тільки українською"))}</button>`);
        $("#cr-one").onclick = () => {
          const old = ta.value; ta.value = ZG.dropOriginal(old); biUndo = old; fireInput(); clearTimeout(tmr); save(); renderParse(); $("#cr-text").focus({ preventScroll: true });
          ZG.toast(ZG.t("Готово: картки без оригіналу"));
        };
      } else if (biUndo) {
        $("#cr-stats").insertAdjacentHTML("beforeend", `<button type="button" class="linkbtn cr-onebtn" id="cr-two">${E(ZG.t("Повернути двомовну"))}</button>`);
        $("#cr-two").onclick = () => { ta.value = biUndo; biUndo = ""; fireInput(); clearTimeout(tmr); save(); renderParse(); };
      }
      $("#cr-preview").innerHTML = (nDoubt ? `<p class="st warn cr-doubt">⚠ ${E(ZG.t("AI не впевнений у картках: {0}. Перевір їх перед грою.", nDoubt))}</p>` : "") +
        (n && ZG.review ? `<p><button type="button" class="btn ghost sm" id="cr-review">🔍 ${E(ZG.t("Перевірити всі картки ({0})", n))}${st.vf && st.vf === ZG.hash(st.text || "") ? " ✔" : ""}</button></p>` : "") +
        (cards ? `<p class="mute small">${E(n > 5 ? ZG.t("Перші 5 з {0}:", n) : ZG.t("Так це виглядатиме:"))}</p>${cards}` : "") +
        (eqs ? `<p class="mute small">${E(ZG.t("Рівняння: коефіцієнти підібрано автоматично"))}</p>${eqs}` : "");
      const rb = $("#cr-review");
      if (rb) rb.onclick = () => ZG.review.open({
        text: st.text, verified: !!st.vf && st.vf === ZG.hash(st.text || ""),
        onApply: (txt, ver) => { const ta = $("#cr-text"); st.text = txt; if (ta) ta.value = txt; st.vf = ver ? ZG.hash(txt) : ""; save(); renderParse(); ZG.toast(ZG.t("Картки оновлено")); },
      });
    };

    /* Двомовна гра (рішення власника 28.12): предмет — іноземна мова, ввімкнено вручну або дитина вчиться за кордоном і гра — мовою школи.
       Інакше гра мовою з налаштувань, навіть якщо на аркуші англійські чи італійські підписи. */
    const bilMode = () => {
      if (st.bi) return "on";
      const sb = st.sb && !st.sbAuto ? st.sb : "";
      if (["english", "foreign", "dutch", "french", "german"].indexOf(sb) >= 0) return "on";
      if (st.cc !== "UA" && !(st.tl || "").trim()) return "on";
      return sb ? "off" : "lesson";
    };
    const makePrompt = () => buildMaterialPrompt({ bil: bilMode(),
      age: ZG.t(ZG.AGES[st.ag] || ZG.AGES.m), taskLang: (st.tl || "").trim() || defTaskLang(st.cc),
      explLang: ZG.lang === "custom" ? ZG.customPack().name || ZG.LANGS.uk : ZG.LANGS[ZG.lang] || ZG.LANGS.uk,
      pc: st.pc, pd: st.pd, pt: st.pt, pi: piOf(st), material: st.src || "", kid: st.ag === "k",
      country: ZG.COUNTRIES[st.cc] && st.cc !== "XX" ? ZG.t(ZG.COUNTRIES[st.cc].name) : "", exam: st.ex || "", role: st.role !== "student" ? roleInfo(st.role).name : "",
      subject: st.sb && !st.sbAuto ? ((ZG.subjectInfo(st.sb) || {}).name || "") : "", title: st.tAuto ? "" : (st.t || "").trim().slice(0, 60), fun: !!st.fun,
    });
    const refreshPrompt = () => { $("#cr-prompt").value = makePrompt(); };

    fillForm(); renderParse();
    refreshPrompt();
    /* Звірка з Вікіпедією (06.12, варіант 2): після «Фото → гра» — сама, інакше — кнопкою */
    let wikiRes = null, wikiBusy = false;
    const wikiHash = () => ZG.hash(st.text || "");
    const renderWiki = () => {
      const box = $("#cr-wiki"); if (!box) return;
      const pairs = ZG.parseMaterial(st.text).pairs;
      if (!ZG.wiki || !ZG.API || pairs.length < 1) { box.innerHTML = ""; return; }
      if (wikiBusy) { box.innerHTML = `<p class="wk-st mute">🔎 ${E(ZG.t("Звіряю картки з Вікіпедією…"))}</p>`; return; }
      const btn = `<button type="button" class="btn alt sm" id="cr-wikigo">🔎 ${E(ZG.t("Звірити з Вікіпедією"))}</button>`;
      if (!wikiRes) { box.innerHTML = `<div class="wk-row">${btn}<small class="mute">${E(ZG.t("Перевіримо відповіді за статтями Вікіпедії й позначимо сумнівні."))}</small></div>`; bindWiki(); return; }
      if (wikiRes.err) { box.innerHTML = `<div class="wk-row">${btn}<small class="bad">${E(wikiRes.err === "limit" ? ZG.t("Ліміт звірок на сьогодні вичерпано — спробуй завтра.") : ZG.t("Не вдалося звірити з Вікіпедією. Спробуй ще раз."))}</small></div>`; bindWiki(); return; }
      if (wikiRes.h !== wikiHash()) { box.innerHTML = `<div class="wk-row">${btn}<small class="mute">${E(ZG.t("Картки змінилися — звір ще раз."))}</small></div>`; bindWiki(); return; }
      const ch = wikiRes.checks, ok = ch.filter((c) => c.st === "ok").length, bad = ch.filter((c) => c.st === "doubt"), nf = wikiRes.n - ok - bad.length;
      const P = wikiRes.pairs;
      box.innerHTML = `<div class="wk-sum"><b>${E(ZG.t(ok ? "Звірено з Вікіпедією" : "Перевірка за Вікіпедією"))}</b>
          ${ok ? `<span class="st ok">✅ ${E(ZG.t("збігаються: {0}", ok))}</span>` : ""}${bad.length ? `<span class="st warn">⚠ ${E(ZG.t("варто перевірити: {0}", bad.length))}</span>` : ""}<span class="st">${E(ZG.t("у джерелі не знайдено: {0}", Math.max(0, nf)))}</span></div>
        ${bad.map((c) => `<div class="wk-doubt"><div><b>${E(ZG.t("Картка {0}", c.i + 1))}:</b> ${ZG.fmt(P[c.i] ? P[c.i][0] : "")} → <b>${ZG.fmt(P[c.i] ? P[c.i][1] : "")}</b></div>
          <div class="mute small">${E(c.why || "")}</div>${c.url ? `<a class="small" href="${E(c.url)}" target="_blank" rel="noopener">${E(ZG.t("Вікіпедія: {0}", c.title))} ↗</a>` : ""}</div>`).join("")}
        ${!bad.length ? `<p class="mute small">${E(!ok ? ZG.t("У Вікіпедії не знайдено матеріалу для перевірки цих карток. Це не означає, що вони правильні: звір їх із підручником.") : nf > 0 ? ZG.t("Суперечностей не знайдено серед звірених карток ({0}). Для інших ({1}) у Вікіпедії не знайдено матеріалу для перевірки: звір їх із підручником.", ok, nf) : ZG.t("Суперечностей не знайдено. Вікіпедія — не підручник: важливе все одно звір із ним."))}</p>` : ""}
        <p class="mute small wk-lic">${E(ZG.t("Джерело: Вікіпедія, ліцензія CC BY-SA."))} <button type="button" class="linkbtn" id="cr-wikigo">${E(ZG.t("Звірити ще раз"))}</button></p>`;
      bindWiki();
    };
    const runWiki = async () => {
      if (wikiBusy || !ZG.wiki) return;
      const pairs = ZG.parseMaterial(st.text).pairs; if (!pairs.length) return;
      wikiBusy = true; renderWiki();
      const h = wikiHash();
      try { const r = await ZG.wiki.check(pairs); wikiRes = Object.assign(r, { h, pairs: pairs.slice(0, 25) }); }
      catch (e) { wikiRes = { err: e.message || "unavailable", h }; }
      wikiBusy = false; renderWiki();
    };
    function bindWiki() { const b = $("#cr-wikigo"); if (b) b.onclick = runWiki; }
    ta.addEventListener("input", () => { clearTimeout(ta.__wk); ta.__wk = setTimeout(renderWiki, 400); });
    renderWiki();
    if (way === "sheet" && ZG.PHOTO_AI && ZG.photoAI) ZG.photoAI.bind({ makePrompt, ta, fireInput, wiki: runWiki, done: () => go(3) });
    if (way === "file") { const fi = $("#cr-file"); if (fi) fi.onchange = () => importFile(fi, $("#cr-filebusy")); }
    const srcNote = () => {
      const box = $("#cr-aiout"); if (!box || !st.src || $("#cr-srcnote")) return;
      box.insertAdjacentHTML("afterbegin", `<p class="cr-srcnote" id="cr-srcnote">📄 ${E(ZG.t("Текст із файлу «{0}» уже в запиті. Скопіюй запит, встав в AI-чат, а відповідь AI — у поле «Матеріал».", st.srcName || ""))} <button type="button" class="linkbtn" id="cr-srcx">${E(ZG.t("Прибрати текст файлу"))}</button></p>`);
      const x = $("#cr-srcx"); if (x) x.onclick = () => { delete st.src; delete st.srcName; save(); const nn = $("#cr-srcnote"); if (nn) nn.remove(); refreshPrompt(); };
    };
    if (st.src) setTimeout(() => { srcNote(); const b = $("#cr-ai"); if (b) b.scrollIntoView({ block: "center" }); }, 120);

    ta.oninput = () => { st.text = ta.value; clearTimeout(tmr); tmr = setTimeout(() => { save(); if (ta.isConnected) renderParse(); }, 150); };
    const bindField = (id, key, after) => { const el = $(id); el.oninput = el.onchange = () => { st[key] = el.value; save(); if (after) after(); }; };
    bindField("#cr-t", "t", () => { st.tAuto = 0; refreshPrompt(); });
    const tHint = () => { const h = $("#cr-th-auto"); if (h) h.textContent = (st.t || "").trim() && st.tAuto ? ZG.t("З матеріалу: «{0}»", st.t) : ZG.t("Назву візьмемо з матеріалу — потім можна змінити."); };
    tHint();
    ZG.$$("[data-crm] button").forEach((b) => (b.onclick = () => {
      const k = b.parentNode.dataset.crm, own = b.dataset.v === "own";
      ZG.$$("button", b.parentNode).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      if (k === "t") {
        st.mt = own ? "own" : "auto"; st.tAuto = own ? 0 : 1; if (!own) { st.t = ""; $("#cr-t").value = ""; } save();
        $("#cr-t").hidden = !own; $("#cr-th-auto").hidden = own;
        if (own) { $("#cr-t").value = st.t || ""; $("#cr-t").focus(); } else { renderParse(); tHint(); }
      } else {
        st.msb = own ? "own" : "auto"; st.sbAuto = own ? 0 : 1; if (!own) st.sb = ""; save();
        $("#cr-sb").hidden = !own; $("#cr-sbh-auto").hidden = own;
        if (own) { $("#cr-sb").value = st.sb || ""; $("#cr-sb").focus(); } else renderParse();
      }
      refreshPrompt();
    }));
    { const se = $("#cr-sb"); se.onchange = () => { st.sb = se.value; st.sbAuto = se.value ? 0 : 1; st.msb = "own"; save(); refreshPrompt(); }; } bindField("#cr-au", "au"); bindField("#cr-pm", "pm"); bindField("#cr-q", "q"); bindField("#cr-a", "a"); bindField("#cr-ex", "ex", refreshPrompt); bindField("#cr-th", "th"); bindField("#cr-ul", "ul");
    const agSync = () => { ZG.$$("[data-agv]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.agv === st.ag))); const nk = $("#cr-agk"); if (nk) nk.hidden = st.ag !== "k"; };
    agSync();
    ZG.$$("[data-agv]").forEach((b) => (b.onclick = () => { const sel = $("#cr-ag"); sel.value = b.dataset.agv; sel.dispatchEvent(new Event("change")); agSync(); }));
    $("#cr-ag").addEventListener("change", () => { st.agx = 1; delete st.agk; save(); }); /* вік вибрали самі — більше не підказуємо */
    bindField("#cr-ag", "ag", () => { agSync(); ZG.$$('[data-sw="pi"] button').forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.v === piOf(st)))); refreshPrompt(); });
    bindField("#cr-cc", "cc", () => { fillEx(); fillTL(); refreshPrompt(); });
    bindField("#cr-tlang", "tl", refreshPrompt);
    $("#cr-cs").onchange = () => { st.cs = $("#cr-cs").checked ? 1 : 0; save(); };
    $("#cr-bi").checked = !!st.bi;
    $("#cr-bi").onchange = () => { st.bi = $("#cr-bi").checked ? 1 : 0; save(); refreshPrompt(); };
    $("#cr-fun").checked = !!st.fun;
    $("#cr-fun").onchange = () => { st.fun = $("#cr-fun").checked ? 1 : 0; st.mset = "adv"; save(); refreshPrompt(); };
    /* приватна колода репетитора (20.12.2026) */
    if (ZG.priv && ZG.priv.supported()) {
      const pv = $("#cr-pv"), pk = $("#cr-pk"), pkrow = $("#cr-pkrow");
      const sync = () => { pv.checked = !!st.pv; pkrow.hidden = !st.pv; if (st.pv && !st.pk) { st.pk = ZG.priv.genCode(); save(); } pk.value = st.pk || ""; };
      pv.onchange = () => { st.pv = pv.checked ? 1 : 0; save(); sync(); };
      pk.oninput = () => { st.pk = ZG.priv.norm(pk.value); save(); };
      pk.onblur = () => { pk.value = st.pk || ""; };
      $("#cr-pkgen").onclick = () => { st.pk = ZG.priv.genCode(); save(); sync(); };
      sync();
    }
    ZG.$$(".cr-roles button").forEach((b) => (b.onclick = () => setRole(b.dataset.role)));
    ZG.$$("[data-sw] button").forEach((b) => (b.onclick = () => {
      const k = b.parentNode.dataset.sw;
      st[k] = b.dataset.v; st.mset = "adv"; save();
      ZG.$$("button", b.parentNode).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      refreshPrompt();
    }));
    /* кроки теж лежать в історії — повертаємось на головну через усі одразу */
    $("#cr-home").onclick = () => { const h = history.state || {}; if (h.zgh && h.crd && !hasGameParam()) history.go(-(h.crd + 1)); else nav("home"); };
    $("#cr-tune").onclick = () => tuneSheet({ get: () => st.pd, set: (v) => {
      st.pd = v; st.mset = "adv"; save(); refreshPrompt();
      ZG.$$('[data-sw="pd"] button').forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.v === v)));
    }, fun: () => !!st.fun, setFun: (v) => { st.fun = v; st.mset = "adv"; $("#cr-fun").checked = !!v; save(); refreshPrompt(); }, adv: () => ui.crAdv() });
    if (cameBack("tune")) setTimeout(() => { const b = $("#cr-tune"); if (b) b.click(); }, 0);
    let copiedT = 0;
    $("#cr-ai").onclick = () => {
      refreshPrompt();
      ZG.copy($("#cr-prompt").value);
      const b = $("#cr-ai");
      b.textContent = "✓ " + ZG.t("Скопійовано — тепер в AI-чат");
      clearTimeout(copiedT); copiedT = setTimeout(() => { b.textContent = "📋 " + ZG.t("Копіювати запит"); }, 2600);
    };
    $("#cr-go").onclick = () => { tidy(); if (st.src) { delete st.src; delete st.srcName; save(); } create(st); };

    /* F5 чи «Назад» із гри на кроці «Гра»: показуємо ту саму готову гру з бібліотеки (26.12) */
    if (hs.crs === 4 && !ui.crStep && st.last) {
      const x = ZG.library.list().find((y) => y.id === st.last), g = x && ZG.dec(x.raw);
      if (g && Array.isArray(g.p)) { show(4); renderResult(g, ZG.libLink(x), Object.assign({}, st, { t: g.t }), { pairs: g.p, eqs: g.e || [], heads: g.h, task: g.tk, lang: g.l }, g.cs, x.pg ? x.pk : ""); return; }
    }
    /* з якого кроку почати: куди веде флоу → де були до F5 чи «Назад» → є картки, то одразу «Матеріал» → з початку */
    const want = ui.crStep || (hs.crs === 4 ? 0 : hs.crs) || ((st.text || "").trim() ? 3 : st.src ? 2 : 1); ui.crStep = 0;
    if (hs.crs && hs.crs !== want && hs.crs !== 4) { step = hs.crs; go(want); }
    else { try { history.replaceState(Object.assign({}, history.state, { crs: want, way }), "", location.href); } catch (e) {} show(want); }
  });
  window.addEventListener("popstate", (e) => {
    /* «Назад» при відкритому вікні «Стиль і складність» закриває лише його, крок лишається */
    const ov = tuneClose || (() => { const b = ZG.$(".rv-wrap [data-act=cancel], .ph-ov .ph-x, .qr-full .btn"); return b && (() => b.click()); })(); /* також «Перевірка карток», вікно фото й QR (26.12) */
    if (ov) {
      ov();
      if (ZG.curRoute === "create") {
        /* вікно відкрили на першому кроці: «Назад» уже змінило адресу на головну — повертаємось, не перемальовуючи сторінку (26.12) */
        if (location.hash !== "#create") {
          let n = 2; const stop = (ev) => { ev.stopImmediatePropagation(); if (--n <= 0) off(); }, off = () => window.removeEventListener("hashchange", stop, true);
          window.addEventListener("hashchange", stop, true); setTimeout(off, 1000);
        }
        history.go(1); return;
      }
    }
    if (ZG.curRoute === "create" && location.hash === "#create" && $("[data-route=create]") && ui.crPop) ui.crPop((e.state || {}).crs);
  });

  function buildGame(st, parsed, cs) {
    const game = { v: 2, t: ZG.cleanTitle(st.t || "") || ZG.t("Тренування"), au: ZG.cleanAuthor(st.au || ""), r: st.role, ag: st.ag, cc: st.cc, ex: st.ex || "",
      q: (st.q || "").trim() || ZG.t("Питання"), a: (st.a || "").trim() || ZG.t("Відповідь"), cs };
    if (st.th && ZG.THEMES[st.th]) game.th = st.th;
    if (st.ul) game.ul = st.ul;
    if (parsed.task) game.tk = parsed.task;
    if (parsed.lang && (parsed.pairs || []).some((c) => Array.isArray(c[4]))) { game.l = parsed.lang; game.tl = ZG.lang; } /* двомовна гра: мова завдання й мова перекладу */
    if (st.sb) game.sb = st.sb;
    if (st.role === "parent") { const pm = ZG.cleanText(st.pm || "", 140, { phones: false, bad: false }); if (pm) game.pm = pm; } /* коротке повідомлення від батьків: бачить дитина */
    if (st.vf && st.vf === ZG.hash(st.text || "")) game.vf = 1; /* «Перевірено дорослим» — довіра, не доказ; скидається, якщо текст змінили */
    if (ZG.BUILD) game.zv = ZG.BUILD; /* у якій збірці зроблено: додаток старшої збірки спершу оновиться (15.12.2026) */
    if (parsed.heads && parsed.heads.length) game.h = parsed.heads; /* теми «## …» — групи в шпаргалці */
    game.p = parsed.pairs; game.e = parsed.eqs;
    return game;
  }
  function saveGame(game) {
    const raw = ZG.enc(game), id = ZG.hash(raw);
    ZG.library.add(Object.assign({}, game, { id, raw }));
    if (ZG.track) { const sid = ZG.statsGid(raw); ZG.statsMarkSeen(sid); ZG.track("game_create", { gid: sid, game: ZG.statsMeta(game) }); }
    return { raw, id, link: ZG.link({ g: raw }) };
  }

  /** Назви картинок {…}, яких ще немає в наборі Зграї, — на сервер для черги малювання (05.12, рішення власника: «доростаємо бібліотеку»).
      Лише назви, без матеріалу й особистих даних; помилки ігноруються, створення гри не чекає. */
  function reportMissingPics(st) {
    try {
      const names = (ZG.unknownPics ? ZG.unknownPics(st.text) : []).map((n) => String(n).trim().slice(0, 30)).filter(Boolean).slice(0, 20);
      if (!names.length || !ZG.API || !window.fetch) return;
      fetch(ZG.API + "/api/pics/missing", { method: "POST", headers: { "content-type": "application/json" }, keepalive: true,
        body: JSON.stringify({ names, lang: ZG.lang, ag: st.ag }) }).catch(() => {});
    } catch (e) { /* не заважаємо створенню гри */ }
  }
  function create(st) {
    const parsed = ZG.parseMaterial(st.text);
    if (!parsed.pairs.length && !parsed.eqs.length) {
      ZG.toast(ZG.t("Спочатку встав матеріал: хоча б кілька рядків «питання ; відповідь»"), true); ZG.haptic("error");
      if (ZG.touched) $("#cr-text").focus();
      return;
    }
    const cs = st.cs == null ? (looksChem(parsed) ? 1 : 0) : st.cs ? 1 : 0;
    reportMissingPics(st);
    const game = buildGame(st, parsed, cs);
    if (isPrivate(st)) {
      if (!ZG.priv.validCode(st.pk)) { ZG.toast(ZG.t("Код для учнів — щонайменше 4 літери або цифри"), true); ZG.haptic("error"); if (ui.crAdv) ui.crAdv(); return; }
      game.pv = 1;
      const btn = $("#cr-go"); if (btn) btn.disabled = true;
      saveGamePrivate(game, st.pk).then((res) => {
        if (btn) btn.disabled = false;
        st.made = 1; st.last = res.id; ZG.store.set("zg2:creator", st);
        ZG.haptic("success");
        renderResult(game, res.link, st, parsed, cs, st.pk);
      }, () => { if (btn) btn.disabled = false; ZG.toast(ZG.t("Не вдалося зашифрувати колоду. Спробуйте в Chrome або Safari."), true); });
      return;
    }
    const link = ZG.gameLink(game);
    const res = saveGame(game);
    st.made = 1; st.last = res.id; ZG.store.set("zg2:creator", st);
    ZG.haptic("success");
    renderResult(game, res.link || link, st, parsed, cs);
  }
  const isPrivate = (st) => !!(st.pv && (st.role === "tutor" || st.role === "teacher") && ZG.priv && ZG.priv.supported());
  /** Приватна колода: у бібліотеці репетитора — гра, шифр і код; назовні йде лише шифр. */
  async function saveGamePrivate(game, code) {
    const res = saveGame(game);
    const tok = await ZG.priv.lock(res.raw, code);
    ZG.library.add(Object.assign({}, game, { id: res.id, raw: res.raw, tok, pk: ZG.priv.norm(code) }));
    return { raw: res.raw, id: res.id, tok, link: ZG.link({ g: tok }) };
  }

  /** Теми, що потрапили в частину карток [from, from + n): тему, розрізану навпіл, повторюємо на початку наступної частини. */
  function partHeads(heads, from, n) {
    const out = [];
    (n && Array.isArray(heads) ? heads : []).forEach((h) => {
      if (h[0] >= from + n) return;
      const x = [Math.max(0, h[0] - from), h[1]];
      if (out.length && out[out.length - 1][0] === x[0]) out[out.length - 1] = x; else out.push(x);
    });
    return out;
  }
  /** Розбиває матеріал на частини ≤60 рядків, щоб кожне посилання було коротше за MAXLEN. */
  function splitParts(st, parsed, cs) {
    const rows = parsed.pairs.map((p) => ({ p })).concat(parsed.eqs.map((e) => ({ e })));
    let k = Math.max(2, Math.ceil(rows.length / 60));
    for (; k <= rows.length; k++) {
      const size = Math.ceil(rows.length / k), parts = [];
      for (let i = 0; i < rows.length; i += size) parts.push(rows.slice(i, i + size));
      const games = parts.map((chunk, i) => {
        const g = buildGame(Object.assign({}, st, { t: ((st.t || "").trim() || ZG.t("Тренування")) + " (" + (i + 1) + "/" + parts.length + ")" }),
          { pairs: chunk.filter((r) => r.p).map((r) => r.p), eqs: chunk.filter((r) => r.e).map((r) => r.e), heads: partHeads(parsed.heads, i * size, chunk.filter((r) => r.p).length), task: parsed.task, lang: parsed.lang }, cs);
        return g;
      });
      if (games.every((g) => ZG.gameLink(g).length <= MAXLEN)) return games;
    }
    return null;
  }

  function shareBlocks(game, link, code) {
    const role = game.r, t = game.t, ex = game.ex ? ZG.t(game.ex) : "", au = game.au;
    const kidsNoTg = game.cc !== "UA";
    const sh = [];
    let html = "";
    if (role === "student") {
      const txt = ZG.t("Кидаю виклик: гра «{0}». Пройди й спробуй побити мій рейтинг!", t);
      html = `<h3>${E(ZG.t("Кинути виклик друзям"))}</h3><p class="mute small">${E(ZG.t("Друзі грають на твоєму матеріалі. У кого вищий рейтинг?"))}</p>${ZG.shareButtons("sh-main", txt, link, { noTelegram: kidsNoTg, main: ZG.t("Кинути виклик") })}`;
      sh.push(["sh-main", txt]);
    } else if (role === "parent") {
      const txt = (ex ? ZG.gt("Зробив для тебе гру «{0}» до роботи «{1}». Спробуй дійти до рівня Майстер!", "Зробила для тебе гру «{0}» до роботи «{1}». Спробуй дійти до рівня Майстер!", "Зробив(-ла) для тебе гру «{0}» до роботи «{1}». Спробуй дійти до рівня Майстер!", t, ex) : ZG.gt("Зробив для тебе гру «{0}». Спробуй дійти до рівня Майстер!", "Зробила для тебе гру «{0}». Спробуй дійти до рівня Майстер!", "Зробив(-ла) для тебе гру «{0}». Спробуй дійти до рівня Майстер!", t)) + (au ? " " + au : "");
      html = `<h3>${E(ZG.t("Надіслати дитині"))}</h3><p class="mute small">${E(ZG.t("Дитина відкриє гру за посиланням — без реєстрації і без встановлення."))}</p>${ZG.shareButtons("sh-main", txt, link, { noTelegram: kidsNoTg, main: ZG.t("Надіслати дитині") })}`;
      sh.push(["sh-main", txt]);
    } else {
      const txt = (ex ? ZG.t("Тренування до роботи «{0}»: «{1}». Потренуйся 2–3 рази, краще в різні дні, потім натисни в меню гри «Звіт репетитору» і надішли мені повідомлення.", ex, t)
        : ZG.t("Тренування: «{0}». Потренуйся 2–3 рази, краще в різні дні, потім натисни в меню гри «Звіт репетитору» і надішли мені повідомлення.", t)) + (au ? " " + au : "")
        + (code ? "\n" + ZG.t("Код для входу: {0}", code) : "");
      html = `<h3>${E(ZG.t("Надіслати учням"))}</h3><p class="mute small">${E(code ? ZG.t("Учні відкривають без реєстрації, але лише з кодом {0} — він уже є в тексті повідомлення.", code) : ZG.t("Учні відкривають без реєстрації. Звіти приходять вам у месенджер — вставте їх у кабінет."))}</p>
        ${ZG.shareButtons("sh-main", txt, link, { noTelegram: kidsNoTg, main: ZG.t("Надіслати учням") })}`;
      sh.push(["sh-main", txt]);
    }
    return { html, sh };
  }

  ZG.creator.parentsMsg = (game, code) => parentsMsg(game, code);
  function parentsMsg(game, code) {
    const t = game.t, ex = game.ex ? ZG.t(game.ex) : "", au = game.au;
    return [
      ZG.t("Шановні батьки!"),
      ex ? ZG.gt("Для підготовки до роботи «{0}» з теми «{1}» я підготував коротку гру-тренажер.", "Для підготовки до роботи «{0}» з теми «{1}» я підготувала коротку гру-тренажер.", "Для підготовки до роботи «{0}» з теми «{1}» я підготував(-ла) коротку гру-тренажер.", ex, t) : ZG.gt("Для повторення теми «{0}» я підготував коротку гру-тренажер.", "Для повторення теми «{0}» я підготувала коротку гру-тренажер.", "Для повторення теми «{0}» я підготував(-ла) коротку гру-тренажер.", t),
      "• " + ZG.t("Без реєстрації і без встановлення: гра відкривається за посиланням у браузері телефона чи комп'ютера."),
      "• " + ZG.t("Приватність: дані учнів не збираються на сервері. Прогрес зберігається лише на пристрої дитини, нік можна вибрати будь-який."),
      "• " + ZG.t("Після тренування дитина може сама надіслати мені звіт кнопкою «Звіт репетитору»."),
      "• " + ZG.t("За бажанням: у версії Pro є симулятор контрольної з прогнозом оцінки і порівняння прогнозу зі справжньою оцінкою. Безкоштовної версії для тренування достатньо."),
      code ? "• " + ZG.t("Гра приватна: відкривається лише з кодом {0}.", code) : "",
      ZG.gt("Буду вдячний, якщо підтримаєте дитину кількома словами. Дякую!", "Буду вдячна, якщо підтримаєте дитину кількома словами. Дякую!", "Буду вдячний(-на), якщо підтримаєте дитину кількома словами. Дякую!") + (au ? "\n" + au : ""),
    ].filter(Boolean).join("\n");
  }

  function renderResult(game, link, st, parsed, cs, code) {
    const role = game.r, t = game.t;
    const long = link.length > MAXLEN;
    const sb = shareBlocks(game, link, code);
    const teacherish = role === "teacher" || role === "tutor";
    let extra = "", qrBox = null;
    if (teacherish) {
      const qr = link.length <= 2900 ? ZG.qr(link, 4) : "";
      qrBox = (src) => `<button class="qr-box" id="cr-qrbtn" aria-label="${E(ZG.t("Показати QR на весь екран"))}"><img src="${src}" alt="${E(ZG.t("QR-код гри"))}"></button><p class="mute small">${E(ZG.t("QR для дошки або проєктора. Натисніть, щоб збільшити."))}</p>`;
      const ptxt = parentsMsg(game, code);
      sb.html += `<div class="cr-qr">${qr ? qrBox(qr)
        : `<p class="mute small">${E(ZG.t("Посилання задовге для QR-коду. Розбийте матеріал на менші колоди."))}</p>`}</div>`;
      extra = `<section class="panel cr-parents"><h3>${E(ZG.t("Повідомлення батькам"))}</h3><p class="mute small">${E(ZG.t("Готовий ввічливий текст для батьківського чату."))}</p>
        <pre class="cr-msg" id="cr-pmsg">${E(ptxt + "\n" + link)}</pre>${ZG.shareButtons("sh-par", ptxt, link, { main: ZG.t("Надіслати батькам") })}</section>
        <section class="panel cr-cab"><p><b>${E(ZG.t("Кабінет репетитора"))}</b> — ${E(ZG.t("призначте гру групі як ДЗ і бачте, хто вже потренувався."))}</p><button class="btn ghost" id="cr-cab">${E(ZG.t("Відкрити кабінет"))}</button></section>`;
      sb.sh.push(["sh-par", ptxt]);
    }
    if (role === "parent" && !ZG.pro.isPro()) {
      extra += `<a class="cr-pronote" href="#pro" id="cr-pronote"><b>Pro</b><span>${E(ZG.pro.trialUsed() || ZG.pro.trialLeft() === 0 ? ZG.t("Симулятор контрольної з прогнозом оцінки — у Pro") : ZG.t("Симулятор контрольної з прогнозом оцінки — у Pro, 14 днів безкоштовно"))}</span></a>`;
    }
    const box = $("#cr-result"); if (!box) return;
    box.innerHTML = `<section class="panel cr-done">
        <div class="done-h"><span class="done-badge">${E(ZG.t("Готово"))}</span><h2>${code ? "🔒 " : ""}${E(t)}</h2></div>
        ${code ? `<p class="cr-pvnote">🔒 ${E(ZG.t("Приватна колода. Код для учнів:"))} <b class="pv-code">${E(code)}</b></p>` : ""}
        <p class="mute small">${E(nCards(game.p.length))}${game.e.length ? ", " + E(nEqs(game.e.length)) : ""} · ${E(ZG.t("гра збережена в «Мої ігри» на цьому пристрої."))}</p>
        ${long ? `<div class="cr-warn"><b>${E(ZG.t("Посилання дуже довге ({0}).", ZG.plural(link.length, ZG.t("символ"), ZG.t("символи"), ZG.t("символів"))))}</b> ${E(ZG.t("Деякі месенджери можуть його обрізати. Краще розбити матеріал на частини до 60 рядків."))}
          <button class="btn sm" id="cr-split">${E(ZG.t("Розбити на частини"))}</button><div id="cr-parts"></div></div>` : ""}
        <a class="btn wide cr-play" id="cr-play" href="${E(link)}">${E(ZG.t("Грати зараз"))}</a>
        <a class="btn ghost wide cr-sheet" id="cr-sheet" href="${E(link + "&sheet=" + (["teacher", "tutor"].indexOf(validRole(ZG.profile.get().role)) >= 0 ? "class" : "1"))}">📄 ${E(ZG.t("Зробити шпаргалку"))}</a>
        <div class="cr-share">${sb.html}</div>
        <details class="cr-raw"><summary id="cr-linkh">${E(ZG.t("Посилання ({0})", ZG.plural(link.length, ZG.t("символ"), ZG.t("символи"), ZG.t("символів"))))}</summary><textarea readonly rows="3" id="cr-link">${E(link)}</textarea><button class="btn ghost sm" id="cr-copylink">${E(ZG.t("Копіювати посилання"))}</button></details>
      </section>${extra}`;
    sb.sh.forEach(([id, txt]) => { ZG.bindShare(id, txt, link); localizeShare(id); });
    /* коротке посилання для копіювання, повідомлення батькам і QR */
    let shareLink = link;
    $("#cr-copylink").onclick = () => ZG.copy(shareLink);
    ZG.short(link).then((sl) => {
      if (sl === link || !document.body.contains(box) || !$("#cr-link")) return;
      shareLink = sl;
      $("#cr-link").value = sl;
      $("#cr-linkh").textContent = ZG.t("Коротке посилання");
      const pm = $("#cr-pmsg"); if (pm) pm.textContent = parentsMsg(game, code) + "\n" + sl;
      const qi = $("#cr-qrbtn img"), q = ZG.qr(sl, 4); if (qi && q) qi.src = q;
      else if (q && qrBox && $(".cr-qr", box)) { $(".cr-qr", box).innerHTML = qrBox(q); bindQr(); } /* довга колода: QR з короткого посилання (26.12) */
      const warn = box.querySelector(".cr-warn > b"); if (warn) warn.parentNode.hidden = true;
    });
    if ($("#cr-cab")) $("#cr-cab").onclick = () => nav("teacher");
    if ($("#cr-pronote")) $("#cr-pronote").onclick = (e) => { e.preventDefault(); nav("pro"); };
    if ($("#cr-split")) $("#cr-split").onclick = () => {
      const games = splitParts(st, parsed, cs);
      if (!games) { ZG.toast(ZG.t("Не вдалося розбити автоматично. Скоротіть пояснення."), true); return; }
      if (code) {
        Promise.all(games.map((g) => { g.pv = 1; return saveGamePrivate(g, code); })).then((rs) => {
          $("#cr-parts").innerHTML = games.map((g, i) => `<div class="part-row"><b>🔒 ${E(g.t)}</b><span class="mute small">${E(nCards(g.p.length + g.e.length))}</span>
            <a class="btn sm" href="${E(rs[i].link)}">${E(ZG.t("Грати"))}</a><button class="btn ghost sm" data-cp="${i}">${E(ZG.t("Копіювати"))}</button></div>`).join("");
          ZG.$$("[data-cp]", $("#cr-parts")).forEach((b) => (b.onclick = () => { const i = +b.dataset.cp; ZG.copy(games[i].t + "\n" + ZG.shortNow(rs[i].link) + "\n" + ZG.t("Код для входу: {0}", code)); }));
          rs.forEach((r) => ZG.short(r.link));
          ZG.toast(ZG.t("Частини збережено в «Мої ігри»"));
        });
        return;
      }
      $("#cr-parts").innerHTML = games.map((g, i) => {
        const r = saveGame(g);
        return `<div class="part-row"><b>${E(g.t)}</b><span class="mute small">${E(nCards(g.p.length + g.e.length))}</span>
          <a class="btn sm" href="${E(r.link)}">${E(ZG.t("Грати"))}</a><button class="btn ghost sm" data-cp="${i}">${E(ZG.t("Копіювати"))}</button></div>`;
      }).join("");
      ZG.$$("[data-cp]", $("#cr-parts")).forEach((b) => (b.onclick = () => { const g = games[+b.dataset.cp]; ZG.copy(g.t + "\n" + ZG.shortNow(ZG.gameLink(g))); }));
      games.forEach((g) => ZG.short(ZG.gameLink(g)));
      ZG.toast(ZG.t("Частини збережено в «Мої ігри»"));
    };
    function bindQr() {
     const qb = $("#cr-qrbtn");
     if (qb) qb.onclick = () => {
      const ov = document.createElement("div");
      ov.className = "qr-full"; ov.setAttribute("role", "dialog");
      ov.innerHTML = `<img src="${ZG.qr(shareLink, 8)}" alt="${E(ZG.t("QR-код гри"))}"><p>${E(t)}</p><button class="btn">${E(ZG.t("Закрити"))}</button>`;
      const esc = (e) => { if (e.key === "Escape") { e.preventDefault(); shut(); } }, shut = () => { ov.remove(); document.removeEventListener("keydown", esc, true); if (qb.isConnected) qb.focus({ preventScroll: true }); };
      ov.onclick = shut; document.addEventListener("keydown", esc, true);
      document.body.appendChild(ov); $(".btn", ov).focus({ preventScroll: true });
     };
    }
    bindQr();
    ui.crGo(4);
  }
})();
