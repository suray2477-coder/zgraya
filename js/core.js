/* Зграя 2 — спільне ядро. Усі модулі користуються лише window.ZG.
   Без сервера: дані гри в посиланні (?g=), прогрес — у localStorage цього пристрою. */
(function () {
  "use strict";
  const ZG = (window.ZG = window.ZG || {});
  /* Збірка сайту = ?v= у посиланні на core.js (index.html), напр. "20261215a". Нові ігри запам'ятовують її в полі zv,
     щоб встановлений додаток знав, чи вміє він таку гру, чи спершу треба оновитися (15.12.2026). */
  ZG.BUILD = (function () { try { return new URL(document.currentScript.src).searchParams.get("v") || ""; } catch (e) { return ""; } })();
  /** Гру зроблено в новішій збірці, ніж ця (старі ігри без zv — завжди «не новіша»). */
  ZG.newerBuild = (zv) => !!zv && !!ZG.BUILD && String(zv) > ZG.BUILD;

  /* ---------- утиліти ---------- */
  ZG.$ = (s, root) => (root || document).querySelector(s);
  ZG.$$ = (s, root) => Array.from((root || document).querySelectorAll(s));
  ZG.esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  ZG.shuf = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  ZG.hash = (s) => { s = String(s); let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  ZG.now = () => Date.now();
  ZG.DAY = 864e5;
  const SUBS = "₀₁₂₃₄₅₆₇₈₉";
  const unsub = (s) => String(s).replace(/[₀-₉]/g, (c) => String(SUBS.indexOf(c)));
  /* «№ 162» = «162», «1 000» = «1000» (пробіл, нерозривний і вузький пробіли між групами цифр) */
  ZG.norm = (s) => unsub(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/№/g, " ").replace(/(\d)[ \u00a0\u202f](?=\d{3}(?!\d))/g, "$1").replace(/\s+/g, " ").trim();
  ZG.tight = (s) => unsub(s).replace(/\s+/g, "");
  ZG.isChem = (s) => /^(\d*\s*)?([A-Z][a-z]?\d*|\([A-Za-z0-9]+\)\d*)+$/.test(String(s).trim());
  ZG.isFormula = (s) => ZG.isChem(s) && /\d/.test(s);
  /** HTML-рядок; хімічні формули отримують нижні індекси. Безпечно (екранує). */
  ZG.fmt = (s) => (ZG.isFormula(s) && realFormula(s) ? ZG.esc(s).replace(/(\d+)/g, (m, d, o) => (o === 0 ? m : "<sub>" + m + "</sub>")) : ZG.chemHtml(s, (x) => ZG.emoWrap(ZG.esc(x))));
  /* ---------- формули й заряди йонів у тексті (29.12, рішення власника) ----------
     AI пише «SO42-», «Ca2+», «NH4+» — показуємо, як у підручнику: SO₄²⁻, Ca²⁺, NH₄⁺. Текст картки не міняємо, лише вигляд.
     Де закінчується індекс і починається заряд: простий йон (один елемент) — цифра належить заряду (Ca2+, S2-);
     складний — одна цифра це індекс (NH4+, NO3-), а з двох остання це заряд (SO42-, PO43-).
     Працює в хімії або якщо в самому рядку є безсумнівна хімія, щоб «PS5», «A4», вітамін «B12» чи оцінка «B+» лишилися собою. */
  const EL = new Set(("H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu " +
    "Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm").split(" "));
  const KNOWN = new Set(["H2O", "CO2", "SO2", "SO3", "NO2", "H2O2", "H2SO4", "HNO3", "NH3", "CH4", "CaCO3", "NaHCO3", "C6H12O6"]);
  const N_ = "[\\d₀-₉]*";
  const SPECIES = new RegExp("(\\d{0,2})((?:[A-Z][a-z]?" + N_ + "|[(\\[](?:[A-Z][a-z]?" + N_ + "|\\([A-Za-z\\d₀-₉]+\\)" + N_ + ")+[)\\]]" + N_ + ")+)" +
    "(?:(\\^| (?=\\d[+\\-−]))?(\\d?)([+\\-−])(?![\\p{L}\\p{N}+\\-−>=]))?(?![\\p{L}\\p{N}])", "gu");
  const ARROW = /->|→|=>/;
  let chemDeck = false;
  /** Увесь рядок — справді формула, а не схожа назва: «H1N1», «BBC1», «B2», «PS5» поза хімією лишаємо без індексів. */
  const SIMPLE = new Set(["H2", "O2", "O3", "N2", "F2", "Cl2", "Br2", "I2", "S8", "P4"]);
  const realFormula = (s) => {
    const b = String(s).trim().replace(/^\d+\s*/, ""), syms = b.match(/[A-Z][a-z]?/g) || [];
    if (!/\d/.test(b) || !syms.every((x) => EL.has(x)) || (b.match(/\d+/g) || []).some((n) => +n < 2)) return false;
    return chemDeck || (syms.length > 1 ? !/^PS\d$/.test(b) : SIMPLE.has(b));
  };
  const species = (coef, body, sep, dig, sign) => {
    const syms = body.match(/[A-Z][a-z]?/g) || [];
    if (!syms.length || !syms.every((x) => EL.has(x))) return null;
    const mono = syms.length === 1 && !/[(\[]/.test(body);
    let chg = "";
    if (sign) {
      chg = dig || "";
      if (!chg && !sep) {
        const m = body.match(/(\d+)$/), d = m ? m[1] : "", sq = /\]\d$/.test(body);
        if (sq || d.length >= 2 || (d.length === 1 && (/[₀-₉]\d$/.test(body) || (mono && body !== "I3")))) { chg = d.slice(-1); body = body.slice(0, -1); }
      }
      chg += sign === "+" ? "+" : "−";
    }
    const idx = (body.match(/\d+/g) || []).map(Number);
    /* «C14», «U235» — ізотопи, а не індекси */
    if (mono && idx.some((n) => n > 8 || n < 2)) return null;
    return { coef, body, chg, mono, plain: !idx.length && !chg, sure: KNOWN.has(body) };
  };
  const chemHits = (s) => {
    const hits = []; let m; SPECIES.lastIndex = 0;
    while ((m = SPECIES.exec(s))) {
      /* без (?<!…): старі iPhone (до iOS 16.4) не знають такого виразу, і сайт не відкрився б */
      if (m.index && /[\p{L}\p{N}]$/u.test(s.slice(0, m.index))) { SPECIES.lastIndex = m.index + 1; continue; }
      const x = species(m[1], m[2], m[3], m[4], m[5]); if (x) hits.push(Object.assign(x, { at: m.index, end: m.index + m[0].length }));
    }
    return hits;
  };
  /** Гра з хімії — формули показуємо в кожному рядку: предмет «Хімія» або щонайменше дві картки з рівнянням чи складним йоном (предмет міг бути вказаний хибно). */
  ZG.setChem = (sb, pairs) => {
    chemDeck = sb === "chemistry" || (pairs || []).filter((p) => { const t = p[0] + " \n " + p[1], a = ARROW.test(t); return /[A-Z]/.test(t) && chemHits(t).some((x) => !x.mono && !x.plain && (a || x.chg)); }).length >= 2;
  };
  ZG.chemHtml = (s, rest) => {
    s = String(s == null ? "" : s); rest = rest || ZG.esc;
    if (!/[A-Z]/.test(s)) return rest(s);
    const hits = chemHits(s), arrow = ARROW.test(s);
    if (!hits.some((x) => !x.plain) || !(chemDeck || hits.some((x) => x.sure || (arrow && !x.mono && !x.plain)))) return rest(s);
    const txt = (x) => rest(x.replace(/->|=>/g, "→"));
    let out = "", p = 0;
    hits.forEach((x) => { out += txt(s.slice(p, x.at)) + '<span class="chem">' + x.coef + ZG.esc(x.body).replace(/\d+/g, "<sub>$&</sub>") + (x.chg ? "<sup>" + x.chg + "</sup>" : "") + "</span>"; p = x.end; });
    return out + txt(s.slice(p));
  };
  /** Для порівняння відповідей: «SO₄²⁻» = «SO4^2-» = «SO4 2-» = «SO42-», «→» = «->». */
  const SUPS = "⁰¹²³⁴⁵⁶⁷⁸⁹";
  ZG.chemKey = (s) => unsub(s).replace(/[⁰¹²³⁴-⁹]/g, (c) => String(SUPS.indexOf(c))).replace(/⁺/g, "+").replace(/[⁻−–]/g, "-").replace(/→|=>/g, "->").replace(/[\s^]+/g, "");
  /** Відповідь — йон або рівняння з формулами (для них розрізняємо знак і регістр). */
  ZG.isIon = (s) => { const k = ZG.chemKey(s); return /[A-Z]/.test(k) && /[+\-]/.test(k) && k.replace(/->/g, "+").split("+").filter(Boolean).every((x) => /^\d*(?:[A-Z][a-z]?\d*|[()\[\]]\d*)+-?$/.test(x) && (x.match(/[A-Z][a-z]?/g) || []).every((e) => EL.has(e))); };
  /* 13.12: структуроване пояснення від AI — «Формула: … Розв'язання: … Пояснення: …», «Правило: … Приклад: …» тощо.
     Повертає [[мітка, текст], …] (мітка може бути порожньою для тексту перед першою міткою) або null, якщо міток немає (одна мітка рахується, лише якщо стоїть на початку). */
  const EXPL_L = ["Формула", "Розв'язання", "Розв’язання", "Розв'язок", "Пояснення", "Правило", "Приклад", "Факт", "Причина", "Наслідок", "Суть", "Доказ", "Перевірка",
    "Решение", "Пояснение", "Пример", "Следствие", "Доказательство", "Проверка",
    "Formula", "Solution", "Explanation", "Rule", "Example", "Fact", "Cause", "Effect", "Key idea", "Evidence", "Check",
    "Formel", "Lösung", "Erklärung", "Regel", "Beispiel", "Oplossing", "Uitleg", "Voorbeeld", "Wzór", "Rozwiązanie", "Wyjaśnienie", "Reguła", "Przykład"];
  const EXPL_RE = new RegExp("(^|[\\s.!?])(" + EXPL_L.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")\\s*:\\s+", "gu");
  ZG.explParts = (x) => {
    x = String(x || "").trim();
    const marks = [];
    let m; EXPL_RE.lastIndex = 0;
    while ((m = EXPL_RE.exec(x))) marks.push({ at: m.index + m[1].length, body: m.index + m[0].length, l: m[2] });
    if (!marks.length || (marks.length < 2 && marks[0].at > 0)) return null; /* одна мітка — лише на початку («Суть: …») */
    const out = [];
    if (marks[0].at > 0) out.push(["", x.slice(0, marks[0].at).trim()]);
    marks.forEach((k, i) => out.push([k.l, x.slice(k.body, i + 1 < marks.length ? marks[i + 1].at : x.length).trim()]));
    return out.filter((p) => p[1]);
  };
  /** Мітка «формули» — її виділяємо першою й помітніше (рішення власника 13.12: спершу формула). */
  ZG.isFormulaLabel = (l) => /^(формула|formula|formel|wzór)$/i.test(String(l || ""));
  /* ---------- емодзі-картинки ----------
     Емодзі в тексті картки збільшуються (span.emo); картка лише з емодзі (і «?») — це «картинка». */
  const EMO = /(?:\p{Extended_Pictographic}|\p{Regional_Indicator}{2})(?:\uFE0F|\u20E3|[\u{1F3FB}-\u{1F3FF}]|\u200D\p{Extended_Pictographic}\uFE0F?)*/gu;
  /* Власні картинки Зграї для малечі (js/pics.js): у тексті картки «{будка}», «{морква}». Поводяться як емодзі:
     показуються великими, голос читає назву. Невідома назва в дужках — просто слово. */
  const PIC = /\{([^{}\n]{1,30})\}/g;
  const unent = (n) => n.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  const picOf = (n) => (ZG.PICS ? ZG.PICS.find(unent(n)) : null);
  ZG.picId = picOf;
  ZG.hasPic = (s) => { let f = false; String(s == null ? "" : s).replace(PIC, (m, n) => { if (picOf(n)) f = true; return m; }); return f; };
  /** Текст без картинок: «{будка}» → «будка» (для голосу, підказок, звітів). */
  ZG.plain = (s) => String(s == null ? "" : s).replace(PIC, (m, n) => { const id = picOf(n); return id ? ZG.PICS.name(id) : n; });
  /** Невідомі назви в дужках, що трапились у тексті (для попередження в конструкторі). */
  ZG.unknownPics = (s) => { const out = new Set(); String(s || "").replace(PIC, (m, n) => { if (!picOf(n)) out.add(n.trim()); return m; }); return [...out]; };
  ZG.emoWrap = (html) => String(html).replace(EMO, (m) => '<span class="emo">' + m + "</span>").replace(PIC, (m, n) => {
    const id = picOf(n);
    return id ? '<span class="emo pic" role="img" aria-label="' + ZG.esc(ZG.PICS.name(id)) + '">' + ZG.PICS.svg(id) + "</span>" : n;
  });
  const picToEmo = (s) => String(s == null ? "" : s).replace(PIC, (m, n) => (picOf(n) ? "\u{1F5BC}" : n));
  ZG.emojiOnly = (s) => { s = picToEmo(s); return s.search(EMO) >= 0 && !s.replace(EMO, "").replace(/[\s?❓.,…]/g, ""); };
  /** Картка для малечі: «🐦 Де живе пташка?» → { emo: "🐦", text: "Де живе пташка?" } (картинку показуємо великою, слова — дрібно й читаємо вголос).
      «{гніздо} Хто тут живе?» → { emo: "{гніздо}", … }. */
  const TOK = new RegExp("\\{([^{}\\n]{1,30})\\}|" + EMO.source, "gu");
  ZG.splitEmo = (s) => {
    s = String(s == null ? "" : s); const emo = [];
    const text = s.replace(TOK, (m, n) => { if (n !== undefined) { if (picOf(n)) { emo.push("{" + n + "}"); return " "; } return n; } emo.push(m); return " "; });
    return { emo: emo.join(" "), text: text.replace(/\s+/g, " ").replace(/^[\s,.:;—–-]+/, "").trim() };
  };
  /** Емодзі новіші за Unicode 13 (2020): на старих Android/iOS показуються квадратиками — для малечі їх уникаємо. */
  ZG.NEW_EMO = /[\u{1FAE0}-\u{1FAFF}\u{1FAD7}-\u{1FADF}\u{1FAC3}-\u{1FACF}\u{1FAB7}-\u{1FABF}\u{1FAA9}-\u{1FAAF}\u{1FA87}-\u{1FA8F}\u{1FA75}-\u{1FA7C}\u{1F6DD}-\u{1F6DF}\u{1F7F0}\u{1F979}\u{1F9CC}]/gu;
  ZG.newEmoji = (s) => [...new Set(String(s || "").match(ZG.NEW_EMO) || [])];

  /* ---------- сховище (localStorage з захистом) ---------- */
  ZG.store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) {
      try { localStorage.setItem(k, JSON.stringify(v)); return true; }
      catch (e) {
        /* пам'ять браузера повна або заборонена: прогрес не збережеться — кажемо про це (раз на сесію) */
        if (!ZG._storeWarned && ZG.toast) { ZG._storeWarned = true; ZG.toast(ZG.t("Не вдалося зберегти: на пристрої немає місця. Прогрес може не зберегтися."), true); }
        return false;
      }
    },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} },
  };

  /* ---------- мова інтерфейсу ----------
     Ключ перекладу = український текст. ZG.t("Рівняння {0} з {1}", 3, 5).
     Мови інтерфейсу: uk (базова), en + «Інша мова» (custom: ES, IT, NL, PT, DE, PL, FR, RU — лише через переклад користувача/AI, без нашого власного перекладу): користувач вставляє власний переклад (JSON {"укр. текст":"переклад"}).
     Словники: ZG.I18N.en / ZG.I18N.ru заповнює js/i18n.js. Вибір: ?lang=, профіль, мова гри (game.ul), інакше uk. */
  ZG.I18N = ZG.I18N || { en: {}, ru: {} };
  ZG.LANGS = { uk: "Українська", en: "English", custom: "Інша мова" };
  ZG.lang = (function () {
    const q = new URLSearchParams(location.search).get("lang");
    const saved = (function () { try { return JSON.parse(localStorage.getItem("zg2:profile") || "{}").lang; } catch (e) { return ""; } })();
    /* 20.12: новий користувач (ще без згоди) — мова за країною: Україна → українська, інші → англійська.
       Тут швидка здогадка за часовим поясом і мовою браузера; на екрані згоди її уточнює країна за IP (ZG.geoLang). */
    const fresh = (function () { try { return !localStorage.getItem("zg2:consent"); } catch (e) { return false; } })();
    if (!ZG.LANGS[q] && !ZG.LANGS[saved] && fresh) {
      try {
        const tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || "");
        const nl = [].concat(navigator.languages || [], navigator.language || []).map((x) => String(x).toLowerCase());
        return /^Europe\/(Kyiv|Kiev|Zaporozhye|Uzhgorod|Simferopol)$/.test(tz) || nl.some((x) => x.startsWith("uk")) ? "uk" : "en";
      } catch (e) { return "uk"; }
    }
    return ZG.LANGS[q] ? q : ZG.LANGS[saved] ? saved : "uk";
  })();
  ZG.customPack = () => ZG.store.get("zg2:langpack", { name: "", dict: {} });
  ZG.t = function (s) {
    let out = s;
    if (ZG.lang !== "uk") {
      const pk = ZG.lang === "custom" ? ZG.customPack() : null;
      const d = pk ? pk.dict : ZG.I18N[ZG.lang] || {};
      if (d && typeof d[s] === "string" && d[s]) out = d[s];
      /* автоматичний переклад (сервер): рядка ще немає → англійською, а не українською */
      else if (pk && pk.code && ZG.I18N.en && typeof ZG.I18N.en[s] === "string" && ZG.I18N.en[s]) out = ZG.I18N.en[s];
    }
    for (let i = 1; i < arguments.length; i++) out = out.split("{" + (i - 1) + "}").join(String(arguments[i]));
    return out;
  };
  /* ---------- озвучення тексту (для дошкільнят, які ще не читають) ----------
     ZG.speak(text, {lang}) — синтез мовлення браузера. Мова: кирилиця → uk-UA, інакше за країною гри, інакше en-US. */
  ZG.ttsLang = (text, cc) => {
    if (/[ґєіїҐЄІЇ]/.test(text)) return "uk-UA";
    if (/[ыэъёЫЭЪЁ]/.test(text)) return "ru-RU";
    if (/[А-Яа-я]/.test(text)) return "uk-UA";
    return { NL: "nl-NL", DE: "de-DE", PL: "pl-PL", CZ: "cs-CZ", CA: "en-CA" }[cc] || "en-US";
  };
  ZG.canSpeak = () => !!(window.speechSynthesis && window.SpeechSynthesisUtterance);
  /* Якісний голос: сервер Зграї озвучує фразу голосом Google Cloud Chirp 3 HD і кешує її (одна фраза — один раз для всіх).
     Голос залежить від скіна (стилю гри); для малечі 4–6 — лише теплі голоси, ніколи Kore (рішення власника 05.12).
     Немає сервера/ключа/інтернету → голос браузера, як раніше. Таблицю й причини див. у claude/voices-by-skin.md. */
  /* 05.12 21:37: власник поміняв місцями основний і запасний голос у candy, arena, pixel, anime, cyber, field */
  ZG.VOICES = {
    kids: ["Sulafat", "Vindemiatrix"],      /* Яскрава: теплий / лагідний жіночий */
    forest: ["Vindemiatrix", "Sulafat"],    /* Казковий ліс: лагідна казкарка */
    ocean: ["Achernar", "Aoede"],           /* Підводний світ: м'який, спокійний */
    dino: ["Achird", "Sadachbia"],          /* Динозаври: дружній чоловічий */
    candy: ["Leda", "Laomedeia"],           /* Цукерковий світ: бадьорий, молодий жіночий */
    arena: ["Puck", "Zephyr"],              /* Неон-арена (за замовч. 12+): яскравий */
    blocks: ["Achird", "Callirrhoe"],       /* Кубічний світ: дружній, невимушений */
    royale: ["Alnilam", "Orus"],            /* Королівська битва: твердий, впевнений */
    brawl: ["Sadachbia", "Laomedeia"],      /* Мультяшний бій: жвавий */
    racing: ["Puck", "Fenrir"],             /* Гонки: бадьорий, драйвовий */
    pixel: ["Umbriel", "Zubenelgenubi"],    /* Ретро-аркада: невимушений, «свійський» */
    fantasy: ["Gacrux", "Schedar"],         /* Фентезі-RPG: зрілий оповідач */
    anime: ["Autonoe", "Leda"],             /* Аніме: молодий, яскравий */
    cyber: ["Erinome", "Iapetus"],          /* Кіберпанк: чіткий, «системний» */
    field: ["Puck", "Fenrir"],              /* Стадіон: емоційний коментатор */
    dos: ["Iapetus", "Charon"],             /* Термінал (DOS): чіткий, «системний» */
    space: ["Charon", "Erinome"],           /* Космос: спокійний, інформативний */
  };
  ZG.KID_VOICE = ["Sulafat", "Achernar"];   /* малеча 4–6 у «дорослому» скіні: теплий / м'який */
  ZG.KID_SKINS = ["kids", "forest", "ocean", "dino", "candy"];
  ZG.voiceAge = "";                          /* вік поточної гри (student.js ставить G.ag) */
  /** [основний, запасний] голос для поточного скіна й віку. Kore не повертається ніколи. */
  ZG.voiceFor = (theme, age) => {
    const th = theme || (document.body && document.body.dataset.theme) || "";
    const ag = age == null ? ZG.voiceAge : age;
    let v = ag === "k" ? (ZG.KID_SKINS.indexOf(th) >= 0 ? ZG.VOICES[th] : ZG.KID_VOICE) : ZG.VOICES[th] || ZG.KID_VOICE;
    if (!v || v[0] === "Kore") v = ZG.KID_VOICE;
    return v;
  };
  const ttsMem = new Map(), TTS_KEEP = 40; /* готові фрази в пам'яті; найдавніші звільняємо */
  /* один програвач на всі фрази: iPhone дозволяє звук без дотику лише тому елементу, який уже грав після дотику */
  let ttsAudio = null, ttsSeq = 0;
  const ttsStop = () => { if (ttsAudio) { try { ttsAudio.onended = null; ttsAudio.pause(); } catch (e) {} } };
  /* 25.12 (рішення власника): паузи в озвучці коротші. Голос сервера віддає запис із тишею 0,3–0,8 с на початку
     й до 1,1 с між реченнями — обрізаємо краї, а паузи всередині скорочуємо до 0,3 с (на тире пауза лишається чутною). */
  const PAUSE = { max: 0.3, after: 0.18, lead: 0.04, tail: 0.08 };
  /** Семпли голосу → ті самі семпли без зайвої тиші (null — немає що різати). */
  ZG.ttsTighten = (x, rate) => {
    const F = Math.max(1, Math.round(rate * 0.01)), n = Math.ceil(x.length / F), lv = new Float32Array(n);
    let top = 0;
    for (let i = 0; i < n; i++) { let m = 0; for (let j = i * F, e = Math.min(x.length, j + F); j < e; j++) { const a = Math.abs(x[j]); if (a > m) m = a; } lv[i] = m; if (m > top) top = m; }
    if (top < 0.01) return null;
    const thr = Math.max(0.005, top * 0.02), fr = (s) => Math.round(s * 100), keep = [];
    let first = 0, last = n - 1;
    while (lv[first] < thr) first++;
    while (lv[last] < thr) last--;
    let from = Math.max(0, first - fr(PAUSE.lead)), quiet = 0;
    const end = Math.min(n, last + 1 + fr(PAUSE.tail));
    for (let i = first; i <= last; i++) {
      if (lv[i] < thr) { quiet++; continue; }
      if (quiet > fr(PAUSE.max)) { keep.push([from, i - quiet + fr(PAUSE.after)]); from = i - fr(PAUSE.max - PAUSE.after); }
      quiet = 0;
    }
    keep.push([from, end]);
    const len = keep.reduce((a, k) => a + Math.min(x.length, k[1] * F) - k[0] * F, 0), out = new Float32Array(len);
    let at = 0;
    keep.forEach((k) => { const part = x.subarray(k[0] * F, Math.min(x.length, k[1] * F)); out.set(part, at); at += part.length; });
    return out;
  };
  const wavBlob = (x, rate) => {
    const v = new DataView(new ArrayBuffer(44 + x.length * 2)), str = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
    str(0, "RIFF"); v.setUint32(4, 36 + x.length * 2, true); str(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, x.length * 2, true);
    for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true);
    return new Blob([v.buffer], { type: "audio/wav" });
  };
  /* не вдалося розібрати запис (старий браузер) — граємо його як є */
  const ttsTrim = (blob) => {
    const C = window.OfflineAudioContext;
    if (!C || !blob.arrayBuffer) return Promise.resolve(blob);
    const work = blob.arrayBuffer().then((ab) => new C(1, 1, 24000).decodeAudioData(ab)).then((buf) => {
      const y = ZG.ttsTighten(buf.getChannelData(0), buf.sampleRate);
      return y ? wavBlob(y, buf.sampleRate) : blob;
    }).catch(() => blob);
    return Promise.race([work, new Promise((r) => setTimeout(() => r(blob), 1500))]);
  };
  ZG.ttsServer = true;
  /* &ph=1 — наголоси (U+0301) сервер передає голосу через фонетичний запис (перевірено власником на слух 06.12) */
  const ttsUrl = (lang, clean, voice) => ZG.API + "/api/tts?l=" + encodeURIComponent(lang) + "&v=" + encodeURIComponent(voice) + (/\u0301/.test(clean) ? "&ph=1" : "") + "&t=" + encodeURIComponent(clean);
  /* голос із кешу пам'яті (ключ — URL, тож голос у ньому); основний голос не вдався → запасний */
  const ttsGet = (lang, clean) => {
    const [v1, v2] = ZG.voiceFor();
    const one = (voice) => {
      const url = ttsUrl(lang, clean, voice);
      const ac = typeof AbortController === "function" ? new AbortController() : null, tm = ac ? setTimeout(() => ac.abort(), 5000) : 0; /* голос не відповів 5 с — не висимо, лишається браузерний */
      if (ttsMem.has(url)) { clearTimeout(tm); const p = ttsMem.get(url); ttsMem.delete(url); ttsMem.set(url, p); return p; }
      ttsMem.set(url, fetch(url, ac ? { signal: ac.signal } : undefined).then((r) => {
        clearTimeout(tm);
        if (r.status === 503 || r.status === 404) ZG.ttsServer = false; /* сервер без голосу — більше не питаємо в цій сесії */
        if (!r.ok) throw new Error("tts " + r.status);
        return r.blob();
      }).then(ttsTrim).then((b) => URL.createObjectURL(b)).catch((e) => { clearTimeout(tm); ttsMem.delete(url); throw e; }));
      if (ttsMem.size > TTS_KEEP) { const old = ttsMem.keys().next().value, p = ttsMem.get(old); ttsMem.delete(old); p.then((u) => URL.revokeObjectURL(u), () => {}); }
      return ttsMem.get(url);
    };
    return one(v1).catch((e) => (v2 && v2 !== v1 && ZG.ttsServer ? one(v2) : Promise.reject(e)));
  };
  const browserSpeak = (clean, o) => {
    try {
      if (!ZG.canSpeak()) { if (o.onend) o.onend(); return; }
      clean = clean.replace(/\u0301/g, ""); /* наголоси — лише для голосу сервера */
      const u = new SpeechSynthesisUtterance(clean), lang = o.lang || ZG.ttsLang(clean, o.cc);
      u.lang = lang; u.rate = o.rate || 0.9; u.pitch = 1.05;
      const v = speechSynthesis.getVoices().find((x) => x.lang && x.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
      if (v) u.voice = v;
      if (o.onend) u.onend = u.onerror = () => o.onend();
      if (!o.queue) speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch (e) {}
  };
  /** Зупинити будь-яку озвучку: голос сервера, браузера і двомовний ланцюжок (перехід на іншу картку чи екран). */
  ZG.hush = () => {
    ZG._seqTok = null; ttsSeq++;
    ttsStop();
    try { if (ZG.canSpeak()) speechSynthesis.cancel(); } catch (e) {}
  };
  const sayClean = (text) => ZG.plain(text || "").replace(/\p{Extended_Pictographic}/gu, "").replace(/[\u200d\ufe0f]/g, "").replace(/\s+/g, " ").trim();
  ZG.speak = (text, opts) => {
    try {
      if (!text) return;
      const o = opts || {};
      if (!o._seq) ZG._seqTok = null; /* інший голос перебиває двомовний ланцюжок */
      let clean = sayClean(text);
      if (!clean) return;
      const lang = o.lang || ZG.ttsLang(clean, o.cc), my = ++ttsSeq;
      if (ZG.sayNorm) clean = ZG.sayNorm(clean, lang, o); /* як читати вголос: формули, дроби, одиниці (js/saynorm.js) */
      ttsStop();
      try { if (ZG.canSpeak()) speechSynthesis.cancel(); } catch (e) {}
      if (!ZG.API || !ZG.ttsServer || clean.length > 240 || !navigator.onLine) return browserSpeak(clean, o);
      ttsGet(lang, clean).then((src) => {
        if (my !== ttsSeq) return;
        const a = ttsAudio || (ttsAudio = new Audio());
        a.src = src;
        a.onended = o.onend ? () => { if (my === ttsSeq) o.onend(); } : null;
        a.play().catch(() => { if (my === ttsSeq) browserSpeak(clean, o); });
      }).catch(() => { if (my === ttsSeq) browserSpeak(clean, o); });
    } catch (e) {}
  };
  /** Підготувати озвучку заздалегідь (щоб наступне питання звучало без затримки). */
  ZG.speakPrefetch = (text, cc, opts) => {
    try {
      if (!ZG.API || !ZG.ttsServer || !navigator.onLine) return;
      let clean = sayClean(text);
      if (!clean) return;
      const lang = (opts && opts.lang) || ZG.ttsLang(clean, cc);
      if (ZG.sayNorm) clean = ZG.sayNorm(clean, lang, opts || {});
      if (!clean || clean.length > 240) return;
      ttsGet(lang, clean).catch(() => {});
    } catch (e) {}
  };
  /* ---------- звертання (гендер) ----------
     Профіль: gender "m" | "f" | "" (не обрано → чоловіча форма, «він»; дівчина → жіноча, «вона»).
     ZG.gt("Ти крутий!", "Ти крута!", "Ти профі!", ...args) — літерали (чол., жін., [нейтр. — більше не використовується]), далі плейсхолдери як у ZG.t.
     Рішення власника 08.12: не обрано → «він». */
  ZG._gOverride = null;  /* стать з картки, коли сторінку відкрили батьки на своєму пристрої */
  ZG.gender = () => { if (ZG._gOverride !== null) return ZG._gOverride; try { const g = JSON.parse(localStorage.getItem("zg2:profile") || "{}").gender; return g === "m" || g === "f" ? g : ""; } catch (e) { return ""; } };
  ZG.gt = function (m, f, n) {
    const g = ZG.gender(), pick = g === "f" ? f : m;
    return ZG.t.apply(null, [pick].concat(Array.prototype.slice.call(arguments, 3)));
  };
  ZG.setLang = (l) => { if (!ZG.LANGS[l]) return; ZG.lang = l; try { const p = JSON.parse(localStorage.getItem("zg2:profile") || "{}"); p.lang = l; localStorage.setItem("zg2:profile", JSON.stringify(p)); } catch (e) {} document.documentElement.lang = l === "custom" ? ZG.customPack().code || "" : l; const mb = document.getElementById("zg-menubtn"); if (mb && mb.lastChild) { mb.lastChild.textContent = ZG.t("Меню"); mb.setAttribute("aria-label", ZG.t("Відкрити меню розділів")); } if (ZG.applyBrand) ZG.applyBrand(); };

  /* ---------- кодування в посилання ---------- */
  ZG.enc = (obj) => LZString.compressToEncodedURIComponent(JSON.stringify(obj));
  ZG.dec = (s) => { try { return s ? JSON.parse(LZString.decompressFromEncodedURIComponent(s)) : null; } catch (e) { return null; } };
  /* 30.12.2026: сервер сайту не приймає адресу, довшу за ~8 000 символів (помилка 414), тож велика гра (курс, 60+ карток) не відкривалась там,
     де немає service worker: перший візит, браузер усередині Telegram чи Instagram, приватне вікно. Перехід робимо за ?lg=<id гри з «Моїх ігор»>,
     а повну адресу повертаємо вже на сторінці. */
  const LONG_URL = 7000;
  (() => {
    const q = new URLSearchParams(location.search), id = q.get("lg"); if (!id) return;
    let x = null; try { x = JSON.parse(localStorage.getItem("zg2:lib") || "[]").find((y) => y && y.id === id); } catch (e) {}
    if (!x) return;
    q.delete("lg"); const rest = q.toString();
    try { history.replaceState(history.state, "", location.pathname + "?g=" + (x.pg || x.raw) + (rest ? "&" + rest : "") + location.hash); } catch (e) {}
  })();
  /** Адреса для переходу на цьому ж пристрої: довгу замінює короткою, якщо гра є в «Моїх іграх». Ділитися нею не можна — лише ZG.link / ZG.short. */
  ZG.localUrl = (url) => {
    if (String(url).length <= LONG_URL) return url;
    try {
      const u = new URL(url, location.href), g = String(u.searchParams.get("g") || "").replace(/ /g, "+");
      const x = g && u.origin === location.origin && ZG.library.list().find((y) => y.raw === g || y.pg === g);
      if (!x) return url;
      u.searchParams.delete("g"); u.searchParams.set("lg", x.id); return u.href;
    } catch (e) { return url; }
  };
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const a = e.target && e.target.closest && e.target.closest("a[href]"); if (!a || a.target || a.href.length <= LONG_URL) return;
    const to = ZG.localUrl(a.href); if (to !== a.href) { e.preventDefault(); location.href = to; }
  });
  ZG.params = new URLSearchParams(location.search);
  ZG.base = location.origin + location.pathname;
  ZG.link = (params) => ZG.base + "?" + Object.entries(params).filter(([, v]) => v != null && v !== "").map(([k, v]) => k + "=" + String(v).replace(/[^\w+\-$%.~!*(),:;\/@=]/g, encodeURIComponent)).join("&");
  /* ---------- сервер (статистика й короткі посилання) ----------
     ZG.API — адреса сервера (Cloudflare Worker), без «/» у кінці. Порожньо = сервер вимкнено:
     статистика не надсилається, ділимося довгими посиланнями. */
  ZG.API = "https://zgraya-api.suray2477.workers.dev";
  /* ---------- автоматичний переклад інтерфейсу (12.12.2026) ----------
     Мову обирають зі списку ZG.AUTO_LANGS → сервер (GET /api/i18n/<код>?v=…) віддає словник, перекладений один раз для всіх
     (DeepL, запасний — Gemini) і збережений у його базі. Словник лягає в той самий zg2:langpack, що й «Інша мова»:
     {name, code, v, dict}. Нова версія рядків (v) → пристрій тихо дозавантажує словник; сервер перекладає лише нові рядки.
     Список рядків для сервера — i18n/strings.json (tools/i18n-strings.mjs); v = ZG.i18nHash(ZG.i18nStrings()). */
  /* 12.12.2026, рішення власника: перші мови — нідерландська, іспанська, португальська, німецька, французька (англійська вбудована).
     Нову мову додавати і тут, і в I18N_ALLOW сервера. */
  ZG.AUTO_LANGS = { nl: "Nederlands", es: "Español", pt: "Português", de: "Deutsch", fr: "Français" };
  ZG.autoLangByName = (n) => Object.keys(ZG.AUTO_LANGS).find((c) => ZG.AUTO_LANGS[c] === n) || "";
  ZG.i18nHash = (list) => {
    let h = 0x811c9dc5;
    const s = list.join("\n");
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, "0") + "-" + list.length;
  };
  ZG.i18nStrings = () => {
    const set = new Set();
    (Array.isArray(window.ZG_STRINGS) ? window.ZG_STRINGS : []).forEach((k) => typeof k === "string" && k && set.add(k));
    Object.keys((ZG.I18N && ZG.I18N.en) || {}).forEach((k) => k && set.add(k));
    return Array.from(set).sort();
  };
  /** Завантажує словник мови з сервера. Поки сервер ще перекладає (complete:false) — до 4 повторів. → Promise<pack> */
  ZG.i18nFetch = async (code, tries) => {
    if (!ZG.API || !ZG.AUTO_LANGS[code]) throw new Error("lang");
    const v = ZG.i18nHash(ZG.i18nStrings());
    let d = null;
    for (let i = 0; i < (tries || 5); i++) {
      if (i) await new Promise((r) => setTimeout(r, 2500));
      const r = await fetch(ZG.API + "/api/i18n/" + code + "?v=" + encodeURIComponent(v));
      if (!r.ok) throw new Error("http " + r.status);
      d = await r.json();
      if (d.complete || d.error) break;
    }
    if (!d || !d.dict || !Object.keys(d.dict).length) throw new Error((d && d.error) || "empty");
    const dict = {};
    Object.keys(d.dict).forEach((k) => { if (typeof d.dict[k] === "string" && d.dict[k]) dict[k] = d.dict[k].replace(/[<>]/g, ""); });
    const pack = { name: ZG.AUTO_LANGS[code], code, v: d.complete ? v : "", dict };
    ZG.store.set("zg2:langpack", pack);
    return pack;
  };
  /* Сервер перекладу недоступний → мову все одно вмикаємо: поки англійською, словник підтягнеться пізніше (12.12.2026). */
  ZG.i18nFallback = (code) => {
    const old = ZG.customPack();
    if (old && old.code === code && old.dict) return old;
    const pack = { name: ZG.AUTO_LANGS[code] || code, code, v: "", dict: {} };
    ZG.store.set("zg2:langpack", pack);
    return pack;
  };
  /* Тиха перевірка оновлень словника: раз на запуск, коли змінилася версія рядків. */
  setTimeout(() => {
    try {
      const pk = ZG.lang === "custom" ? ZG.customPack() : null;
      if (pk && pk.code && navigator.onLine !== false && pk.v !== ZG.i18nHash(ZG.i18nStrings())) {
        const was = Object.keys(pk.dict || {}).length;
        ZG.i18nFetch(pk.code, 2).then((n) => { if (!was && Object.keys(n.dict).length && ZG.lang === "custom") location.reload(); }).catch(() => {});
      }
    } catch (e) {}
  }, 4000);
  /* ---------- короткі посилання (?s=ID) ----------
     Довге посилання гри/картки зберігається на сервері, а в месенджер іде коротке. Якщо сервер недоступний — ділимося довгим. */
  const shortCache = {}, shortPending = {};
  ZG.shortMap = {}; // коротке → довге (для статистики)
  ZG.shortable = (url) => typeof url === "string" && url.indexOf(ZG.base + "?") === 0 && url.length > 160 && /[?&](g|card|rep|ack)=/.test(url) && !/[?&](s|teacher|pro)=/.test(url);
  /** Promise<string>: коротке посилання або те саме довге, якщо скоротити не вдалося. */
  ZG.short = (url) => {
    if (!ZG.API || !ZG.shortable(url)) return Promise.resolve(url);
    if (shortCache[url]) return Promise.resolve(shortCache[url]);
    if (shortPending[url]) return shortPending[url];
    const q = url.slice(ZG.base.length + 1);
    const ctl = typeof AbortController === "function" ? new AbortController() : null;
    const to = setTimeout(() => ctl && ctl.abort(), 6000);
    const p = fetch(ZG.API + "/api/s", { method: "POST", body: JSON.stringify({ q }), headers: { "content-type": "application/json" }, signal: ctl ? ctl.signal : undefined })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d && d.id) { const s = ZG.base + "?s=" + d.id; shortCache[url] = s; ZG.shortMap[s] = url; return s; } return url; })
      .catch(() => url)
      .finally(() => { clearTimeout(to); shortPending[url] = null; });
    shortPending[url] = p;
    return p;
  };
  /** Синхронно: коротке, якщо вже готове, інакше довге (для кнопок, де не можна чекати мережу). */
  ZG.shortNow = (url) => shortCache[url] || url;
  /** Розгортає ?s=ID у звичайні параметри. Promise: true — вдалося, false — такого посилання немає, "net" — сервер не відповів за 8 с (26.12). */
  ZG.expandShort = () => {
    const id = ZG.params.get("s");
    if (!id) return Promise.resolve(true);
    if (!ZG.API) return Promise.resolve(false);
    const ac = window.AbortController ? new AbortController() : null, to = setTimeout(() => { if (ac) ac.abort(); }, 8000);
    return fetch(ZG.API + "/api/s/" + encodeURIComponent(id), ac ? { signal: ac.signal } : undefined).then((r) => (r.ok ? r.json() : r.status === 404 || r.status === 400 ? null : "net")).then((d) => {
      if (d === "net") return d;
      if (!d || typeof d.q !== "string") return false;
      const extra = new URLSearchParams(location.search); extra.delete("s");
      const rest = extra.toString(), q = d.q + (rest ? "&" + rest : "");
      try { history.replaceState(null, "", ZG.base + "?" + q + location.hash); } catch (e) {}
      ZG.params = new URLSearchParams(q);
      ZG.shortMap[ZG.base + "?s=" + id] = ZG.base + "?" + d.q;
      return true;
    }).catch(() => "net").finally(() => clearTimeout(to));
  };


  /* ---------- країни, вік, оцінки ---------- */
  ZG.COUNTRIES = {
    UA: { name: "Україна", lang: "uk", scale: "1–12", exams: ["Самостійна", "Контрольна", "Тематична", "ДПА", "НМТ"] },
    NL: { name: "Нідерланди", lang: "nl", scale: "1–10", exams: ["SO", "PW / Toets", "SE", "Eindexamen"] },
    DE: { name: "Німеччина", lang: "de", scale: "1–6 (1 найкраща)", exams: ["Test", "Klassenarbeit", "Klausur", "Abitur"] },
    PL: { name: "Польща", lang: "pl", scale: "1–6", exams: ["Kartkówka", "Sprawdzian", "Egzamin ósmoklasisty", "Matura"] },
    CZ: { name: "Чехія", lang: "cs", scale: "1–5 (1 найкраща)", exams: ["Test", "Písemka", "Přijímačky", "Maturita"] },
    /* 14.12.2026: Канада — освіта провінційна (Онтаріо — англійською, Квебек — французькою); оцінки у відсотках, рівні 1–4 */
    CA: { name: "Канада", lang: "en", scale: "0–100%", exams: ["Quiz", "Test", "Unit test / Examen", "Final exam / Épreuve ministérielle", "EQAO"] },
    XX: { name: "Інша / відсотки", lang: "", scale: "0–100%", exams: ["Тест", "Контрольна", "Іспит"] },
  };
  /** Типові шкали «відсоток → оцінка» (орієнтир; у школах пороги можуть відрізнятися).
      UA, NL — лінійно (NL: 55% = 5,5 — звичайна межа заліку). PL, CZ, DE — шкільні пороги у відсотках. */
  ZG.GRADE_BANDS = {
    PL: [[0.995, 6], [0.9, 5], [0.71, 4], [0.51, 3], [0.31, 2], [0, 1]],
    CZ: [[0.9, 1], [0.75, 2], [0.5, 3], [0.3, 4], [0, 5]],
    DE: [[0.92, 1], [0.81, 2], [0.67, 3], [0.5, 4], [0.3, 5], [0, 6]],
  };
  /** Частка правильних (0..1) → оцінка в шкалі країни. Це прогноз, не офіційна норма. */
  ZG.pctToGrade = (pct, cc) => {
    pct = Math.max(0, Math.min(1, pct));
    const B = ZG.GRADE_BANDS[cc];
    if (B) { for (const [min, g] of B) if (pct >= min - 1e-9) return g; return B[B.length - 1][1]; }
    switch (cc) {
      case "UA": return pct >= 0.96 - 1e-9 ? 12 : Math.max(1, Math.min(11, Math.round(1 + 11 * pct)));
      /* NL: лінійна шкала зі зламом (cesuur 55% = 5,5), як у CvTE/Cito */
      case "NL": { const c = 0.55, g = pct < c ? 1 + (4.5 * pct) / c : 5.5 + (4.5 * (pct - c)) / (1 - c); return Math.round(g * 10) / 10; }
      default: return Math.round(pct * 100);
    }
  };
  /** Оцінка країни → частка 0..1 (для порівняння з прогнозом; для порогових шкал — середина діапазону). */
  ZG.gradeToPct = (g, cc) => {
    g = parseFloat(String(g).replace(",", "."));
    if (isNaN(g)) return null;
    const c = (x) => Math.max(0, Math.min(1, x));
    const B = ZG.GRADE_BANDS[cc];
    if (B) {
      const i = B.findIndex((b) => b[1] === Math.round(g));
      if (i < 0) return c(cc === "PL" ? (g - 1) / 5 : cc === "CZ" ? (5 - g) / 4 : (6 - g) / 5);
      const lo = B[i][0], hi = i ? B[i - 1][0] : 1;
      return c(i ? (lo + hi) / 2 : lo === 1 ? 1 : (lo + 1) / 2);
    }
    switch (cc) {
      case "UA": return c((g - 1) / 11);
      case "NL": return c(g < 5.5 ? ((g - 1) / 4.5) * 0.55 : 0.55 + ((g - 5.5) / 4.5) * 0.45);
      default: return c(g / 100);
    }
  };
  /** Чи може така оцінка існувати у шкалі країни: «99» за шкалою 1–12 — ні (26.12). */
  ZG.gradeOk = (raw, cc) => {
    const s = String(raw == null ? "" : raw).trim().replace(",", ".");
    if (!/^\d+(\.\d+)?\s*[%+\-]?$/.test(s)) return false;
    const v = parseFloat(s), R = { UA: [1, 12], NL: [1, 10], DE: [1, 6], PL: [1, 6], CZ: [1, 5] }[cc] || [0, 100];
    return v >= R[0] && v <= R[1];
  };
  ZG.gradeLabel = (g, cc) => (cc === "XX" || cc === "CA" || !ZG.COUNTRIES[cc] ? g + "%" : String(g).replace(".", ","));
  /** Мінімальна оцінка «зараховано» в шкалі країни (орієнтир, не офіційна норма). */
  /* CA: 50% — межа заліку в Онтаріо (у Квебеку 60%) */
  ZG.PASS_GRADE = { UA: 4, NL: 5.5, DE: 4, PL: 2, CZ: 4, CA: 50, XX: 50 };
  const better = (a, b, cc) => (cc === "DE" || cc === "CZ" ? a < b : a > b);
  /** Рівень результату за ОЦІНКОЮ країни (не за відсотком): zero | low (UA 1–3, «початковий рівень», не провал) |
      fail (офіційно незадовільна: NL <5,5, DE 5–6, PL 1, CZ 5, XX <50%) | pass | good | great | perfect (100%). */
  const TIER_OF = {
    UA: (g) => (g <= 3 ? "low" : g <= 6 ? "pass" : g <= 9 ? "good" : "great"),
    NL: (g) => (g < 5.5 ? "fail" : g < 7 ? "pass" : g < 8 ? "good" : "great"),
    DE: (g) => (g >= 5 ? "fail" : g === 4 ? "pass" : g >= 2 ? "good" : "great"),
    PL: (g) => (g <= 1 ? "fail" : g <= 3 ? "pass" : g === 4 ? "good" : "great"),
    CZ: (g) => (g >= 5 ? "fail" : g >= 3 ? "pass" : g === 2 ? "good" : "great"),
    /* CA (Онтаріо): рівень 3 (70–79%) — провінційний стандарт, рівень 4 — 80%+ */
    CA: (g) => (g < 50 ? "fail" : g < 70 ? "pass" : g < 80 ? "good" : "great"),
    XX: (g) => (g < 50 ? "fail" : g < 75 ? "pass" : g < 90 ? "good" : "great"),
  };
  const TIER_RANK = { zero: 0, low: 1, fail: 1, pass: 2, good: 3, great: 4, perfect: 5 };
  /** Вердикт симулятора контрольної (спец. 28.11, агент «норми оцінювання»).
      «Не пройдено» — лише коли жодної правильної (вимога власника). Інакше — чесний рівень і завжди наступний крок.
      Вік: k — лише зірки; p — зірки, шкільна оцінка дрібно лише для CZ/DE/PL і не нижче заліку; m/t/a — число.
      Мало питань: n<5 — без оцінки; 5–9 — діапазон; 10–14 — число «±1»; r=n — завжди найвища оцінка. */
  ZG.simVerdict = (right, total, cc, ag) => {
    cc = ZG.COUNTRIES[cc] ? cc : "XX";
    const pct = total ? right / total : 0, grade = ZG.pctToGrade(pct, cc);
    const tierOf = (r) => (!r ? "zero" : r >= total ? "perfect" : TIER_OF[cc](ZG.pctToGrade(r / total, cc)));
    const tier = tierOf(right);
    const okT = (t) => TIER_RANK[t] >= TIER_RANK.pass;
    let next = null;
    for (let r = right + 1; r <= total; r++) { const g = ZG.pctToGrade(r / total, cc); if (better(g, grade, cc)) { next = { more: r - right, grade: g }; break; } }
    let passMore = 0;
    if (!okT(tier)) { passMore = total - right; for (let r = right + 1; r <= total; r++) if (okT(tierOf(r))) { passMore = r - right; break; } }
    const kid = ag === "k" || ag === "p";
    const stars = { zero: 0, low: 0, fail: 0, pass: 1, good: 2, great: 3, perfect: 3 }[tier];
    /* як показувати оцінку */
    let show = "grade", range = null;
    if (total < 5) show = "none";
    else if (right && right < total && total < 10) {
      const lo = ZG.pctToGrade(Math.max(1, right - 1) / total, cc), hi = ZG.pctToGrade(Math.min(total, right + 1) / total, cc);
      if (lo !== hi) { show = "range"; range = better(lo, hi, cc) ? [hi, lo] : [lo, hi]; }
    } else if (right && right < total && total < 15) show = "pm";
    if (!right) show = "none";
    const schoolHint = ag === "p" && okT(tier) && show !== "none" && ["CZ", "DE", "PL"].includes(cc);
    /* діапазон перетинає поріг заліку — чесно кажемо «на межі», а не «пройдено» / «нижче заліку» */
    const passes = (g) => !better(ZG.PASS_GRADE[cc], g, cc);
    const edge = show === "range" && cc !== "XX" && passes(range[0]) !== passes(range[1]);
    return { pct, grade, tier, pass: okT(tier), kid, stars, next, passMore, few: total < 10, tooFew: total < 5, show, range, schoolHint, edge };
  };
  /** Вікові групи: k 4–6 (дошкільнята, ще не читають), p 7–11, m 12–14, t 15–17, a дорослі. «12+» = m,t,a */
  ZG.AGES = { k: "4–6 років", p: "7–11 років", m: "12–14 років", t: "15–17 років", a: "Дорослі" };
  ZG.isTeen = (ag) => ag === "m" || ag === "t" || ag === "a";

  /* ---------- матеріал: розбір рядків ---------- */
  ZG.atoms = (f) => {
    const o = {};
    const add = (s, m) => { for (const [, e, n] of s.matchAll(/([A-Z][a-z]?)(\d*)/g)) o[e] = (o[e] || 0) + (+n || 1) * m; };
    const rest = String(f).replace(/\(([^)]+)\)(\d*)/g, (x, inner, n) => { add(inner, +n || 1); return ""; });
    add(rest, 1);
    return o;
  };
  /** Найменші цілі коефіцієнти; null якщо не знайдено (до 6 речовин). */
  ZG.solveEq = (L, R) => {
    const sp = L.concat(R), n = sp.length;
    if (!n || n > 6) return null;
    const A = sp.map(ZG.atoms), els = [...new Set(A.flatMap((a) => Object.keys(a)))];
    const c = new Array(n).fill(1), max = n > 4 ? 10 : 14;
    const ok = () => els.every((e) => { let s = 0; for (let i = 0; i < n; i++) s += (i < L.length ? 1 : -1) * (A[i][e] || 0) * c[i]; return s === 0; });
    const rec = (i) => { if (i === n) return ok(); for (let v = 1; v <= max; v++) { c[i] = v; if (rec(i + 1)) return true; } return false; };
    return rec(0) ? c.slice() : null;
  };
  /** Текст → {pairs:[[q,a,hint]], eqs:[[L[],R[]]], bad:[номери рядків]}.
      Формати рядка: «питання ; відповідь ; пояснення», табуляція (з Excel), «питання — відповідь».
      Рівняння: «H2 + O2 -> H2O» (також →, =>). Рядки з # ігноруються. Кілька правильних відповідей: «a / b». */
  /** AI інколи склеює всі картки в один рядок (без Enter). Розкладаємо назад:
      «q;a;пояснення q2;a2;пояснення q3;a3;…» — межа між поясненням і наступним питанням = останнє закінчення речення. */
  ZG.explodeLine = (line) => {
    if (/\t/.test(line) || (/->|→|=>/.test(line) && !/;/.test(line))) return [line];
    const t = line.split(";").map((x) => x.trim());
    /* 13.12: одна зайва «;» у поясненні («Розв'язання: 8000 / 10 = 800; 12 + 800 = 812») — це одна картка, а не дві */
    if (t.length === 5 && /\|/.test(t[4]) && !/\|/.test(t[2]) && !/\|/.test(t[3])) return [[t[0], t[1], t[2] + ", " + t[3], t[4]].join(" ; ")];
    if (t.length >= 5 && t.length % 2 === 1) {
      const cards = [], cut = (x) => { const m = x.match(/^(.*[.!…])\s+(\S.*)$/s); return m ? [m[1], m[2]] : null; };
      let q = t[0], a = t[1], ok = true;
      for (let i = 2; i < t.length - 1 && ok; i += 2) {
        const c = cut(t[i]);
        if (!c) { ok = false; break; }
        cards.push([q, a, c[0]]); q = c[1]; a = t[i + 1];
      }
      if (ok) { cards.push([q, a, t[t.length - 1]]); return cards.map((c) => c.join(" ; ")); }
    }
    if (t.length >= 6 && t.length % 3 === 0) {
      const out = []; for (let i = 0; i < t.length; i += 3) out.push(t.slice(i, i + 3).join(" ; ")); return out;
    }
    return [line];
  };
  /** Текст, де кожна картка — окремий рядок (для поля вводу). */
  ZG.normalizeMaterial = (text) => String(text || "").split(/\r?\n/).flatMap((l) => (l.trim() && !l.trim().startsWith("#") ? ZG.explodeLine(l.trim()) : [l])).join("\n");
  /* 13.12 (рішення власника): для точних наук правильність — за числовим значенням.
     «450» = «450 м», «1» = «на 1 мм рт. ст.», «2.5» = «2,5 кг». Одиниці й слова навколо не обов'язкові, але й не можуть суперечити:
     «450 км» ≠ «450 м» (короткі позначення — лише точний збіг). Працює, лише коли і у відповіді, і у введенні рівно одне число. */
  const NUM_RE = /[-−–]?\d+(?:[.,]\d+)?/g;
  const numPrep = (s) => String(s == null ? "" : s)
    .replace(/(\d)[ \u00a0\u202f](?=\d{3}(?!\d))/g, "$1")
    .replace(/(?:мінус|минус|minus)\s*(?=\d)/gi, "-").replace(/(^|\s)[-−–]\s+(?=\d)/g, "$1-").replace(/[−–](?=\d)/g, "-")
    .replace(/(^|[^\d])[.,](\d)/g, "$10.$2")
    .replace(/^\s*[a-zA-Zа-яА-ЯіїєґІЇЄҐ]\s*=\s*/, "") /* «h = 450 м», «x=3» */
    .replace(/°\s*[CС]\b/g, "°").replace(/°/g, " градус ").replace(/%/g, " відсот ");
  const numOf = (s) => { const m = numPrep(s).match(NUM_RE); return m && m.length === 1 ? Number(m[0].replace(",", ".").replace(/^[−–]/, "-")) : null; };
  const numWords = (s) => numPrep(s).replace(NUM_RE, " ").toLowerCase().replace(/ё/g, "е").split(/[^\p{L}\p{N}°%²³]+/u).filter(Boolean);
  const NUM_FILL = new Set(["на", "у", "в", "до", "приблизно", "близько", "around", "about", "approximately", "примерно", "около", "це", "is", "відповідь", "answer", "ответ"]);
  const LAT_UNIT = { m: "м", km: "км", cm: "см", mm: "мм", dm: "дм", kg: "кг", g: "г", s: "с", l: "л", ml: "мл", c: "градус" };
  const pre = (n, a, b) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i >= n; };
  /* позначення одиниці ↔ слово: «450 метрів» = «450 м», але «450 м» ≠ «450 мм» */
  const UNIT_W = { м: "метр", км: "кілометр", см: "сантиметр", мм: "міліметр", дм: "дециметр", кг: "кілограм", г: "грам", т: "тон", с: "секунд", хв: "хвилин", год: "годин", л: "літр", мл: "мілілітр",
    m: "met", km: "kilomet", cm: "centimet", mm: "millimet", kg: "kilogram", g: "gram", s: "second", min: "minut", h: "hour", l: "lit" };
  ZG.numMatch = (input, ans) => {
    const a = numOf(ans), x = numOf(input);
    if (a === null || x === null || !Number.isFinite(a) || !Number.isFinite(x)) return false;
    if (Math.abs(a - x) > Math.max(1e-9, Math.abs(a) * 1e-9)) return false;
    /* відповідь — дріб, степінь, діапазон чи вираз («3/4», «2^3», «10–12», «45 · 10») — тут числом не порівнюємо */
    if (/\d\s*[\/^:×·*x]\s*\d|\d\s*[-–—]\s*\d/.test(numPrep(ans).replace(/^[-−–]/, ""))) return false;
    const aw = numWords(ans);
    const cu = (x) => LAT_UNIT[x] || x;
    /* слова збігаються: однакові; або одне — початок іншого; або спільний початок ≥ довжина коротшого − 2 (метри/метрів), але «кілограм» ≠ «кілометр» */
    const same = (v, w) => { v = cu(v); w = cu(w);
      return v === w || v.replace(/[²³]$/, "") === w || (w.length > 3 && v.length > 3 && (v.startsWith(w) || w.startsWith(v) || pre(Math.max(4, Math.min(v.length, w.length) - 2), v, w))) || (UNIT_W[v] && w.startsWith(UNIT_W[v])) || (UNIT_W[w] && v.startsWith(UNIT_W[w])); };
    return numWords(input).every((w) => NUM_FILL.has(w) || aw.some((v) => same(v, w)));
  };
  /* ---------- число словом (рішення 27.12.2026): «6» = «шість», «двадцять п'ять» = «25», «six» = «6» ----------
     0–1000, українською, російською й англійською. Лише коли питання не про саме слово чи цифру
     («Як пишеться 6?», «шість → six») і не про мову. Порядкові («шостий»), дроби й римські числа сюди не входять. */
  const NW = {};
  const nw = (l, v, words) => words.split(" ").forEach((w) => (NW[w] = NW[w] || []).push([v, l]));
  [["uk", ["нуль", "один одна одне", "два дві двоє", "три троє", "чотири четверо", "пять пятеро", "шість шестеро", "сім семеро", "вісім восьмеро", "девять девятеро", "десять десятеро", "одинадцять", "дванадцять", "тринадцять", "чотирнадцять", "пятнадцять", "шістнадцять", "сімнадцять", "вісімнадцять", "девятнадцять"],
      ["двадцять", "тридцять", "сорок", "пятдесят", "шістдесят", "сімдесят", "вісімдесят", "девяносто"], ["сто", "двісті", "триста", "чотириста", "пятсот", "шістсот", "сімсот", "вісімсот", "девятсот"], "тисяча"],
    ["ru", ["ноль нуль", "один одна одно", "два две двое", "три трое", "четыре четверо", "пять пятеро", "шесть шестеро", "семь семеро", "восемь восьмеро", "девять девятеро", "десять десятеро", "одиннадцать", "двенадцать", "тринадцать", "четырнадцать", "пятнадцать", "шестнадцать", "семнадцать", "восемнадцать", "девятнадцать"],
      ["двадцать", "тридцать", "сорок", "пятьдесят", "шестьдесят", "семьдесят", "восемьдесят", "девяносто"], ["сто", "двести", "триста", "четыреста", "пятьсот", "шестьсот", "семьсот", "восемьсот", "девятьсот"], "тысяча"],
    ["en", ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"],
      ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"], [], "thousand"]]
    .forEach(([l, a, tens, hund, th]) => { a.forEach((w, i) => nw(l, i, w)); tens.forEach((w, i) => nw(l, 20 + i * 10, w)); hund.forEach((w, i) => nw(l, 100 + i * 100, w)); nw(l, 1000, th); });
  const NUM_PART = /^(цілих|целых|тисяч|тысяч|мільйон|миллион|мільярд|миллиард|десятк|сотн|сотен|соті|сотых|сотих|десятих|десятых|третин|трет|чверт|четверт|половин|пів$|hundred|thousand|million|billion|dozen|half|halves|third|quarter|fourth|fifth|tenth)/;
  /** Числа словами → цифрами. → {s: рядок, w: чи замінили слово, lang: мова слова, rest: слова навколо числа, part: дріб чи «тисяч» поруч} */
  const numToDigits = (str) => {
    const toks = String(str == null ? "" : str).normalize("NFC").toLowerCase().replace(/ё/g, "е").replace(/[’'ʼ`]/g, "").replace(/([a-zа-яіїєґ])-(?=[a-zа-яіїєґ])/g, "$1 ").match(/\d+(?:[.,]\d+)?|\p{L}+|[^\s\p{L}\d]+/gu) || [];
    const out = [], rest = []; let w = false, lang = "", part = false;
    for (let i = 0; i < toks.length; i++) {
      const c0 = NW[toks[i]];
      if (!c0) { out.push(toks[i]); if (/\p{L}/u.test(toks[i])) { rest.push(toks[i]); if (NUM_PART.test(toks[i])) part = true; } continue; }
      let v = 0, slot = 1e4, j = i, langs = null;
      for (; j < toks.length; j++) {
        if (j > i && toks[j] === "and" && v >= 100 && slot === 100 && NW[toks[j + 1]]) continue;
        if (toks[j] === "hundred" && j > i && v > 0 && v < 10 && slot === 1) { v *= 100; slot = 100; continue; }
        const c = NW[toks[j]]; if (!c) break;
        const x = c[0][0], ls = c.map((y) => y[1]);
        const size = x >= 1000 ? 1000 : x >= 100 ? 100 : x >= 20 ? 10 : 1; /* одиниці й «-надцять» — останні в числі */
        const teen = x >= 10 && x < 20 || x === 0;
        if (x === 1000) { if (v === 0 || v === 1) { v = 1000; slot = 0; langs = langs ? langs.filter((y) => ls.includes(y)) : ls; continue; } part = true; break; }
        if (size >= slot || (teen && slot <= 10 && j > i)) break;
        const both = langs ? langs.filter((y) => ls.includes(y)) : ls; if (!both.length) break;
        langs = both; v += x; slot = x === 0 ? 0 : size;
      }
      out.push(String(v)); w = true; lang = langs[0]; i = j - 1;
    }
    return { s: out.join(" "), w, lang, rest, part };
  };
  const HOW_MANY = /(^|[^\p{L}])(скільки|скількома|сколько|how many|how much|кількість|количество|number of)(?![\p{L}])/iu;
  const ABOUT_WORD = /словом|словами|прописом|прописью|цифр|пишеться|пишется|написат|переклад|перевод|перевед|англійськ|английск|in words|spell|translate|numeral|in digits|as a (?:word|number)/i;
  const LANG_SUBJ = ["ukrainian", "english", "foreign", "dutch", "french", "german"];
  const scriptOf = (s) => (/[а-яіїєґ]/i.test(s) ? "c" : /[a-z]/i.test(s) ? "l" : "");
  /** «6» і «шість» — одна відповідь? q — питання картки, sb — предмет гри. */
  ZG.LANG_SUBJ = LANG_SUBJ;
  ZG.numWordMatch = (input, ans, q, sb) => {
    if (LANG_SUBJ.includes(sb) || ABOUT_WORD.test(q || "")) return false;
    const a = numToDigits(ans), x = numToDigits(input), Q = numToDigits(String(q || "").replace(/\{[^}]*\}/g, " "));
    const many = HOW_MANY.test(q || "");
    if (a.part || x.part) return false;
    if (!a.w && !x.w && !many) return false;
    /* мова слова й мова питання: «Скільки ніг?» → «six» не зараховуємо */
    const sq = scriptOf(Q.rest.join(" ")), sc = (l) => (l === "en" ? "l" : "c");
    if (sq && ((a.w && sc(a.lang) !== sq) || (x.w && sc(x.lang) !== sq))) return false;
    /* число всередині назви («три мушкетери») не чіпаємо: лише сам числівник або «Скільки…» з одним словом після числа */
    const fill = (r) => r.filter((t) => !NUM_FILL.has(t));
    if (a.w && fill(a.rest).length > (many ? 1 : 0)) return false;
    const v = numOf(a.s); if (v === null || numOf(x.s) !== v) return false;
    /* питання вже містить це число: «Як буде 6 англійською?» */
    if ((numPrep(Q.s).match(NUM_RE) || []).some((n) => Number(n.replace(",", ".")) === v)) return false;
    /* «6 ніг» на «Скільки ніг у комахи?»: зайве слово є в питанні. Одиниці виміру так не прощаємо: «100 м» ≠ «100» на «Скільки см в 1 м?» */
    const unit = (t) => t.length < 3 || Object.values(UNIT_W).some((u) => t.startsWith(u)) || !!UNIT_W[t] || !!LAT_UNIT[t];
    const near3 = (t) => Q.rest.some((r) => r === t || pre(Math.max(3, Math.min(r.length, t.length) - 2), r, t));
    const extra = many ? x.rest.filter((t) => !unit(t) && near3(t)) : [];
    return ZG.numMatch(x.s, extra.length ? a.s + " " + extra.join(" ") : a.s);
  };
  /** Для варіантів вибору: чи це те саме число цифрою і словом. */
  ZG.sameNumber = (a, b) => { const x = numToDigits(a), y = numToDigits(b); return (x.w || y.w) && !x.part && !y.part && x.rest.join(" ") === y.rest.join(" ") && numOf(x.s) !== null && numOf(x.s) === numOf(y.s); };
  /** Сусідні клавіші (ЙЦУКЕН українська/російська + QWERTY) — для поблажливої перевірки описок. */
  const KB = ["йцукенгшщзхїъ", "фівапролджєэы", "ячсмитьбю", "qwertyuiop", "asdfghjkl", "zxcvbnm"];
  const near = (x, y) => {
    for (let r = 0; r < KB.length; r++) {
      const i = KB[r].indexOf(x); if (i < 0) continue;
      if (KB[r][i - 1] === y || KB[r][i + 1] === y) return true;
      const rr = r % 3, base = r - rr;
      for (const d of [-1, 1]) { const o = KB[base + rr + d]; if (o && rr + d >= 0 && rr + d <= 2 && [i - 1, i, i + 1].some((j) => o[j] === y)) return true; }
    }
    return false;
  };
  /** Описка, а не помилка: слово ≥4 літер, одна відмінність — сусідня клавіша, пропущена/зайва/подвоєна літера або дві переставлені.
      Числа, формули й короткі слова (кіт/кит) так не прощаємо. */
  ZG.isTypo = (input, ans) => {
    /* без NFD: інакше «й» стає «и», «ї» — «і», і сусідство клавіш губиться */
    const nz = (x) => String(x == null ? "" : x).normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
    const a = nz(ans), b = nz(input);
    if (a === b || a.length < 4 || /\d/.test(a) || /\d/.test(b)) return false;
    if (Math.abs(a.length - b.length) > 1) return false;
    if (a.length === b.length) {
      const diff = []; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff.push(i);
      if (diff.length === 1) return near(a[diff[0]], b[diff[0]]);
      if (diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]]) return a.length >= 5;
      return false;
    }
    const [L, S] = a.length > b.length ? [a, b] : [b, a];
    let i = 0; while (i < S.length && L[i] === S[i]) i++;
    if (L.slice(i + 1) !== S.slice(i)) return false;
    /* зайва літера — подвоєна або сусідня клавіша; пропущена — у слові від 5 літер */
    if (L === b) return L[i] === L[i - 1] || L[i] === L[i + 1] || near(L[i], L[i - 1] || "") || near(L[i], L[i + 1] || "");
    return a.length >= 5;
  };
  /* ---------- предмети (рішення власника 06.12) ----------
     Гра має предмет (game.sb): AI пише «Предмет: …», або сайт вгадує за назвою й картками; людина може змінити.
     Рівень у предметі росте за опановані теми (різні ігри), а не за повтор однієї гри. */
  /* Предмети — за Типовою освітньою програмою НУШ (1–4 і 5–9 класи); ключі — як у каталозі «Шкільної програми» (shkola, напр. biology).
     [ключ, назва, емодзі, освітня галузь] */
  ZG.SUBJECTS = [
    ["ukrainian", "Українська мова", "✍️", "lang"], ["ukr_lit", "Українська література", "📖", "lang"], ["world_lit", "Зарубіжна література", "📚", "lang"],
    ["english", "Англійська мова", "🇬🇧", "lang"], ["foreign", "Інша іноземна мова", "🗣️", "lang"],
    ["mathematics", "Математика", "➗", "math"], ["algebra", "Алгебра", "📈", "math"], ["geometry", "Геометрія", "📐", "math"],
    ["explore_world", "Я досліджую світ", "🔎", "nature"], ["nature", "Пізнаємо природу", "🌱", "nature"], ["biology", "Біологія", "🌿", "nature"],
    ["chemistry", "Хімія", "⚗️", "nature"], ["physics", "Фізика", "⚡", "nature"], ["geography", "Географія", "🌍", "nature"],
    ["history", "Історія", "🏛️", "social"], ["civics", "Громадянська освіта й право", "⚖️", "social"], ["health", "Здоров'я, безпека та добробут", "🩺", "social"],
    ["informatics", "Інформатика", "💻", "tech"], ["technology", "Технології", "🛠️", "tech"], ["arts", "Мистецтво", "🎨", "arts"], ["pe", "Фізична культура", "🏃", "pe"],
    /* 12.12.2026: предмети інших країн (5-й елемент — країна; українська «Шкільна програма» їх не показує) */
    ["dutch", "Нідерландська мова", "🇳🇱", "lang", "NL"], ["french", "Французька мова", "🇫🇷", "lang", "NL"], ["german", "Німецька мова", "🇩🇪", "lang", "NL"],
    ["economics", "Економіка", "💶", "social", "NL"],
    ["science", "Природничі науки", "🔬", "nature", "CA"], /* 14.12.2026: Science and Technology (Онтаріо), Science et technologie (Квебек) */
    ["other", "Інше", "📘", ""],
  ];
  /* публічні джерела матеріалу: єдиний список для сторінок «Шкільна програма», «Конкурси» і конструктора */
  ZG.SOURCES = [
    ["📘", "Підручники: бібліотека ІМЗО", "https://lib.imzo.gov.ua", "клас → предмет → автор, як у твого підручника"],
    ["📘", "Підручники 1–11 класів: Електронна шкільна бібліотека", "https://shkola.in.ua/pidruchnyky/", "PDF, підручники НУШ можна читати онлайн"],
    ["📘", "Смарт-підручники", "https://book1.smarttextbook.com.ua/course/index.php?categoryid=4", "електронні курси за класами"],
    ["🎬", "Всеукраїнська школа онлайн", "https://lms.e-school.net.ua", "відеоуроки й конспекти; безкоштовний акаунт, реєструйся разом з дорослими"],
    ["📝", "Тести минулих років: УЦОЯО", "https://testportal.gov.ua", "для старших класів і підготовки до конкурсів"],
    ["📋", "Навчальні програми: МОН", "https://mon.gov.ua", "перелік тем за класом і предметом"],
  ];
  ZG.sourcesHTML = () => "<ul class=\"src-list\">" + ZG.SOURCES.map((x) => "<li>" + x[0] + " <a href=\"" + ZG.esc(x[2]) + "\" target=\"_blank\" rel=\"noopener\">" + ZG.esc(ZG.t(x[1])) + "</a>: " + ZG.esc(ZG.t(x[3])) + "</li>").join("") + "</ul>";
  ZG.subjectInfo = (k) => { const s = ZG.SUBJECTS.find((x) => x[0] === k); return s ? { key: s[0], name: ZG.t(s[1]), emo: s[2], area: s[3] } : null; };
  const B = "(?<![\\p{L}])";
  /* порядок важливий: вужчі предмети перед ширшими */
  const SUBJ_RX = [
    ["other", "філософ|philosoph"],
    ["algebra", "алгебр|algebra"],
    ["geometry", "геометр|трикутник|чотирикутник|geometr"],
    ["mathematics", "математ|арифмет|множенн|ділення|дроб|рівнянн|обчисл|площ[аі]|периметр|відсот|що (буде )?далі|закономірн|math|times table|fraction|what comes next|wiskunde|rekenen"],
    ["chemistry", "хімі|хими|елемент|речовин|реакці|кислот|оксид|молекул|chemi|element|scheikunde|symbolentaal"],
    ["physics", "фізик|физик|енергі|швидкіст|реактор|ядерн|двигун|електр|physics|si units|natuurkunde"],
    ["geography", "географ|" + B + "країн|столиц|річк|материк|клімат|geograph|capital|countries|aardrijkskunde"],
    ["civics", "конституц|громадянськ|правознав|права людини|фінансов|гроші|money|civic"],
    ["history", "істор|истор|ключові дати|війн|століт|history|key dates|geschiedenis"],
    ["informatics", "інформат|информат|програмуван|алгоритм|комп'ютер|computer|informatic"],
    ["english", "англ|english|engels"],
    ["foreign", "німецьк|французьк|іспанськ|польськ|нідерланд|deutsch|french|spanish|polish|dutch|nederlands|frans|duits"],
    ["ukr_lit", "українськ(а|ої) літератур|укр\\. літ"],
    ["world_lit", "зарубіжн|світов(а|ої) літератур|literature|who wrote"],
    ["ukrainian", "українськ(а|ої|у) мов|укр\\. мов|орфограф|антонім|синонім|частин[аи] мови|відмін|правопис|читанн|казк|загадк"],
    ["arts", "мистецт|искусств|музик|музичн|музыч|картин|художн|кіно|колір|кольор|architect|paint|music|art movement|colou?r"],
    ["explore_world", "досліджую світ|житла тварин|хто де живе|погод|овоч|фрукт|who lives where"],
    ["nature", "пізнаємо природу|природознав"],
    ["biology", "біолог|биолог|клітин|клетк|рослин|тварин|органі|водорост|гриб|мох|папорот|насінн|травленн|biolog|cell|plant|animal"],
    ["health", "здоров|безпек|харчуванн|гігієн|safety|health"],
    ["ukr_lit", "літератур|литератур|вірш|поем|роман|письменник"],
  ].map(([k, r]) => [k, new RegExp(r, "iu")]);
  /** Ключ предмета з назви, яку написав AI чи людина. */
  ZG.subjectKey = (name) => {
    const n = String(name || "").toLowerCase().trim(); if (!n) return "";
    const ex = ZG.SUBJECTS.find((s) => s[1].toLowerCase() === n || ZG.t(s[1]).toLowerCase() === n); if (ex) return ex[0];
    const hit = SUBJ_RX.find((x) => x[1].test(n)); return hit ? hit[0] : "other";
  };
  /** Вгадати предмет за назвою й першими картками (якщо AI не написав «Предмет:»). */
  ZG.guessSubject = (title, pairs) => {
    const t = String(title || ""), body = (pairs || []).slice(0, 6).map((p) => p[0] + " " + p[1]).join(" ");
    const a = SUBJ_RX.find((x) => x[1].test(t)) || SUBJ_RX.find((x) => x[1].test(body));
    return a ? a[0] : "";
  };
  /** Предмет гри: вибір людини в «Моїх іграх» → поле гри → здогадка за назвою. */
  ZG.subjectOf = (id, g) => { const m = ZG.store.get("zg2:sbj", {}) || {}; return m[id] || (g && g.sb) || (g ? ZG.guessSubject(g.t, g.p) : ""); };
  ZG.setSubject = (id, k) => { const m = ZG.store.get("zg2:sbj", {}) || {}; if (k) m[id] = k; else delete m[id]; ZG.store.set("zg2:sbj", m); };
  /* ---------- двомовні картки (08.12.2026) ----------
     Поле «оригінал // переклад»; у списках через «|» — кожен варіант окремо: «A // a2 | B // b2».
     Рядок «Мова: en» — мова завдання (оригіналу). Картка: [q, a, пояснення, хибні, [q2, a2, пояснення2, хибні2]]. */
  const TR_SEP = /\s\/\/\s/;
  const biSplit = (s) => {
    s = String(s == null ? "" : s);
    if (!TR_SEP.test(s)) return [s.trim(), ""];
    const o = [], t = [];
    s.split("|").forEach((seg) => { const k = seg.split(TR_SEP); o.push(k[0].trim()); t.push(k.slice(1).join(" // ").trim()); });
    return [o.join(" | "), t.some(Boolean) ? t.join(" | ") : ""];
  };
  /** Двомовний матеріал → лише переклад: «A // Б» стає «Б», рядок «Мова: …» зникає (кнопка «Лишити тільки українською», 28.12). */
  ZG.dropOriginal = (text) => String(text || "").split(/\r?\n/).filter((l) => !/^\**(?:мова(?:\s+завдання)?|язык|language|taal|sprache|język|jazyk)\s*[:：]/i.test(l.trim())).map((l) => {
    if (!TR_SEP.test(l)) return l;
    const head = (l.match(/^\s*(?:##\s+|\**(?:назва|название|title|предмет|subject|завдання|задание|task)[^:：]{0,8}[:：]\s*)/i) || [""])[0];
    return head + l.slice(head.length).split(/([;\t|])/).map((x) => { if (!TR_SEP.test(x)) return x; const t = x.split(TR_SEP).slice(1).join(" // ").trim(); return t ? " " + t + " " : x; }).join("").replace(/\s+([;|])/g, " $1").trim();
  }).join("\n");
  const LANG_NAMES = { en: "en|англ|english|engels|englisch", uk: "uk|укр|ukrain|oekra", ru: "ru|рос|russ", pt: "pt|порт|portug", nl: "nl|нідерл|голланд|dutch|nederl", de: "de|нім|german|deutsch|duits",
    pl: "pl|поль|polish|polski|pools", cs: "cs|cz|чес|czech|čeština", fr: "fr|франц|french|français|frans", es: "es|іспан|spanish|español", it: "it|італ|italian|italiano" };
  /** «en», «English», «англійська» → код мови завдання. */
  ZG.langCode = (x) => {
    const v = String(x || "").toLowerCase().trim().replace(/[".]/g, "");
    if (!v) return "";
    for (const k in LANG_NAMES) if (new RegExp("^(" + LANG_NAMES[k] + ")").test(v)) return k;
    return /^[a-z]{2,3}(-[a-z]{2,4})?$/.test(v) ? v.slice(0, 2) : "";
  };
  /* ---------- рівні двомовної гри: Початківець / Середній / Ейнштейн ----------
     Початківець: оригінал + переклад, голос: основна мова → мова завдання. Середній: оригінал + переклад, голос основною мовою.
     Ейнштейн: лише оригінал, голос мовою завдання. Інтерфейс завжди основною мовою (ТЗ claude/tz-bilingual-levels.md). */
  const VOICE_CODE = { en: "en-US", uk: "uk-UA", ru: "ru-RU", pt: "pt-PT", nl: "nl-NL", de: "de-DE", pl: "pl-PL", cs: "cs-CZ", fr: "fr-FR", es: "es-ES", it: "it-IT" };
  ZG.bil = {
    LV: ["b", "m", "e"],
    /** Гра має переклади? */
    has: (g) => !!(g && g.l && (g.p || []).some((c) => Array.isArray(c[4]))),
    /** Рівні діють: є переклад, мова завдання ≠ основна, не малеча 4–6. */
    active: (g) => !!(g && g.ag !== "k" && ZG.bil.has(g) && g.l !== (g.tl || ZG.lang)),
    trLang: (g) => (g && g.tl) || ZG.lang,
    get(gid) { try { const m = ZG.store.get("zg2:lvl:" + gid, null) || ZG.store.get("zg2:lvl", null); return ZG.bil.LV.indexOf(m) >= 0 ? m : "b"; } catch (e) { return "b"; } },
    set(gid, lv, src) {
      if (ZG.bil.LV.indexOf(lv) < 0) return; ZG.store.set("zg2:lvl:" + gid, lv); ZG.store.set("zg2:lvl", lv);
      try { if (ZG.track) ZG.track("level_set", { gid: ZG.statsGid ? ZG.statsGid(gid) : gid, lvl: lv, src: src || "game" }); } catch (e) {}
    },
    voice: (code) => VOICE_CODE[String(code || "").slice(0, 2)] || "en-US",
    /** Фраза сайту мовою завдання: uk — як є, en/ru — зі словника, інші мови — англійською. */
    tIn(lang, key) { const l = String(lang || "").slice(0, 2); if (l === "uk") return key; const d = (ZG.I18N && (ZG.I18N[l] || ZG.I18N.en)) || {}; return d[key] || (ZG.I18N && ZG.I18N.en && ZG.I18N.en[key]) || key; },
    names: { b: ["Початківець", "Оригінал і переклад, голос двома мовами"], m: ["Середній", "Оригінал і переклад, голос основною мовою"], e: ["Ейнштейн", "Лише оригінал, голос мовою завдання"] },
    ch: { b: "beginner", m: "medium", e: "einstein" },
    /** Плитки вибору рівня (96×96 малюнок + назва + підпис). onPick(lv) викликається після вибору. */
    tiles(gid, onPick) {
      const cur = ZG.bil.get(gid), E = ZG.esc;
      return `<div class="bl-tiles" role="radiogroup" aria-label="${E(ZG.t("Рівень"))}">${ZG.bil.LV.map((k) => `<button type="button" class="bl-tile${k === cur ? " on" : ""}" role="radio" aria-checked="${k === cur}" data-lv="${k}">
        <span class="bl-ch">${ZG.PICS ? ZG.PICS.lvl(ZG.bil.ch[k]) : ""}</span><b>${E(ZG.t(ZG.bil.names[k][0]))}</b><small>${E(ZG.t(ZG.bil.names[k][1]))}</small></button>`).join("")}</div>`;
    },
    bindTiles(root, gid, onPick) {
      root.querySelectorAll(".bl-tile").forEach((b) => { b.onclick = () => { ZG.bil.set(gid, b.dataset.lv, "game"); root.querySelectorAll(".bl-tile").forEach((x) => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-checked", on); }); if (onPick) onPick(b.dataset.lv); }; });
    },
  };
  /** Послідовна озвучка: [{text, lang}] з короткою паузою між частинами; якщо почався інший звук — решта скасовується. opts.onend — після останньої. */
  ZG.speakSeq = (items, opts) => {
    const list = (items || []).filter((x) => x && x.text && sayClean(x.text));
    if (!list.length) return;
    const o = opts || {};
    const tok = {}; 
    const run = (i) => {
      if (ZG._seqTok !== tok) return;
      if (i >= list.length) { if (o.onend) o.onend(); return; }
      ZG.speak(list[i].text, Object.assign({}, o, { lang: list[i].lang, _seq: 1, onend: () => (i + 1 < list.length ? setTimeout(() => run(i + 1), 120) : run(i + 1)) }));
      ZG._seqTok = tok; /* ZG.speak сам скидає ланцюжок для сторонніх викликів */
    };
    ZG._seqTok = tok;
    run(0);
  };
  ZG.parseMaterial = (text) => {
    const pairs = [], eqs = [], bad = [], heads = [], pl = [], dl = [], doubts = {};
    let title = "", task = "", subject = "", lang = "";
    const autoHeads = [];
    const seenQ = new Set();
    /* картинки: синоніми (en/ru, «конюшня») → українська назва з набору, щоб відповіді й хибні варіанти збігалися */
    text = String(text || "").replace(PIC, (m, n) => { const id = picOf(n); return id ? "{" + ZG.PICS.uk(id) + "}" : m; });
    const src = String(text || "").split(/\r?\n/).flatMap((l) => (l.trim() && !l.trim().startsWith("#") ? ZG.explodeLine(l.trim()) : [l]));
    src.forEach((raw, i) => {
      const line = raw.trim();
      /* «## Метали» — заголовок теми для наступних карток (для шпаргалки); інші # — коментар */
      /* «Назва: …» — назва гри від AI (перший такий рядок) */
      const tm = line.replace(/\*+/g, "").match(/^(?:назва|название|title|titel|naam|tytuł|název)(?:\s+гри|\s+игры)?\s*[:：]\s*(.+)$/i);
      if (tm) { if (!title) title = tm[1].replace(/^["«„“]|["»“”]$/g, "").trim().slice(0, 60); return; }
      /* «Предмет: …» — шкільний предмет від AI */
      const sm = line.replace(/\*+/g, "").match(/^(?:предмет|subject|vak|fach|przedmiot|předmět)\s*[:：]\s*(.+)$/i);
      if (sm) { if (!subject) subject = ZG.subjectKey(sm[1].replace(/^["«„“]|["»“”]$/g, "")); return; }
      /* «Завдання: …» — що зробити дитині (гра читає вголос перед раундом) */
      const tk = line.replace(/\*+/g, "").match(/^(?:завдання|задание|task|opdracht|aufgabe|zadanie|úkol)\s*[:：]\s*(.+)$/i);
      if (tk) { if (!task) task = tk[1].replace(/^["«„“]|["»“”]$/g, "").trim().slice(0, 200); return; }
      /* «Мова: en» — мова, якою написано матеріал (двомовна гра) */
      const lg = line.replace(/\*+/g, "").match(/^(?:мова(?:\s+завдання)?|язык|language|taal|sprache|język|jazyk)\s*[:：]\s*(.+)$/i);
      if (lg && ZG.langCode(lg[1])) { if (!lang) lang = ZG.langCode(lg[1]); return; }
      if (/^##\s+\S/.test(line)) { const hb = biSplit(line.replace(/^##\s+/, "").trim()), t = hb[0].slice(0, 60); if (heads.length && heads[heads.length - 1][0] === pairs.length) heads[heads.length - 1][1] = t; else heads.push([pairs.length, t]); return; }
      if (!line || line.startsWith("#")) return;
      /* «? причина» одразу після картки — позначка сумніву від AI (для дорослого на екрані перевірки; дитині не показується, гра її не бачить) */
      if (/^[?？]\s+\S/.test(line)) { if (pairs.length && dl[pairs.length - 1] == null) { dl[pairs.length - 1] = i; doubts[pairs.length - 1] = line.replace(/^[?？]\s*/, "").slice(0, 200); } return; }
      /* стрілка — рівняння, лише якщо це не картка: «Як дисоціює Na2S? ; Na2S -> 2Na+ + S2- ; …» — картка (29.12) */
      if (/->|→|=>/.test(line) && !/[;\t]/.test(line)) {
        const [l, r] = line.split(/->|→|=>/);
        const side = (s) => s.split("+").map((x) => x.trim().replace(/^\d+\s*/, "")).filter(Boolean);
        const L = side(l || ""), R = side(r || "");
        if (L.length && R.length && ZG.solveEq(L, R)) eqs.push([L, R]); else bad.push(i + 1);
        return;
      }
      /* «;» і табуляція — головні роздільники; тире ділить рядок лише тоді, коли їх немає
         (інакше «Іменник — це частина мови ; іменник ; …» ламався, а тире зникали з пояснень) */
      const parts0 = (/[\t;]/.test(line) ? line.split(/\t|;/) : line.split(/\s[—–-]\s/)).map((x) => x.trim());
      /* порядок «питання ; відповідь ; хибні1 | хибні2 | хибні3 ; пояснення» теж приймаємо: хибні переносимо в кінець */
      if (parts0.length >= 4 && /\|/.test(parts0[2]) && !/\|/.test(parts0[parts0.length - 1])) { const dd = parts0.splice(2, 1)[0]; parts0.push(dd); }
      /* двомовні поля: оригінал лишається в parts, переклад — у tr (за тим самим номером поля) */
      const tr = []; const parts = parts0.map((x, k) => { const b = biSplit(x); tr[k] = b[1]; return b[0]; });
      if (parts.length >= 2 && parts[0] && parts[1]) {
        /* 4-те поле «хибна1 | хибна2 | хибна3» — варіанти з тієї ж теми для режиму вибору */
        let d = "", rest = parts.slice(2);
        if (parts.length >= 4 && /\|/.test(parts[parts.length - 1])) {
          const own = new Set(parts[1].split(/\s*\|\s*/).map(ZG.norm));
          const seen = new Set();
          d = parts[parts.length - 1].replace(/^(?:хибні|неправильні|варіанти|distractors|wrong)[^:]{0,20}:\s*/i, "").split("|").map((x) => x.trim())
            .filter((x) => { const n = ZG.norm(x); if (!x || own.has(n) || seen.has(n)) return false; seen.add(n); return true; }).slice(0, 3).join(" | ");
          rest = parts.slice(2, -1);
        }
        /* та сама картка двічі (питання й відповідь збігаються) — лишаємо першу */
        const qn = ZG.norm(parts[0]) + "\u0001" + ZG.norm(parts[1]); if (seenQ.has(qn)) return; seenQ.add(qn);
        const card = [parts[0], parts[1], rest.join(" ").trim()];
        if (d) card.push(d);
        /* переклад: питання, відповідь, пояснення, хибні (порожні — «») */
        const trLast = parts.length >= 4 && /\|/.test(parts[parts.length - 1]) ? tr[parts.length - 1] : "";
        const t2 = [tr[0] || "", tr[1] || "", (rest.length ? tr.slice(2, parts.length - (d ? 1 : 0)).filter(Boolean).join(" ") : ""), d ? trLast || "" : ""];
        if (t2.some(Boolean)) { while (card.length < 4) card.push(""); card.push(t2); }
        pairs.push(card); pl.push(i);
      } else if (parts.length === 1 && line.length <= 160 && !line.includes("|") && /;/.test((src.slice(i + 1).find((x) => x.trim()) || "").trim())) {
        /* рядок без відповіді просто перед карткою — заголовок теми: чат-AI губить «##», коли відповідь копіюють (29.12) */
        const t = parts[0].replace(/^\*+|\*+$/g, "").trim().slice(0, 60);
        if (heads.length && heads[heads.length - 1][0] === pairs.length) heads[heads.length - 1][1] = t; else heads.push([pairs.length, t]);
        autoHeads.push(t);
      } else bad.push(i + 1);
    });
    return { pairs, eqs, bad, autoHeads, title, task, subject, lang, heads: heads.filter((h) => h[0] < pairs.length), src, pl, dl, doubts };
  };

  /* ---------- гра з посилання ----------
     GAME = { v:2, t:назва, tk:завдання для малечі (читається вголос), au:автор, r:'teacher'|'parent'|'student'|'tutor', ag:вікова група, cc:країна,
              ex:тип контрольної, q:підпис колонки 1, a:підпис колонки 2, cs:1|0 регістр важливий,
              p:[[питання, відповідь, пояснення, «хибна1 | хибна2 | хибна3»?]], e:[[[ліва частина],[права частина]]] } */
  ZG.loadGame = () => {
    /* «+» в адресі браузер читає як пробіл: без нормалізації та сама гра отримувала інший id і дублювалась у «Моїх іграх» */
    let raw = String(ZG.params.get("g") || "").replace(/ /g, "+"), tok = "";
    /* приватна колода репетитора (js/private.js): у посиланні шифр; розшифрований raw лежить у пам'яті після введення коду */
    if (ZG.priv && ZG.priv.is(raw)) { tok = raw; raw = ZG.priv.mem[tok] || ""; if (!raw) return null; }
    const g = ZG.dec(raw);
    if (!g || !Array.isArray(g.p) || !Array.isArray(g.e)) return null;
    g.id = ZG.hash(raw);
    g.ag = g.ag || "m"; g.cc = g.cc || "XX"; g.q = g.q || "Питання"; g.a = g.a || "Відповідь"; g.t = g.t || "Тренування";
    g.raw = raw;
    if (tok) g.tok = tok;
    /* мова інтерфейсу з гри, якщо користувач сам не обрав */
    try { if (g.ul && ZG.LANGS[g.ul] && !new URLSearchParams(location.search).get("lang") && !(JSON.parse(localStorage.getItem("zg2:profile") || "{}").lang)) ZG.lang = g.ul; } catch (e) {}
    return g;
  };
  ZG.gameLink = (game, extra) => ZG.link(Object.assign({ g: ZG.enc(game) }, extra || {}));
  /** Унікальний ключ картки в межах гри */
  ZG.cardKey = (pair) => ZG.hash(pair[0] + "\u0001" + pair[1]);

  /* ---------- рейтинг знань (Elo для учня і карток, за Pelánek) ----------
     θ — навичка гравця, d — складність картки. P(правильно)=1/(1+e^-(θ-d)).
     Показуємо рейтинг R = round(1000 + 200·θ). */
  ZG.elo = {
    p: (theta, d) => 1 / (1 + Math.exp(-(theta - d))),
    K: (n) => 0.12 / (1 + 0.03 * n),               // згасаючий крок
    update(prog, key, correct) {
      const d = prog.items[key] || 0, n = prog.answers || 0;
      const P = ZG.elo.p(prog.theta, d), k = ZG.elo.K(n), diff = (correct ? 1 : 0) - P;
      prog.theta += k * diff;
      prog.items[key] = d - k * diff * 0.5;
      prog.answers = n + 1;
      return Math.round(200 * k * diff);           // зміна відображеного рейтингу
    },
    rating: (theta) => Math.round(1000 + 200 * theta),
  };
  ZG.LEAGUES = [[0, "Бронза", "#c98b4f"], [1060, "Срібло", "#c7d0dc"], [1160, "Золото", "#ffd23f"], [1260, "Платина", "#5ee6d0"], [1360, "Діамант", "#7cc4ff"], [1460, "Майстер", "#ff5ab4"]];
  ZG.league = (rating) => { let l = ZG.LEAGUES[0]; for (const x of ZG.LEAGUES) if (rating >= x[0]) l = x; return { min: l[0], name: l[1], color: l[2] }; };

  /* ---------- майстерність і інтервальні повтори ----------
     Рівні картки: 0 Нова, 1 Вчу, 2 Майже знаю, 3 Знаю, 4 Майстер.
     Рівень росте за досягнення, без календаря (рішення власника 06.12):
       правильна відповідь із першої спроби в раунді → одразу «Знаю» (рішення власника 27.12: «Закривати кожну правильну»),
       ще одна в іншому раунді → «Майстер»;
       за один раунд — не більше одного кроку; правильна одразу після помилки в тому ж раунді рівень не піднімає;
       помилка → на рівень нижче (не нижче «Вчу»). Вибір із варіантів (крім малечі) піднімає лише до «Знаю».
     due (інтервали WAIT) лишився тільки для черги: які картки показати першими. */
  ZG.LEVELS = ["Нова", "Вчу", "Майже знаю", "Знаю", "Майстер"];
  const WAIT = [0, 0, ZG.DAY, 3 * ZG.DAY, 7 * ZG.DAY];
  ZG.mastery = {
    blank: () => ({ lvl: 0, due: 0, lapses: 0, seen: 0, right: 0, last: 0 }),
    /** Оновлює стан картки. hinted=true — відповідь з підказкою/вибором (росте максимум до 3). */
    answer(st, correct, hinted, rid) {
      const t = ZG.now();
      st.seen++; st.last = t;
      if (correct) {
        st.right++;
        const cap = hinted ? 3 : 4;
        /* одразу після помилки (той самий раунд) правильна відповідь рівень не піднімає — інакше помилкова картка обганяє ті, що вгадали з першого разу */
        const fresh = rid != null ? st.lapseR === rid : st.lapseT && t - st.lapseT < 15 * 60000;
        const stepped = rid != null && st.upR === rid;
        if (st.lvl < cap && !fresh && !stepped) { st.lvl = st.lvl < 3 ? 3 : st.lvl + 1; if (rid != null) st.upR = rid; }
        st.due = t + WAIT[st.lvl];
      } else {
        st.lapses++; st.lapseT = t; if (rid != null) st.lapseR = rid;
        st.lvl = Math.max(1, st.lvl - 1);
        st.due = t;
      }
      return st;
    },
    isDue: (st) => !st || ZG.now() >= st.due,
    /** «Втікач» — картка, на якій помилялись і яку ще не опанували до «Знаю». */
    isRunaway: (st) => !!st && st.lapses > 0 && st.lvl < 3,
  };

  /* ---------- прогрес гравця для конкретної гри ----------
     PROGRESS = { theta, answers, items:{key:d}, cards:{key:state}, best:{speed:ms, iron:0|1},
                  sessions:[{ts, mode, right, total, ms, dRating}], sims:[{ts, ex, pred, predPct, total, right, wrong:[keys], real, realPct}],
                  badges:{id:ts}, nick } */
  ZG.progress = {
    key: (gid) => "zg2:p:" + gid,
    /** Приводить прогрес до безпечного вигляду: усі числа — числа в межах, рядки коротші й без «<>», зайве відкидається.
        Застосовується при читанні зі сховища, при ?imp= і при зведенні пристроїв (дані ззовні не довіряємо). */
    sanitize(p) {
      if (!p || typeof p !== "object" || Array.isArray(p)) return null;
      const N = (v, lo, hi, d) => { v = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? +v : NaN; return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
      const S = (v, n) => String(v == null ? "" : v).replace(/[<>"'`]/g, "").slice(0, n);
      const K = (k) => typeof k === "string" && k.length <= 40;
      const out = {};
      out.theta = N(p.theta, -20, 20, 0); out.answers = Math.round(N(p.answers, 0, 1e7, 0));
      out.items = {}; if (p.items && typeof p.items === "object") Object.keys(p.items).slice(0, 2000).forEach((k) => { if (K(k)) out.items[k] = N(p.items[k], -20, 20, 0); });
      out.cards = {}; if (p.cards && typeof p.cards === "object") Object.keys(p.cards).slice(0, 2000).forEach((k) => {
        const c = p.cards[k]; if (!K(k) || !c || typeof c !== "object") return;
        out.cards[k] = { lvl: Math.round(N(c.lvl, 0, 4, 0)), due: N(c.due, 0, 4e12, 0), lapses: Math.round(N(c.lapses, 0, 1e4, 0)), seen: Math.round(N(c.seen, 0, 1e6, 0)), right: Math.round(N(c.right, 0, 1e6, 0)), last: N(c.last, 0, 4e12, 0) };
        if (c.lapseR != null) out.cards[k].lapseR = typeof c.lapseR === "number" ? N(c.lapseR, 0, 4e12, 0) : S(c.lapseR, 20);
        if (c.upR != null) out.cards[k].upR = typeof c.upR === "number" ? N(c.upR, 0, 4e12, 0) : S(c.upR, 20);
        if (c.lapseT != null) out.cards[k].lapseT = N(c.lapseT, 0, 4e12, 0);
      });
      out.best = {}; if (p.best && typeof p.best === "object") Object.keys(p.best).slice(0, 30).forEach((k) => { if (K(k)) out.best[k] = N(p.best[k], 0, 1e9, 0); });
      out.sessions = (Array.isArray(p.sessions) ? p.sessions : []).slice(-60).filter((e) => e && typeof e === "object").map((e) => ({ ts: N(e.ts, 0, 4e12, 0), mode: S(e.mode, 12), right: Math.round(N(e.right, 0, 1e5, 0)), total: Math.round(N(e.total, 0, 1e5, 0)), ms: Math.round(N(e.ms, 0, 1e9, 0)), dRating: N(e.dRating, -3000, 3000, 0) }));
      out.sims = (Array.isArray(p.sims) ? p.sims : []).slice(-20).filter((e) => e && typeof e === "object").map((e) => {
        const g = (v) => (typeof v === "number" && isFinite(v) ? v : v == null || v === "" ? v : S(v, 8));
        return Object.assign(e.skip ? { skip: 1 } : {}, { ts: N(e.ts, 0, 4e12, 0), ex: S(e.ex, 40), pred: g(e.pred), predPct: N(e.predPct, 0, 100, 0), total: Math.round(N(e.total, 0, 1e5, 0)), right: Math.round(N(e.right, 0, 1e5, 0)), wrong: (Array.isArray(e.wrong) ? e.wrong : []).filter(K).slice(0, 500), real: g(e.real), realPct: N(e.realPct, 0, 100, 0) }); /* skip — оцінку пропустили, більше не питаємо (26.12) */
      });
      out.badges = {}; if (p.badges && typeof p.badges === "object") Object.keys(p.badges).slice(0, 60).forEach((k) => { if (/^[a-z0-9_]{1,30}$/i.test(k)) out.badges[k] = N(p.badges[k], 0, 4e12, 0); });
      out.nick = ZG.cleanNick(p.nick || "");
      if (p.lvfix) out.lvfix = 1;
      if (p.t0) out.t0 = N(p.t0, 0, 4e12, 0);
      if (p.toldParents != null) out.toldParents = N(p.toldParents, 0, 4e12, 0);
      if (p.conf && typeof p.conf === "object") { out.conf = {}; Object.keys(p.conf).filter(K).slice(0, 2000).forEach((k) => { if (Array.isArray(p.conf[k])) out.conf[k] = p.conf[k].slice(0, 20).map((x) => String(x == null ? "" : x).replace(/[<>]/g, "").slice(0, 200)) /* апостроф лишаємо: «м'яч» має збігтися з карткою */; }); }
      if (p.revenge && typeof p.revenge === "object") out.revenge = { keys: (Array.isArray(p.revenge.keys) ? p.revenge.keys : []).filter(K).slice(0, 500), from: N(p.revenge.from, 0, 4e12, 0), done: N(p.revenge.done, 0, 4e12, 0) };
      if (p.eq && typeof p.eq === "object") out.eq = { solved: (Array.isArray(p.eq.solved) ? p.eq.solved : []).filter(K).slice(0, 500) };
      return out;
    },
    load(gid) {
      const p = ZG.progress.sanitize(ZG.store.get(ZG.progress.key(gid), null)) || {};
      /* до 06.12 перша правильна відповідь давала лише «Вчу»: картки без помилок піднімаємо до «Майже знаю» */
      if (p.cards && !p.lvfix) { Object.keys(p.cards).forEach((k) => { const c = p.cards[k]; if (c && c.lvl === 1 && !c.lapses && c.right > 0) c.lvl = 2; }); p.lvfix = 1; }
      return Object.assign({ theta: 0, answers: 0, items: {}, cards: {}, best: {}, sessions: [], sims: [], badges: {}, nick: ZG.profile.get().nick || "", lvfix: 1 }, p);
    },
    /* t0 — коли на цьому пристрої почали гру: за ним кабінет репетитора відрізняє двох учнів з однаковим ніком (26.12) */
    save(gid, p) { if (!p.t0) p.t0 = (p.sessions && p.sessions[0] && p.sessions[0].ts) || ZG.now(); ZG.store.set(ZG.progress.key(gid), p); ZG.library.touch(gid); },
    card(p, key) { return p.cards[key] || (p.cards[key] = ZG.mastery.blank()); },
    summary(game, p) {
      const keys = game.p.map(ZG.cardKey), lv = [0, 0, 0, 0, 0];
      let runaways = 0;
      keys.forEach((k) => { const st = p.cards[k]; lv[st ? st.lvl : 0]++; if (ZG.mastery.isRunaway(st)) runaways++; });
      const rating = ZG.elo.rating(p.theta);
      return { total: keys.length, levels: lv, master: lv[4], known: lv[3] + lv[4], runaways, rating, league: ZG.league(rating),
               masteryPct: keys.length ? (lv[2] * 0.4 + lv[3] * 0.75 + lv[4]) / keys.length : 0 };
    },
    award(p, id) { if (!p.badges[id]) { p.badges[id] = ZG.now(); return true; } return false; },
    /** Остання активність у прогресі гри (для зведення з іншим пристроєм). */
    stamp(p) {
      let m = 0; if (!p || typeof p !== "object") return 0;
      (Array.isArray(p.sessions) ? p.sessions : []).forEach((s) => { if (s && s.ts > m) m = s.ts; });
      (Array.isArray(p.sims) ? p.sims : []).forEach((s) => { if (s && s.ts > m) m = s.ts; });
      Object.values(p.cards && typeof p.cards === "object" ? p.cards : {}).forEach((c) => { if (c && c.last > m) m = c.last; });
      return m;
    },
    /** Наскільки далеко просунулися в грі: сума рівнів карток, далі — кількість відповідей. */
    score(p) {
      if (!p || typeof p !== "object") return 0;
      let s = 0; Object.values(p.cards && typeof p.cards === "object" ? p.cards : {}).forEach((c) => { if (c) s += (+c.lvl || 0) * 1e6 + Math.min(+c.right || 0, 999) * 1e3; });
      return s + Math.min(+p.answers || 0, 999);
    },
    /** Звести прогрес однієї гри з двох місць (веб-версія й додаток, два пристрої) так, щоб лишився БІЛЬШИЙ прогрес
        (рішення власника 15.12.2026): картка — з вищим рівнем (однаковий — за останньою відповіддю); рейтинг — з копії,
        де прогрес більший; сесії, контрольні й бейджі — об'єднати, рекорди — кращий. local — цей пристрій. */
    merge(local, inc) {
      if (!inc || typeof inc !== "object" || typeof inc.cards !== "object") return local;
      inc = ZG.progress.sanitize(inc); local = ZG.progress.sanitize(local) || null;
      if (!local) return inc;
      const S = ZG.progress.score, T = ZG.progress.stamp;
      const nw = S(inc) > S(local) || (S(inc) === S(local) && T(inc) > T(local)) ? inc : local, old = nw === inc ? local : inc;
      const out = Object.assign({}, old, nw);
      out.nick = local.nick || inc.nick || "";
      out.cards = {};
      new Set(Object.keys(local.cards || {}).concat(Object.keys(inc.cards || {}))).forEach((k) => {
        const a = (local.cards || {})[k], b = (inc.cards || {})[k];
        out.cards[k] = !a ? b : !b ? a : (b.lvl || 0) > (a.lvl || 0) || ((b.lvl || 0) === (a.lvl || 0) && (b.last || 0) > (a.last || 0)) ? b : a;
      });
      const uni = (x, y, key, cap) => { const seen = new Set(), r = []; (x || []).concat(y || []).forEach((e) => { if (!e) return; const id = key(e); if (seen.has(id)) return; seen.add(id); r.push(e); }); return r.sort((p, q) => (p.ts || 0) - (q.ts || 0)).slice(-cap); };
      out.sessions = uni(local.sessions, inc.sessions, (e) => e.ts + "|" + e.mode, 60);
      out.sims = uni(local.sims, inc.sims, (e) => e.ts + "|" + e.ex, 20);
      out.badges = Object.assign({}, inc.badges || {}, local.badges || {});
      Object.keys(inc.badges || {}).forEach((b) => { if (local.badges && local.badges[b]) out.badges[b] = Math.min(local.badges[b], inc.badges[b]); });
      const bl = local.best || {}, bi = inc.best || {}, best = Object.assign({}, bi, bl);
      Object.keys(bi).forEach((k) => { if (bl[k] == null) return; best[k] = k === "speed" ? Math.min(bl[k], bi[k]) : Math.max(bl[k], bi[k]); });
      out.best = best;
      if ((local.eq && local.eq.solved) || (inc.eq && inc.eq.solved)) out.eq = { solved: Array.from(new Set(((local.eq || {}).solved || []).concat((inc.eq || {}).solved || []))) };
      out.answers = Math.max(local.answers || 0, inc.answers || 0);
      if (local.lvfix || inc.lvfix) out.lvfix = 1;
      if (local.t0 || inc.t0) out.t0 = Math.min(local.t0 || Infinity, inc.t0 || Infinity);
      return out;
    },
  };
  /** Бейджі (рідкість для показу — орієнтовна, поки немає сервера). */
  ZG.BADGES = {
    first: { name: "Перша місія", rare: "", desc: "Пройшов першу сесію" },
    streak10: { name: "Серія 10", rare: "", desc: "10 правильних поспіль" },
    boss: { name: "Бос переможений", rare: "", desc: "Переміг боса теми" },
    iron: { name: "Залізний режим", rare: "рідкісний", desc: "Колода без жодної помилки" },
    speed: { name: "Спідранер", rare: "", desc: "Пройшов колоду на час" },
    master10: { name: "10 карток Майстер", rare: "", desc: "10 карток на рівні Майстер" },
    masterAll: { name: "Майстер колоди", rare: "дуже рідкісний", desc: "Уся колода на рівні Майстер" },
    revenge: { name: "Реванш", rare: "рідкісний", desc: "Опрацював помилки справжньої контрольної" },
    oracle: { name: "Точний прогноз", rare: "", desc: "Прогноз симулятора збігся з оцінкою" },
    runaways: { name: "Ловець утікачів", rare: "", desc: "Спіймав усіх утікачів" },
  };

  /* ---------- профіль пристрою та бібліотека ігор ---------- */
  ZG.profile = {
    get: () => ZG.store.get("zg2:profile", { nick: "", age: "", role: "" }), /* роль без вибору за замовчуванням (20.12) */
    set: (p) => ZG.store.set("zg2:profile", Object.assign(ZG.profile.get(), p)),
  };
  /* Країна навчання (12.12.2026): профіль cc (ключ ZG.COUNTRIES) + ua — «також навчаюсь в українській школі».
     Немає вибору → за мовою інтерфейсу (uk → UA, Nederlands → NL…), інакше «Інша». Від неї залежать каталоги програм і конкурсів
     та країна школи нової гри. Перша країна з власними програмами після України — Нідерланди (рішення власника 12.12). */
  ZG.studyCountry = () => {
    const p = ZG.profile.get();
    if (p.cc && ZG.COUNTRIES[p.cc]) return p.cc;
    const l = ZG.lang === "custom" ? ZG.customPack().code || "" : ZG.lang;
    return { uk: "UA", ru: "UA", nl: "NL", de: "DE", pl: "PL", cs: "CZ" }[l] || (l ? "XX" : "UA"); /* es, pt, fr… — «інша країна», не Україна */
  };
  /** Каталоги яких країн показувати: країна навчання + Україна, якщо дитина навчається і в українській школі. */
  ZG.studyCountries = () => {
    const c = ZG.studyCountry(), p = ZG.profile.get();
    return c === "UA" ? ["UA"] : p.ua ? [c, "UA"] : [c];
  };
  ZG.NICK_A = ["Швидкий", "Тихий", "Сміливий", "Хитрий", "Нічний", "Залізний", "Блискучий", "Крижаний", "Вогняний", "Зоряний"];
  ZG.NICK_B = ["Вовк", "Лис", "Сокіл", "Рись", "Ведмідь", "Борсук", "Орел", "Їжак", "Кіт", "Дракон"];
  /* нік мовою інтерфейсу (12.12.2026): прикметник + тварина без узгодження роду, тож обидва слова — однієї форми */
  ZG.NICKS = {
    en: [["Swift", "Quiet", "Brave", "Sly", "Night", "Iron", "Shiny", "Frost", "Fire", "Star"], ["Wolf", "Fox", "Falcon", "Lynx", "Bear", "Badger", "Eagle", "Hedgehog", "Cat", "Dragon"]],
    nl: [["Snelle", "Stille", "Dappere", "Slimme", "Nacht", "IJzer", "Glans", "IJs", "Vuur", "Ster"], ["Wolf", "Vos", "Valk", "Lynx", "Beer", "Das", "Arend", "Egel", "Kat", "Draak"]],
    de: [["Flink", "Leise", "Mutig", "Schlau", "Nacht", "Eisen", "Glanz", "Frost", "Feuer", "Stern"], ["Wolf", "Fuchs", "Falke", "Luchs", "Bär", "Dachs", "Adler", "Igel", "Kater", "Drache"]],
    fr: [["Loup", "Renard", "Faucon", "Lynx", "Ours", "Blaireau", "Aigle", "Hérisson", "Chat", "Dragon"], ["Rapide", "Discret", "Brave", "Malin", "Nocturne", "DeFer", "Brillant", "Glacé", "DeFeu", "Étoilé"], 1],
    es: [["Lobo", "Zorro", "Halcón", "Lince", "Oso", "Tejón", "Águila", "Erizo", "Gato", "Dragón"], ["Veloz", "Callado", "Valiente", "Astuto", "Nocturno", "DeHierro", "Brillante", "Helado", "DeFuego", "Estelar"], 1],
    pt: [["Lobo", "Raposo", "Falcão", "Lince", "Urso", "Texugo", "Águia", "Ouriço", "Gato", "Dragão"], ["Veloz", "Calado", "Valente", "Astuto", "Noturno", "DeFerro", "Brilhante", "Gelado", "DeFogo", "Estelar"], 1],
    ru: [["Быстрый", "Тихий", "Смелый", "Хитрый", "Ночной", "Железный", "Блестящий", "Ледяной", "Огненный", "Звёздный"], ["Волк", "Лис", "Сокол", "Рысь", "Медведь", "Барсук", "Орёл", "Ёж", "Кот", "Дракон"]],
  };
  ZG.randomNick = () => {
    const l = ZG.lang === "custom" ? ZG.customPack().code || "en" : ZG.lang;
    const w = ZG.NICKS[l] || [ZG.NICK_A, ZG.NICK_B], r = () => Math.floor(Math.random() * 10);
    return w[0][r()] + w[1][r()] + "-" + (10 + Math.floor(Math.random() * 90));
  };
  /** Нік без персональних даних: без телефонів, @, посилань; до 20 символів. */
  /** Очищення коротких підписів, які бачать інші люди (нік, автор, назва). Невидимі й RTL-символи, посилання, t.me/домени, e-mail,
      телефони (7+ цифр, навіть з пробілами й дефісами), «<>»; для ніка й автора — ще й лайка (ZG.isBad з app.js).
      opts.phones=false — не чіпати цифри (назви на кшталт «1914–1918»), opts.bad=false — не фільтрувати слова. */
  /** Утримує Tab/Shift+Tab усередині діалогу (доступність). Повертає функцію зняття. */
  ZG.trapFocus = (box) => {
    const onKey = (e) => {
      if (e.key !== "Tab") return;
      const f = Array.from(box.querySelectorAll('button,a[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')).filter((x) => !x.disabled && x.offsetParent !== null);
      if (!f.length) return;
      const a = f[0], z = f[f.length - 1];
      if (!box.contains(document.activeElement)) { e.preventDefault(); a.focus(); }
      else if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  };
  /** Множина: uk/ru/custom — 3 форми, en — 2. Форми передавати вже перекладеними. → «4 картки» */
  ZG.plural = (n, one, few, many) => {
    n = Math.abs(+n) || 0;
    if (ZG.lang === "en") return n + " " + (n === 1 ? one : many);
    const m10 = n % 10, m100 = n % 100;
    return n + " " + (m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many);
  };
  /** Прибирає HTML-теги цілком («<b>вівторок</b>» → «вівторок»), а решту «<>» — по знаку. */
  ZG.noTags = (s) => String(s == null ? "" : s).replace(/<\/?[a-z][a-z0-9]*(?:\s[^<>]*)?\/?>/gi, "").replace(/[<>]/g, "");
  ZG.cleanText = (s, max, opts) => {
    opts = opts || {};
    s = String(s == null ? "" : s).replace(/[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180E\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u206F\u3164\uFEFF\uFFA0\u0000-\u001F]/g, "");
    s = s.replace(/(?:https?|tg|ftp):\/*\S*|www\.\S+|\bt\.me\S*|[\w.+-]+@[\w.-]+|@\S+|\b[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|ua|me|ru|io|gg|ly|co|tv|app|dev|info|biz|xyz|link|site|online|club|shop|top|cc|to|by|pl)\b\S*/gi, "");
    if (opts.phones !== false) {
      s = s.replace(/\+?\d(?:[\s\-().\u2010-\u2015]*\d){6,}/g, "");
      s = s.replace(/\d{5,}/g, "");
    } else s = s.replace(/\d{9,}/g, "");
    s = ZG.noTags(s).replace(/\s+/g, " ").trim().slice(0, max || 20).trim();
    if (opts.bad !== false && ZG.isBad && ZG.isBad(s)) return "";
    return s;
  };
  ZG.cleanNick = (s) => ZG.cleanText(s, 20);
  ZG.cleanAuthor = (s) => ZG.cleanText(s, 40);
  ZG.cleanTitle = (s) => ZG.cleanText(s, 80, { phones: false, bad: false });
  /** Одноразове прибирання дублікатів у «Моїх іграх» (до 06.12 id рахувався від адреси з пробілами замість «+»):
      нормалізує raw, переносить прогрес на новий id, зливає однакові ігри (лишає ту, де більше прогресу). */
  ZG.libFix = () => {
    if (ZG.store.get("zg2:libfix", 0) >= 1) return;
    const PK = (id) => "zg2:p:" + id;
    const score = (id) => { const p = ZG.store.get(PK(id), null); return p ? Object.keys(p.cards || {}).length * 1000 + (p.sessions || []).length + 1 : 0; };
    const move = (from, to) => { if (from === to) return; const p = ZG.store.get(PK(from), null); if (!p) return; if (score(from) > score(to)) ZG.store.set(PK(to), p); ZG.store.del(PK(from)); };
    const out = [], byKey = {};
    (ZG.store.get("zg2:lib", []) || []).forEach((x) => {
      if (!x || !x.raw) return;
      const raw = String(x.raw).replace(/ /g, "+"), g = ZG.dec(raw);
      if (!g || !Array.isArray(g.p)) return;
      const id = ZG.hash(raw); move(x.id, id);
      const key = JSON.stringify([g.t || "", g.p, g.e || []]);
      const prev = byKey[key];
      if (!prev) { byKey[key] = { id, raw, t: x.t, ts: x.ts || 0 }; out.push(byKey[key]); }
      else { move(id, prev.id); prev.ts = Math.max(prev.ts, x.ts || 0); }
    });
    ZG.store.set("zg2:lib", out.sort((a, b) => b.ts - a.ts));
    ZG.store.set("zg2:libfix", 1);
  };
  ZG.library = {
    list: () => { ZG.libFix(); return ZG.store.get("zg2:lib", []); },
    /** Додає/оновлює гру в бібліотеці пристрою: {id, raw, t, ts} */
    add(game) {
      const all = ZG.library.list(), old = all.find((x) => x.id === game.id), l = all.filter((x) => x.id !== game.id);
      const e = { id: game.id, raw: game.raw || ZG.enc(game), t: game.t, ts: ZG.now() };
      /* from:"parent" — гра отримана від батьків за посиланням (блок «Завдання від батьків»); ставиться один раз і зберігається */
      if (game.from === "parent" || (old && old.from === "parent")) e.from = "parent";
      /* приватна колода: зашифроване посилання (pg) і, на пристрої репетитора, код (pk) — щоб ділитися лише закритою версією */
      const pg = game.tok || game.pg || (old && old.pg), pk = game.pk || (old && old.pk);
      if (pg && ZG.priv && ZG.priv.is(pg)) e.pg = pg;
      if (e.pg && pk) e.pk = String(pk).slice(0, 16);
      l.unshift(e); ZG.store.set("zg2:lib", l.slice(0, 60));
    },
    touch(gid) { const l = ZG.library.list(); const x = l.find((y) => y.id === gid); if (x) { x.ts = ZG.now(); ZG.store.set("zg2:lib", l.sort((a, b) => b.ts - a.ts)); } },
  };

  /* ---------- звіт учня (код для вчителя/батьків) ----------
     REPORT = { v:1, gid, t:назва гри, n:нік, ag, cc, ts, rating, league, master, total, runaways,
                s:{right,total,best} остання сесія, sim:{pred, real, ex} останній симулятор, badges:[ids], wrong:[["питання","відповідь"],...до 8] }
     Код у повідомленні: «ZG1:<enc>» — вчитель вставляє на своїй сторінці. */
  ZG.report = {
    make(game, p, extra) {
      const s = ZG.progress.summary(game, p), last = p.sessions[p.sessions.length - 1] || {}, sim = p.sims[p.sims.length - 1];
      return Object.assign({ v: 1, gid: game.id, t: game.t, n: p.nick || "Гравець", ag: game.ag, cc: game.cc, ts: ZG.now(),
        rating: s.rating, league: s.league.name, master: s.master, kn: s.known, total: s.total, runaways: s.runaways, mp: Math.round(s.masteryPct * 100),
        s: { right: last.right || 0, total: last.total || 0 }, sim: sim ? { pred: sim.pred, real: sim.real, ex: sim.ex } : null,
        badges: Object.keys(p.badges) }, p.t0 ? { t0: p.t0 } : {}, extra || {});
    },
    code: (rep) => "ZG1:" + ZG.enc(rep),
    /** Посилання на звіт (06.12): учитель відкриває — звіт сам додається в кабінет. Замість довгого коду в повідомленні. */
    link: (rep) => ZG.link({ rep: ZG.enc(rep) }),
    /** Витягує всі звіти з довільного вставленого тексту (код ZG1:… або посилання з rep=…) */
    parseAll(text) {
      const out = [];
      for (const m of String(text).matchAll(/(?:ZG1:|[?&]rep=)([A-Za-z0-9+\-$_]+)/g)) { const r = ZG.dec(m[1]); if (r && r.v === 1) out.push(r); }
      return out;
    },
    /** Розгортає короткі посилання zgraya.org/?s=… у вставленому тексті (щоб знайти в них rep=/ack=). */
    async expandText(text) {
      text = String(text || "");
      const ids = [...new Set([...text.matchAll(/[?&]s=([0-9A-Za-z]+)/g)].map((m) => m[1]))].slice(0, 60);
      if (!ids.length || !ZG.API) return text;
      const got = await Promise.all(ids.map((id) => fetch(ZG.API + "/api/s/" + encodeURIComponent(id)).then((r) => (r.ok ? r.json() : null)).then((d) => (d && typeof d.q === "string" ? "?" + d.q : "")).catch(() => "")));
      return text + "\n" + got.filter(Boolean).join("\n");
    },
  };

  /* ---------- Telegram, вібро, шеринг ---------- */
  const T = window.Telegram && window.Telegram.WebApp;
  ZG.tg = T && T.initData !== undefined && T.platform && T.platform !== "unknown" ? T : null;
  if (ZG.tg) { try { ZG.tg.ready(); ZG.tg.expand(); } catch (e) {} }
  ZG.haptic = (type) => { try { if (ZG.tg) ZG.tg.HapticFeedback.notificationOccurred(type); else if (navigator.vibrate) navigator.vibrate(type === "error" ? [30, 40, 30] : 15); } catch (e) {} };
  ZG.toast = (text, bad) => {
    let el = ZG.$("#zg-toast");
    if (!el) { el = document.createElement("div"); el.id = "zg-toast"; el.setAttribute("aria-live", "polite"); document.body.appendChild(el); }
    el.textContent = text; el.style.animationDuration = Math.min(7, Math.max(2.2, String(text).length * 0.055)).toFixed(1) + "s"; /* довге повідомлення треба встигнути прочитати */
    el.className = bad ? "bad" : ""; void el.offsetWidth; el.className = (bad ? "bad " : "") + "go";
    /* коли рух вимкнено в системі, анімації немає — прибираємо самі (26.12) */
    clearTimeout(toastT); toastT = setTimeout(ZG.toastOff, parseFloat(el.style.animationDuration) * 1000);
  };
  let toastT = 0;
  ZG.toastOff = () => { const el = ZG.$("#zg-toast"); if (el) el.className = ""; };
  ZG.copy = (text) => {
    const done = () => ZG.toast(ZG.t("Скопійовано — встав у чат"));
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
    function fallback() { const a = document.createElement("textarea"); a.value = text; a.style.position = "fixed"; a.style.opacity = "0"; document.body.appendChild(a); a.select(); try { document.execCommand("copy"); done(); } catch (e) { ZG.toast(ZG.t("Не вдалося скопіювати"), true); } a.remove(); }
  };
  /** Поділитися: Telegram Mini App → нативне меню телефону → копіювання. files — масив File (картинка), необов'язково. */
  ZG.share = async (text, url, files) => {
    /* коротке посилання ще не готове (натиснули одразу) — чекаємо до 0,8 с (щоб не втратити дозвіл браузера на «Поділитися»), інакше ділимося довгим */
    if (url && ZG.shortable(url) && ZG.shortNow(url) === url) {
      try { url = await Promise.race([ZG.short(url), new Promise((r) => setTimeout(() => r(url), 800))]); } catch (e) {}
    }
    url = ZG.shortNow(url);
    if (ZG.tg && !files) { try { ZG.tg.openTelegramLink("https://t.me/share/url?url=" + encodeURIComponent(url || ZG.base) + "&text=" + encodeURIComponent(text)); return; } catch (e) {} }
    if (navigator.share) {
      const data = { text, url };
      if (files && navigator.canShare && navigator.canShare({ files })) data.files = files;
      try { await navigator.share(data); return; } catch (e) { if (e && e.name === "AbortError") return; }
    }
    ZG.copy(text + (url ? "\n" + url : ""));
  };
  /** HTML кнопок обміну; після вставки викликати ZG.bindShare(id, text, url). */
  ZG.shareButtons = (id, text, url, opts) => {
    const full = text + (url ? "\n" + url : ""), o = opts || {};
    return `<div class="zg-share" id="${id}">
      <button class="btn" data-sh="any">${ZG.esc(o.main || ZG.t("Поділитися"))}</button>
      <a class="btn ghost" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(full)}">WhatsApp</a>
      ${o.noTelegram ? "" : `<a class="btn ghost" target="_blank" rel="noopener" href="https://t.me/share/url?url=${encodeURIComponent(url || ZG.base)}&text=${encodeURIComponent(text)}">Telegram</a>`}
      <a class="btn ghost" href="viber://forward?text=${encodeURIComponent(full)}">Viber</a>
      <button class="btn ghost" data-sh="copy">${ZG.esc(ZG.t("Копіювати"))}</button></div>`;
  };
  ZG.bindShare = (id, text, url) => {
    const b = document.getElementById(id); if (!b) return;
    let u = ZG.shortNow(url);
    const hrefs = () => {
      const full = text + (u ? "\n" + u : "");
      ZG.$$("a.btn", b).forEach((a) => {
        const h = a.getAttribute("href") || "";
        if (h.indexOf("https://wa.me/") === 0) a.href = "https://wa.me/?text=" + encodeURIComponent(full);
        else if (h.indexOf("https://t.me/share/") === 0) a.href = "https://t.me/share/url?url=" + encodeURIComponent(u || ZG.base) + "&text=" + encodeURIComponent(text);
        else if (h.indexOf("viber://") === 0) a.href = "viber://forward?text=" + encodeURIComponent(full);
      });
    };
    hrefs();
    if (ZG.shortable(url) && u === url) ZG.short(url).then((s) => { if (s !== u && document.body.contains(b)) { u = s; hrefs(); } });
    b.querySelector("[data-sh=any]").onclick = () => ZG.share(text, u);
    b.querySelector("[data-sh=copy]").onclick = async () => {
      if (u && ZG.shortable(u)) { try { u = await Promise.race([ZG.short(u), new Promise((r) => setTimeout(() => r(u), 800))]); hrefs(); } catch (e) {} }
      ZG.copy(text + (u ? "\n" + u : ""));
    };
  };
  ZG.qr = (url, cell) => { try { const q = qrcode(0, "L"); q.addData(url); q.make(); return q.createDataURL(cell || 4, 2); } catch (e) { return ""; } };

  /* ---------- оформлення ---------- */
  /** Теми: arena (за замовч. 12+), space, field, kids (до 12). Встановлює data-theme на <body>. */
  /* Топ-10 ігрових стилів (власні жанрові теми, без чужих назв, логотипів і персонажів) + базові. */
  ZG.THEMES = { arena: "Неон-арена", blocks: "Кубічний світ", royale: "Королівська битва", brawl: "Мультяшний бій", racing: "Гонки",
    pixel: "Ретро-аркада", fantasy: "Фентезі-RPG", anime: "Аніме", cyber: "Кіберпанк", field: "Стадіон", dos: "Термінал (DOS)", space: "Космос", kids: "Яскрава",
    forest: "Казковий ліс", ocean: "Підводний світ", dino: "Динозаври", candy: "Цукерковий світ" };
  /** Мультяшні світи для малечі (власні, без чужих персонажів). */
  ZG.TOONS = ["forest", "ocean", "dino", "candy"];
  ZG.TOP10 = ["arena", "blocks", "royale", "brawl", "racing", "pixel", "fantasy", "anime", "cyber", "field", "dos"];
  ZG.FREE_THEMES = ["arena", "blocks", "field", "dos", "space", "kids", "forest", "ocean", "dino", "candy"];
  ZG.themeAllowed = (t) => ZG.FREE_THEMES.includes(t) || (ZG.pro && ZG.pro.can("themes"));
  /** Скін із «Про себе» — для всіх службових сторінок (конкурси, кабінет, умови тощо), 12.12. Не вибрано — «Неон-арена» для будь-якого віку (рішення власника 25.12). */
  ZG.myTheme = () => { const t = ZG.profile.get().theme; return t && ZG.THEMES[t] && ZG.themeAllowed(t) ? t : "arena"; };
  ZG.setTheme = (t) => { document.body.dataset.theme = ZG.THEMES[t] ? t : "arena"; };
  /** Обраний гравцем стиль (профіль) > стиль гри > за віком. */
  ZG.themeFor = (game) => { const mine = ZG.profile.get().theme; if (mine && ZG.THEMES[mine] && ZG.themeAllowed(mine)) return mine; return (game && game.th) || (game && game.ag === "k" ? "forest" : game && game.ag === "p" ? "kids" : "arena"); };
  /** Pro-стиль, до якого доторкнулися: пам'ятаємо добу (вхід Google перезавантажує сторінку) і вмикаємо самі, щойно відкрито Pro (28.12). */
  ZG.wantTheme = {
    set(k) { ZG.store.set("zg2:want", { t: k, at: ZG.now() }); },
    get() { const w = ZG.store.get("zg2:want", null); return w && ZG.THEMES[w.t] && Math.abs(ZG.now() - w.at) < ZG.DAY ? w.t : ""; },
    clear() { if (ZG.store.get("zg2:want", null)) ZG.store.set("zg2:want", null); },
  };
  document.addEventListener("zg:pro", () => {
    const k = ZG.wantTheme.get(); if (!k || !ZG.themeAllowed(k)) return;
    ZG.wantTheme.clear(); ZG.profile.set({ theme: k }); ZG.setTheme(k);
    setTimeout(() => ZG.toast(ZG.t("Стиль «{0}» увімкнено", ZG.t(ZG.THEMES[k]))), 1800);
  });
  /** Готовий вибір стилю: ZG.themePicker(el, onChange, def); def — стиль, позначений, поки гравець не вибрав свій. Заблоковані Pro-стилі показують замок: дотик веде туди, куди скаже onLock(k) (анкета й конструктор — на «Тарифи», 28.12), а без нього — ZG.paywall(el,"themes"). */
  ZG.themePicker = (el, onChange, def, onLock) => {
    const cur = ZG.profile.get().theme || def || "";
    const young = /^(k|p)$/.test(ZG.profile.get().age || ""), order = young ? ZG.TOONS.concat(["kids"], ZG.TOP10, ["space"]) : ZG.TOP10.concat(["space", "kids"], ZG.TOONS);
    el.innerHTML = `<div class="theme-pick">${order.map((k) => `<button data-t="${k}" aria-pressed="${cur === k}"><span class="sw sw-${k}"></span><b>${ZG.esc(ZG.t(ZG.THEMES[k]))}</b>${ZG.themeAllowed(k) ? "" : '<span class="lock">Pro</span>'}</button>`).join("")}</div><div class="theme-pay"></div>`;
    ZG.$$("[data-t]", el).forEach((b) => (b.onclick = () => {
      const k = b.dataset.t;
      const apply = () => { ZG.wantTheme.clear(); ZG.profile.set({ theme: k }); ZG.setTheme(k); if (onChange) onChange(k); };
      /* Pro-стиль: після «Спробувати 14 днів» / коду — одразу вмикаємо саме обраний стиль (баг 05.12: повертало первісний) */
      if (!ZG.themeAllowed(k)) {
        ZG.wantTheme.set(k);
        if (onLock) { onLock(k); return; }
        const box = ZG.$(".theme-pay", el);
        if (ZG.paywall) { ZG.paywall(box, "themes", null, () => { apply(); ZG.themePicker(el, onChange, def); }); box.scrollIntoView({ block: "nearest", behavior: "smooth" }); } /* пояснення під сіткою стилів було поза екраном (28.12) */
        return;
      }
      apply();
      ZG.$$("[data-t]", el).forEach((x) => x.setAttribute("aria-pressed", x === b));
    }));
  };
  /** Кольори поточної теми (для canvas-карток). */
  ZG.themeColors = () => { const cs = getComputedStyle(document.body); const v = (n) => cs.getPropertyValue(n).trim(); return { bg: v("--bg"), bg2: v("--bg2"), panel: v("--panel"), ink: v("--ink"), mute: v("--mute"), accent: v("--accent"), accent2: v("--accent2"), display: v("--display") }; };
  /** Великий банер посеред екрана (досягнення, ранг). */
  ZG.banner = (title, sub) => {
    let el = ZG.$("#zg-banner");
    if (!el) { el = document.createElement("div"); el.id = "zg-banner"; el.innerHTML = "<b></b><small></small>"; document.body.appendChild(el); }
    el.querySelector("b").textContent = title; el.querySelector("small").textContent = sub || "";
    el.className = ""; void el.offsetWidth; el.className = "go";
  };
  /** Чи доторкався користувач (iOS не відкриває клавіатуру без жесту). */
  ZG.touched = false;
  document.addEventListener("pointerdown", () => { ZG.touched = true; }, { once: true, capture: true });

  /* ---------- підписка (бізнес-модель) ----------
     Free: створення ігор, тренування, рівні майстерності, виклик другу, картки досягнень.
     Pro (родина): симулятор контрольної + порівняння з реальною оцінкою + реванш,
       бос і спідран-ліги, персональна шпаргалка, усі теми. Пробний період 14 днів.
     20.12.2026 (рішення власника): тарифи «Вчитель Pro», «до 4 дітей» і «щотижневий звіт» прибрано —
       ми не замінюємо школу; кабінет репетитора (групи, ДЗ, приватні колоди) безкоштовний. Pro для дитини відкривають батьки.
     ВАЖЛИВО: без сервера оплату неможливо перевірити надійно. PAY_LINKS заповнює власник
     (Stripe Payment Link для ЄС, monobank/LiqPay для UA). Кодів Pro немає (рішення власника 27.12.2026):
     Pro відкриває дорослий після входу, а пристрій дитини під'єднують 6 цифрами або QR від батьків. */
  ZG.PLANS = {
    family: { name: "Родина Pro", priceUA: "79 грн/міс", priceEU: "€3,99/міс", yearUA: "690 грн/рік", yearEU: "€34/рік", trialDays: 14,
      perks: ["Симулятор контрольної з прогнозом оцінки", "Порівняння з реальною оцінкою і реванш", "Боси і спідран", "Персональна шпаргалка з твоїми помилками"] },
  };
  ZG.PAY_LINKS = { UA: "", EU: "" };           // ← вставити посилання на оплату
  ZG.PRO_FEATURES = ["sim", "boss", "speed", "themes", "sheetpro", "sync"];
  /* 20.12.2026: Pro рахує сервер (worker-auth.js). Пробний період — лише через сервер:
     дорослий входить (Google/Telegram), пристрій дитини приєднується до дорослого кодом/QR.
     Браузер зберігає підписаний квиток у zg2:acct {t, st:{k,r,pu,te,tu,plan,x}, at}; підробити його не можна,
     а AI-ліміти worker перевіряє саме за квитком. Старий локальний запис zg2:pro (тріал і коди до 20.12)
     ще діє до LEGACY_END, щоб не обірвати Pro тестувальникам спринту. */
  const LEGACY_END = Date.parse("2027-03-31T23:59:59Z");
  /* Пробний Pro — один раз (рішення власника 29.12.2026). Локальний пробний до 20.12 закінчується не пізніше 03.01.2027, скільки б
     не переписували zg2:pro; oldTrial() повідомляє серверу, що пробний тут уже був. pnow — час, не раніший за час сервера з останнього
     квитка (x = час видачі + 7 днів): переведений назад годинник пробного не подовжує. */
  const OLD_TRIAL_END = Date.parse("2027-01-03T23:59:59Z");
  const oldTrial = () => { const l = ZG.store.get("zg2:pro", null); return !!(l && l.trialStart); };
  const pnow = () => Math.max(ZG.now(), (+srv().x || 0) - 7 * ZG.DAY);
  const srv = () => { const a = ZG.store.get("zg2:acct", null); return (a && a.st) || {}; };
  const legacy = () => {
    const l = ZG.store.get("zg2:pro", null), now = ZG.now();
    if (!l || now > LEGACY_END) return { until: 0, te: 0 };
    return { until: Math.min(+l.until || 0, LEGACY_END), te: l.trialStart ? Math.min(+l.trialStart + 14 * ZG.DAY, OLD_TRIAL_END) : 0, plan: l.plan || "", codes: l.codes || [] };
  };
  const proApi = async (path, body, auth) => {
    if (!ZG.API || !navigator.onLine) return { error: "offline" };
    try {
      const h = { "content-type": "application/json" }, t = auth ? ZG.pro.ticket() : "";
      if (t) h.authorization = "Bearer " + t;
      const r = await fetch(ZG.API + path, body === undefined ? { headers: h, cache: "no-store" } : { method: "POST", headers: h, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ticket) ZG.pro.save(j);
      if (r.status === 401 && auth && t && j.error !== "denied") ZG.pro.signOut();
      return r.ok ? j : Object.assign({ error: "server" }, j, { status: r.status });
    } catch (e) { return { error: "offline" }; }
  };
  /** Пристрій уже під'єднано до іншого дорослого — питаємо згоду тут, на самому пристрої (рішення власника 26.12). → Promise<boolean> */
  const askMove = () => new Promise((done) => {
    const back = document.activeElement, ov = document.createElement("div"); ov.className = "fb-ov"; ov.id = "zg-move";
    ov.innerHTML = `<div class="panel fb-box crs-box" role="dialog" aria-modal="true" aria-labelledby="mv-h" aria-describedby="mv-d">
      <h2 id="mv-h">${ZG.esc(ZG.t("Під'єднати до іншого дорослого?"))}</h2>
      <p id="mv-d">${ZG.esc(ZG.t("Цей пристрій уже під'єднано до дорослого. Якщо погодитися, він від'єднається від попереднього дорослого, і Pro працюватиме лише від нового. Ігри й прогрес лишаться."))}</p>
      <p class="mute">${ZG.esc(ZG.t("Не знаєш, чий це код? Залиш як є і спитай у батьків."))}</p>
      <div class="fb-act"><button type="button" class="btn ghost" data-mv="1">${ZG.esc(ZG.t("Так, під'єднати"))}</button><button type="button" class="btn" data-mv="0">${ZG.esc(ZG.t("Залишити як є"))}</button></div></div>`;
    document.body.appendChild(ov);
    const bs = [...ov.querySelectorAll("[data-mv]")];
    const end = (v) => { document.removeEventListener("keydown", key, true); ov.remove(); try { back && back.focus(); } catch (e) {} done(v); };
    const key = (e) => { if (e.key === "Escape") { e.preventDefault(); end(false); } else if (e.key === "Tab") { e.preventDefault(); bs[(bs.indexOf(document.activeElement) + 1) % 2].focus(); } };
    bs.forEach((x) => (x.onclick = () => end(x.dataset.mv === "1")));
    document.addEventListener("keydown", key, true);
    setTimeout(() => bs[1].focus(), 30);
  });
  ZG.pro = {
    /** Сумісний зі старим кодом вигляд стану: {trialStart, until, plan, codes}. */
    state() {
      const s = srv(), l = legacy(), te = Math.max(s.te || 0, l.te);
      return { trialStart: te ? te - ZG.PLANS.family.trialDays * ZG.DAY : 0, until: Math.max(s.pu || 0, l.until), plan: s.plan || l.plan || "", codes: l.codes || [] };
    },
    isPro() { const s = ZG.pro.state(), now = pnow(); return !!(s.until > now || (s.trialStart && now - s.trialStart < ZG.PLANS.family.trialDays * ZG.DAY)); },
    trialLeft() {
      const s = ZG.pro.state();
      if (!s.trialStart) return ZG.pro.trialUsed() ? 0 : null;
      return Math.max(0, Math.ceil((s.trialStart + ZG.PLANS.family.trialDays * ZG.DAY - pnow()) / ZG.DAY));
    },
    /** Хто цей пристрій для сервера: "adult" (дорослий увійшов), "kid" (приєднано до дорослого), "dev" (код без входу) або "". */
    who: () => srv().k || "",
    role: () => srv().r || "",
    trialUsed: () => !!srv().tu || oldTrial(),
    /** Додати до запиту позначку «тут уже був старий пробний», якщо він був. */
    withOld: (o) => (oldTrial() ? Object.assign({ old: true }, o) : o),
    ticket: () => { const a = ZG.store.get("zg2:acct", null); return (a && a.t) || ""; },
    authHeader: () => { const t = ZG.pro.ticket(); return t ? { authorization: "Bearer " + t } : {}; },
    save(j) { ZG.store.set("zg2:acct", { t: j.ticket, st: j.st || {}, at: ZG.now() }); try { document.dispatchEvent(new CustomEvent("zg:pro")); } catch (e) {} },
    signOut(quiet) { ZG.store.del ? ZG.store.del("zg2:acct") : ZG.store.set("zg2:acct", null); if (!quiet) try { document.dispatchEvent(new CustomEvent("zg:pro")); } catch (e) {} },
    /** Ідентифікатор пристрою (той самий, що для лімітів «фото → гра»). */
    did() {
      let d = ZG.store.get("zg2:dev", "");
      if (!/^[A-Za-z0-9]{8,40}$/.test(d)) {
        const a = new Uint8Array(12); crypto.getRandomValues(a);
        d = [...a].map((b) => "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"[b % 62]).join("");
        ZG.store.set("zg2:dev", d);
      }
      return d;
    },
    api: proApi,
    config: () => (ZG.pro._cfg = ZG.pro._cfg || proApi("/api/auth/config").then((j) => { if (j && !j.error) return j; ZG.pro._cfg = null; return null; })), /* невдалу відповідь не запам'ятовуємо: наступна спроба питає сервер знову */
    /** Оновити квиток (не частіше ніж раз на 6 год або коли прострочений). Пристрій дитини — щоразу, як відкрили сайт,
        і коли повернулися на вкладку (не частіше ніж раз на хвилину): якщо батьки його від'єднали, Pro вимикається одразу, а не через 6 год (23.12). */
    async refresh(force) {
      const a = ZG.store.get("zg2:acct", null);
      if (!a || !a.t) return;
      if (!force && Math.abs(ZG.now() - (a.at || 0)) < (a.st && a.st.k === "kid" ? 6e4 : 6 * 36e5) && (a.st && a.st.x) > ZG.now()) return;
      await proApi("/api/auth/me", {}, true);
    },
    /** Вхід дорослого: prov "google" | "telegram", data — {cred} або {widget}/{init}; role — parent | tutor | student. */
    signIn: (prov, data, role) => proApi("/api/auth/" + prov, ZG.pro.withOld(Object.assign({ did: ZG.pro.did(), role, adult: true }, data))),
    /** Пробний період: лише для дорослого, який увійшов; один раз на обліковий запис і на пристрій. → {ok}|{error:"login"} */
    async startTrial() {
      if (ZG.pro.who() !== "adult") return { error: "login" };
      return proApi("/api/pro/trial", ZG.pro.withOld({}), true);
    },
    /** 6 цифр від батьків: під'єднує цей пристрій до дорослого. → {ok, st}|{error} */
    async join(code) {
      const c = String(code || "").replace(/\s+/g, "");
      if (!/^\d{6}$/.test(c)) return { error: "code" };
      const send = (o) => proApi("/api/pro/redeem", ZG.pro.withOld(Object.assign({ code: c, did: ZG.pro.did() }, o)), true); /* нік лишається на пристрої, як обіцяє політика (23.12) */
      const r = await send();
      if (r && r.error === "linked") return (await askMove()) ? send({ move: true }) : { error: "kept" };
      return r;
    },
    familyCode: () => proApi("/api/family/code", {}, true),
    family: () => proApi("/api/family", undefined, true),
    familyRemove: (id) => proApi("/api/family/remove", { id }, true),
    /** Посилання для пристрою дитини: ?join=123456 */
    joinLink: (code) => ZG.base + "?join=" + encodeURIComponent(code),
    can: (feature) => !ZG.PRO_FEATURES.includes(feature) || ZG.pro.isPro(),
    /** Що показати після коду від батьків: без Pro він лише приєднує пристрій, тож «Pro увімкнено» не обіцяємо (26.12). → [заголовок, пояснення] */
    okText(st) {
      if (!ZG.pro.isPro()) return [ZG.t("Пристрій під'єднано до батьків"), ZG.pro.kidOffText()];
      return [ZG.t("Pro від батьків увімкнено!"), st && st.until > ZG.now() ? ZG.t("Дякуємо, що ти з нами. Доступ до {0}", new Date(st.until).toLocaleDateString()) : ""];
    },
    /** Чому на під'єднаному пристрої дитини немає Pro: пробний тут уже був або батьки ще не ввімкнули Pro. */
    kidOffText: () => (ZG.pro.trialUsed() ? ZG.t("Пробний період на цьому пристрої вже використано.") : ZG.t("Pro запрацює тут, щойно його ввімкнуть батьки.")),
    /** Пристрій дитини: цін і оплати не показуємо. Пристрій без анкети (батьки відкрили QR) — не дитина. */
    isChild() {
      const w = ZG.pro.who(); if (w === "adult") return false; if (w === "kid") return true;
      const p = ZG.profile.get(); if (ZG.isAdultRole()) return false;
      return p.role === "student" || !!p.age;
    },
    /** Зрозумілий текст помилки сервера Pro. */
    errText(r) {
      const e = (r && r.error) || "";
      return ({ offline: ZG.t("Немає зв'язку з сервером. Спробуй ще раз, коли з'явиться інтернет."),
        code: ZG.t("Код не підходить. Перевір 6 цифр або попроси батьків показати новий код."), family_full: ZG.t("До цього дорослого вже під'єднано максимум пристроїв."),
        adult_device: ZG.t("Цей пристрій належить дорослому. Код для дитини введіть на її телефоні."), login: ZG.t("Спершу увійдіть як дорослий."),
        kept: ZG.t("Нічого не змінилося: пристрій лишився під'єднаним до попереднього дорослого."),
        tries: ZG.t("Забагато спроб. Спробуй ще раз через {0} хв.", (r && r.wait) || 15),
        denied: ZG.t("Вхід не підтверджено. Спробуйте ще раз."), "auth not configured": ZG.t("Вхід ще не налаштовано на сервері.") })[e] || ZG.t("Щось пішло не так. Спробуй ще раз.");
    },
    payLink: (cc) => (cc === "UA" ? ZG.PAY_LINKS.UA : ZG.PAY_LINKS.EU) || "",
    price: (cc, plan) => { const p = ZG.PLANS[plan || "family"]; return cc === "UA" ? p.priceUA : p.priceEU; },
  };

  /* ---------- маршрутизація ----------
     Модулі реєструють сторінки: ZG.route('play', fn), 'card', 'teacher', 'home', 'create'. */
  ZG.routes = {};
  ZG.route = (name, fn) => { ZG.routes[name] = fn; };
  /* 20.12.2026 (рішення власника): батьки, репетитори й дорослі учні (вік «Дорослі») без входу бачать лише
     налаштування («Про себе»), «Як це працює», умови й пробні ігри (приклади). Решта — після входу Google або Telegram. */
  ZG.isAdultRole = () => { const p = ZG.profile.get(); return ["parent", "tutor", "teacher"].indexOf(p.role) >= 0 || p.age === "a"; };
  ZG.needSignIn = () => ZG.isAdultRole() && !(ZG.pro && ZG.pro.who && ZG.pro.who() === "adult");
  ZG.isSampleGame = (id) => !!(id && ZG.creator && ZG.creator.sampleIds && ZG.creator.sampleIds().indexOf(id) >= 0);
  ZG.gateOpen = (name) => {
    if (["home", "legal", "pro", "signin"].indexOf(name) >= 0) return true;
    if (name === "play" || name === "sheet") { const g = ZG.loadGame(); return !!(g && ZG.isSampleGame(g.id)); }
    return false;
  };
  ZG.go = (name, arg) => {
    if (ZG.routes.signin && ZG.needSignIn() && !ZG.gateOpen(name)) { arg = { to: name, arg }; name = "signin"; }
    ZG.lastRoute = ZG.curRoute; ZG.curRoute = name;
    if (ZG.hush) ZG.hush(); const fn = ZG.routes[name]; if (fn) { window.scrollTo(0, 0); fn(arg); } else ZG.$("#app").innerHTML = `<div class="panel">${ZG.esc(ZG.t("Розділ «{0}» ще не готовий.", name))}</div>`; };
  /* Навігація «Назад»: внутрішній перехід за хешем позначаємо, щоб «← Назад» і кнопка «Назад» телефона
     поверталися на попередній екран Зграї, а не виходили з сайту. */
  window.addEventListener("hashchange", () => {
    if (location.hash) { try { if (!history.state) history.replaceState({ zgh: 1 }, "", location.href); } catch (e) {} }
    else if (ZG.params.get("g") && ["pro", "legal"].indexOf(ZG.curRoute) >= 0) ZG.go(ZG.params.get("sheet") && ZG.routes.sheet ? "sheet" : "play");
  });
  ZG.back = (fallback) => { if (history.state && history.state.zgh) history.back(); else if (fallback) fallback(); };
  /** Вийти з розділу (Тарифи, Умови): туди, звідки прийшли; якщо відкрили напряму — у гру або на головну. */
  ZG.leaveSection = () => ZG.back(() => { try { history.replaceState(null, "", ZG.base + location.search); } catch (e) {} ZG.go(ZG.params.get("g") ? (ZG.params.get("sheet") && ZG.routes.sheet ? "sheet" : "play") : "home"); });
  ZG.start = () => {
    if (ZG.params.get("s")) {
      if (!ZG.API) { location.replace("https://dulcet-biscochitos-5dec8d.netlify.app/" + location.search + location.hash); return; }
      ZG.$("#app").innerHTML = `<div class="panel"><p class="mute">${ZG.esc(ZG.t("Відкриваю посилання…"))}</p></div>`;
      ZG.expandShort().then((ok) => {
        if (ok === true) return ZG.start();
        if (ok === "net") {
          ZG.$("#app").innerHTML = `<div class="panel"><h2>${ZG.esc(ZG.t("Немає зв'язку"))}</h2><p class="mute">${ZG.esc(ZG.t("Посилання не завантажилося. Перевір інтернет і спробуй ще раз."))}</p><div class="row"><button type="button" class="btn" id="zg-retry">${ZG.esc(ZG.t("Спробувати ще раз"))}</button><a class="btn ghost" href="./">${ZG.esc(ZG.t("На головну"))}</a></div></div>`;
          ZG.$("#zg-retry").onclick = () => ZG.start();
          return;
        }
        /* 20.12.2026 (рішення власника): усі короткі посилання до цієї дати перенесено в архів (links_arch_20261220),
           старий сервер Netlify більше не використовуємо — показуємо, що посилання застаріло */
        ZG.$("#app").innerHTML = `<div class="panel"><h2>${ZG.esc(ZG.t("Посилання не відкрилося"))}</h2><p class="mute">${ZG.esc(ZG.t("Можливо, це старе посилання: їх перенесено в архів. Попроси надіслати нове посилання."))}</p><a class="btn" href="./">${ZG.esc(ZG.t("На головну"))}</a></div>`;
      });
      return;
    }
    const P = ZG.params;
    ZG.pro.refresh(ZG.pro.who() === "kid");
    document.addEventListener("visibilitychange", () => { if (!document.hidden && ZG.pro.who() === "kid") ZG.pro.refresh(); });
    if (P.get("gc") || P.get("gce")) {
      /* повернення з входу Google на телефоні (ux_mode redirect, 20.12): сервер віддав одноразовий код, міняємо його на квиток */
      const gc = P.get("gc"), err = P.get("gce");
      let pend = null; try { pend = JSON.parse(sessionStorage.getItem("zg:gpend") || "null"); sessionStorage.removeItem("zg:gpend"); } catch (e) {}
      /* куди йшов дорослий до входу: сторінка входу лишає адресу розділу чи посилання (гра, картка, звіт) */
      const q0 = pend && typeof pend.q === "string" && pend.q.length < 8000 ? pend.q.replace(/[?&](gc|gce)=[^&]*/g, "") : "";
      const h0 = pend && /^#[a-z]+$/.test(pend.h || "") && pend.h !== "#pro" ? pend.h : "";
      const back = q0 || h0 ? (q0 ? "?" + q0.replace(/^[?&]+/, "") : "") + h0 : "#pro";
      try { history.replaceState(null, "", ZG.base + back); } catch (e) {}
      try { sessionStorage.setItem("zg:acct-focus", "1"); } catch (e) {}
      const done = (r) => { if (r && r.ok) { ZG.haptic && ZG.haptic("success"); if (back !== "#pro") { location.replace(ZG.base + back); return; } setTimeout(() => ZG.toast(ZG.t("Ви увійшли")), 400); } else setTimeout(() => ZG.toast(ZG.pro.errText(r || { error: "denied" }), true), 400); };
      if (err || !gc) done({ error: "denied" });
      else if (!pend || !pend.a || !pend.n) done({ error: "adult" });
      else ZG.pro.signIn("google", { gc, nonce: pend.n }, pend.r || "parent").then(done);
      if (!location.hash || location.hash === "#pro") setTimeout(() => ZG.go("pro"), 0);
    }
    if (P.get("pro") && !P.get("g")) { try { history.replaceState(null, "", ZG.base + location.hash); } catch (e) {} } /* старі посилання з кодом Pro більше не діють (27.12): просто відкриваємо Зграю */
    if (P.get("join")) {
      /* код батьків для пристрою дитини (?join=) — перевіряє сервер, кожен код один раз */
      try { history.replaceState(null, "", ZG.base + location.hash); } catch (e) {}
      ZG.pro.join(P.get("join")).then((r) => {
        const msg = r && r.ok ? ZG.pro.okText(ZG.pro.state())
          : [r && r.error === "kept" ? ZG.t("Усе як було") : ZG.t("Код не підійшов"), ZG.pro.errText(r)];
        setTimeout(() => ZG.banner(msg[0], msg[1]), 400);
      });
    }
    if (P.get("g")) {
      const goGame = () => ZG.go(P.get("sheet") && ZG.routes.sheet ? "sheet" : "play");
      const gv = String(P.get("g")).replace(/ /g, "+");
      if (ZG.priv && ZG.priv.is(gv) && !ZG.priv.mem[gv]) return ZG.priv.gate(gv, goGame); /* приватна колода: спершу код */
      return goGame();
    }
    if (P.get("card")) return ZG.go("card");
    if ((P.get("rep") || P.get("ack")) && ZG.teacherImport && ZG.needSignIn() && ZG.routes.signin) return ZG.go("signin", { to: "reload" }); /* звіт учня — лише після входу */
    if ((P.get("rep") || P.get("ack")) && ZG.teacherImport) {
      const fx = (k) => String(P.get(k) || "").replace(/ /g, "+"); /* «+» у посиланні браузер читає як пробіл */
      const res = ZG.teacherImport((P.get("rep") ? "ZG1:" + fx("rep") : "") + "\n" + (P.get("ack") ? "ZGP1:" + fx("ack") : ""));
      try { history.replaceState(null, "", ZG.base + "#teacher"); } catch (e) {}
      ZG.go("teacher");
      setTimeout(() => ZG.toast(res.nr + res.na ? ZG.t("Звіт додано в кабінет репетитора") : res.arch ? ZG.t("Це звіт зі старого кабінету — він доданий в архів") : res.dup ? ZG.t("Цей звіт уже є в кабінеті") : ZG.t("Посилання пошкоджене — попросіть надіслати звіт ще раз"), !(res.nr + res.na + res.dup + (res.arch || 0))), 50);
      return;
    }
    if (P.get("teacher") != null || location.hash === "#teacher") return ZG.go("teacher");
    if (location.hash === "#create") return ZG.go("create");
    if (location.hash === "#pro") return ZG.go("pro");
    if (location.hash === "#contests") return ZG.go("contests");
    if (location.hash === "#openlink") return ZG.go("openlink");
    return ZG.go("home");
  };
})();
