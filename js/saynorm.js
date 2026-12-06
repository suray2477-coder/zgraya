/* Зграя — як читати вголос (06.12.2026, рішення власника: «складові в предметах озвучуються в загальноприйнятій формі»).
   ZG.sayNorm(text, lang, opts) → текст для озвучки (на екрані нічого не змінюється).
   Українська шкільна традиція:
   - хімія: H2O → «аш два о», H2SO4 → «аш два ес о чотири», Ca(OH)2 → «кальцій о аш двічі», Fe → «ферум»;
   - математика: x² → «у квадраті», √ → «корінь з», ≤ ≥ ≠ ≈, 3/4 → «три четвертих», π, %, °;
   - одиниці: км/год, м/с, °C, м², см³ …;
   - століття: XIX ст. → «дев'ятнадцяте століття»; скорочення: напр., т. д., т. п.
   opts.sb — предмет гри: для хімії окремий символ (Fe, Na) теж читається назвою. */
(function () {
  const ZG = (window.ZG = window.ZG || {});

  /* символ → як читають у формулах (українська школа) */
  const EL = {
    H: "аш", He: "гелій", Li: "літій", Be: "берилій", B: "бор", C: "це", N: "ен", O: "о", F: "флуор", Ne: "неон",
    Na: "натрій", Mg: "магній", Al: "алюміній", Si: "силіцій", P: "пе", S: "ес", Cl: "хлор", Ar: "аргон",
    K: "калій", Ca: "кальцій", Sc: "скандій", Ti: "титан", V: "ванадій", Cr: "хром", Mn: "манган", Fe: "ферум", Co: "кобальт",
    Ni: "нікол", Cu: "купрум", Zn: "цинк", Ga: "галій", Ge: "германій", As: "арсен", Se: "селен", Br: "бром", Kr: "криптон",
    Rb: "рубідій", Sr: "стронцій", Ag: "аргентум", Cd: "кадмій", Sn: "станум", Sb: "стибій", I: "йод", Xe: "ксенон",
    Cs: "цезій", Ba: "барій", W: "вольфрам", Pt: "платина", Au: "аурум", Hg: "гідраргірум", Pb: "плюмбум", Bi: "бісмут",
    Rn: "радон", Ra: "радій", U: "уран", Mo: "молібден", Pu: "плутоній", Zr: "цирконій", Li2: "",
  };
  delete EL.Li2;
  /* прості речовини з індексом, які можна впізнати без предмета: O2, H2, N2, Cl2 … */
  const GAS = new Set(["H", "O", "N", "Cl", "F", "Br", "I"]);
  /* сполуки без цифр, які впізнаємо й поза хімією */
  const KNOWN = new Set(["NaCl", "KCl", "HCl", "HBr", "HI", "HF", "NaOH", "KOH", "LiOH", "CaO", "MgO", "ZnO", "CuO", "FeO", "FeS", "ZnS", "CuS", "NaF", "KBr", "KI", "AgCl", "AgBr", "NaBr", "BaO", "CaS", "CO", "NO", "SO", "HNO", "NaH", "HgO", "PbO", "MnO"]);

  const ONES = ["нуль", "один", "два", "три", "чотири", "п'ять", "шість", "сім", "вісім", "дев'ять", "десять", "одинадцять", "дванадцять", "тринадцять", "чотирнадцять", "п'ятнадцять", "шістнадцять", "сімнадцять", "вісімнадцять", "дев'ятнадцять", "двадцять"];
  const idx = (n) => (n <= 20 ? ONES[n] : String(n));
  const TIMES = { 2: "двічі", 3: "тричі", 4: "чотири рази", 5: "п'ять разів", 6: "шість разів" };

  const SYM = /[A-Z][a-z]?/y;
  /** Розбирає формулу; null — це не формула. */
  function parseFormula(tok) {
    const out = []; let i = 0, els = 0, digits = false, paren = false;
    while (i < tok.length) {
      const ch = tok[i];
      if (ch === "(") {
        const j = tok.indexOf(")", i); if (j < 0) return null;
        const inner = parseFormula(tok.slice(i + 1, j)); if (!inner) return null;
        let k = j + 1, num = ""; while (k < tok.length && /\d/.test(tok[k])) num += tok[k++];
        out.push(inner.words + (num ? " " + (TIMES[+num] || idx(+num) + " рази") : ""));
        els += inner.els; paren = true; digits = digits || !!num; i = k; continue;
      }
      SYM.lastIndex = i; const m = SYM.exec(tok); if (!m) return null;
      let s = m[0];
      if (!EL[s] && s.length === 2 && EL[s[0]]) s = s[0]; /* «Co» є, але «Oh» — ні: беремо одну літеру */
      if (!EL[s]) return null;
      i += s.length; els++;
      let num = ""; while (i < tok.length && /\d/.test(tok[i])) num += tok[i++];
      out.push(EL[s] + (num ? " " + idx(+num) : "")); if (num) digits = true;
    }
    return { words: out.join(" "), els, digits, paren };
  }
  function chem(text, strong) {
    return text.replace(/(^|[^\p{L}\d])((?:\(?[A-Z][a-z]?\d*\)?\d*){1,12})(?=$|[^\p{L}\d])/gu, (all, pre, tok) => {
      if (!/^[A-Z(]/.test(tok)) return all;
      const f = parseFormula(tok); if (!f) return all;
      const ok = f.paren || (f.els >= 2 && f.digits) || KNOWN.has(tok) || (f.els === 1 && f.digits && GAS.has(tok.replace(/\d+$/, ""))) || (strong && (f.els >= 2 || (f.els === 1 && tok.length === 2) || f.digits));
      return ok ? pre + f.words : all;
    });
  }

  /* дроби: 3/4 → «три четвертих» */
  const NUMF = ["", "одна", "дві", "три", "чотири", "п'ять", "шість", "сім", "вісім", "дев'ять"];
  const DEN1 = ["", "", "друга", "третя", "четверта", "п'ята", "шоста", "сьома", "восьма", "дев'ята", "десята"];
  const DENN = ["", "", "других", "третіх", "четвертих", "п'ятих", "шостих", "сьомих", "восьмих", "дев'ятих", "десятих"];
  const frac = (a, b) => (a === 1 ? "одна " + DEN1[b] : NUMF[a] + " " + DENN[b]);

  /* століття: XIX ст. → «дев'ятнадцяте століття» */
  const ORD = ["", "перше", "друге", "третє", "четверте", "п'яте", "шосте", "сьоме", "восьме", "дев'яте", "десяте", "одинадцяте", "дванадцяте", "тринадцяте", "чотирнадцяте", "п'ятнадцяте", "шістнадцяте", "сімнадцяте", "вісімнадцяте", "дев'ятнадцяте", "двадцяте", "двадцять перше"];
  const ROM = { I: 1, V: 5, X: 10, L: 50 };
  const roman = (s) => { let n = 0; for (let i = 0; i < s.length; i++) { const v = ROM[s[i]], w = ROM[s[i + 1]] || 0; n += v < w ? -v : v; } return n; };

  /* наголоси з Вікіпедії (js/wiki.js): «залізо» → «залі́зо»; великої літери не губимо */
  function stressWords(t) {
    if (!ZG.wiki || !ZG.wiki.stressOf) return t;
    return t.replace(/[\p{Script=Cyrillic}'’ʼ]+(?:-[\p{Script=Cyrillic}'’ʼ]+)*/gu, (w) => {
      if (w.length < 3 || /\u0301/.test(w)) return w;
      const f = ZG.wiki.stressOf(w); if (!f || ZG.wiki.deacc(f) !== ZG.wiki.deacc(w)) return w;
      const up = w[0] !== w[0].toLowerCase();
      return up ? f[0].toUpperCase() + f.slice(1) : f;
    });
  }
  function uk(t, o) {
    t = stressWords(t);
    const strong = o && (o.sb === "chemistry" || o.sb === "chem");
    t = chem(t, strong);
    /* одиниці (до чисел і знаків) */
    t = t.replace(/(\d)\s*км\/год(?!\p{L})/gu, "$1 кілометрів на годину").replace(/(\d)\s*м\/с(?!\p{L})/gu, "$1 метрів за секунду")
      .replace(/(\d)\s*°\s*C\b/g, "$1 градусів Цельсія").replace(/(\d)\s*°/g, "$1 градусів")
      .replace(/(\d)\s*(к?м|с?м|мм|дм)²/g, (a, n, u) => n + " квадратних " + { км: "кілометрів", м: "метрів", см: "сантиметрів", мм: "міліметрів", дм: "дециметрів" }[u])
      .replace(/(\d)\s*(к?м|с?м|мм|дм)³/g, (a, n, u) => n + " кубічних " + { км: "кілометрів", м: "метрів", см: "сантиметрів", мм: "міліметрів", дм: "дециметрів" }[u]);
    /* століття */
    t = t.replace(/\b([IVXL]{1,6})\s*(?:ст\.|століття)/g, (a, r) => { const n = roman(r); return ORD[n] ? ORD[n] + " століття" : a; })
      .replace(/\b([IVXL]{1,6})\s*–\s*([IVXL]{1,6})\s*(?:ст\.|століття)/g, (a, r1, r2) => { const n1 = roman(r1), n2 = roman(r2); return ORD[n1] && ORD[n2] ? ORD[n1].replace(/е$/, "ого") + " – " + ORD[n2].replace(/е$/, "ого") + " століть" : a; });
    /* дроби — до знаку ділення; дати (12/05) не чіпаємо */
    t = t.replace(/(^|[^\d\/])([1-9])\/([2-9]|10)(?![\d\/])/g, (a, p, x, y) => (+x < +y ? p + frac(+x, +y) : a));
    /* змінні в математичних виразах: x → «ікс» (лише коли поруч є знаки чи числа) */
    if (/[=+−<>≤≥²³√]|\d\s*[xyz]|[xyz]\s*[=+\-−²³<>]/.test(t)) {
      const VAR = { x: "ікс", y: "ігрек", z: "зет" };
      t = t.replace(/(\d?)([xyz])(?![\p{L}])/gu, (a, d, v, off, str) => (off > 0 && /\p{L}/u.test(str[off - 1]) ? a : (d ? d + " " : "") + VAR[v]));
    }
    /* математика */
    t = t.replace(/([\p{L}\d)])\s*²/gu, "$1 у квадраті").replace(/([\p{L}\d)])\s*³/gu, "$1 у кубі")
      .replace(/√\s*/g, "корінь з ").replace(/≤/g, " менше або дорівнює ").replace(/≥/g, " більше або дорівнює ")
      .replace(/≠/g, " не дорівнює ").replace(/≈/g, " приблизно дорівнює ").replace(/π/g, " пі ")
      .replace(/(\d)\s*[×·*]\s*(?=\d)/g, "$1 помножити на ").replace(/(\d)\s*÷\s*(?=\d)/g, "$1 поділити на ").replace(/(\d) : (?=\d)/g, "$1 поділити на ")
      .replace(/(\d)\s*−\s*(?=\d)/g, "$1 мінус ").replace(/(\d) - (?=\d)/g, "$1 мінус ").replace(/\s\+\s/g, " плюс ").replace(/\s=\s/g, " дорівнює ").replace(/\s−\s/g, " мінус ").replace(/(\d)\+(?=\d)/g, "$1 плюс ")
      .replace(/(\d)\s*=\s*(?=[\d\p{L}])/gu, "$1 дорівнює ").replace(/(\d)\s*%/g, "$1 відсотків")
      .replace(/(^|\s)−(?=\d)/g, "$1мінус ");
    /* скорочення */
    const W = "(?<![\\p{L}])";
    t = t.replace(new RegExp(W + "напр\\.", "gu"), "наприклад").replace(new RegExp(W + "і\\s*т\\.\\s*д\\.", "gu"), "і так далі").replace(new RegExp(W + "і\\s*т\\.\\s*п\\.", "gu"), "і тому подібне")
      .replace(new RegExp(W + "т\\.\\s*зв\\.", "gu"), "так званий").replace(new RegExp(W + "ім\\.", "gu"), "імені");
    return t.replace(/\s{2,}/g, " ").trim();
  }

  ZG.sayNorm = (text, lang, opts) => {
    try {
      const l = String(lang || "uk").slice(0, 2).toLowerCase();
      if (l !== "uk") return text;
      return uk(String(text || ""), opts || {});
    } catch (e) { return text; }
  };
})();
