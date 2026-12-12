/* Назва й слоган за мовою (locales.json від власника, 12.12.2026).
   Мова береться з обраної в Зграї (українська / English / автопереклад), регіон — з браузера, якщо збігається мова (pt-BR, es-AR, fr-CA…).
   Невідома мова → en-US. Показуємо: «Zgraya (Alcateia) — Treine como um pro». */
(function () {
  const ZG = window.ZG; if (!ZG) return;
  const L = {
    "uk": ["Зграя", "Тренуйся як профі"],
    "en-GB": ["Pack", "Train like a pro"], "en-US": ["Pack", "Train like a pro"], "en-CA": ["Pack", "Train like a pro"],
    "fr-CA": ["Meute", "Entraîne-toi comme un pro"], "fr-FR": ["Meute", "Entraîne-toi comme un pro"],
    "pt-BR": ["Alcateia", "Treine como um pro"], "pt-PT": ["Alcateia", "Treina como um profissional"],
    "es-AR": ["Manada", "Entrená como un pro"], "es-ES": ["Manada", "Entrena como un pro"],
    "tr": ["Sürü", "Bir profesyonel gibi çalış"], "pl": ["Ekipa", "Trenuj jak pro"], "de": ["Rudel", "Trainiere wie ein Profi"],
    "it": ["Branco", "Allenati come un pro"], "nl": ["Roedel", "Train als een pro"], "cs": ["Smečka", "Trénuj jako profík"],
    "sk": ["Svorka", "Trénuj ako profík"], "ro": ["Gașcă", "Antrenează-te ca un pro"], "hu": ["Falka", "Edzz úgy, mint egy profi"],
    "bg": ["Глутница", "Тренирай като профи"], "hr": ["Čopor", "Treniraj kao profić"], "sl": ["Krdelo", "Treniraj kot profi"],
    "lt": ["Būrys", "Treniruokis kaip profesionalas"], "lv": ["Bars", "Trenējies kā profesionālis"], "et": ["Kari", "Treeni nagu proff"],
    "sv": ["Flock", "Träna som ett proffs"], "no": ["Flokk", "Tren som en proff"], "da": ["Flok", "Træn som en pro"],
    "fi": ["Lauma", "Treenaa kuin ammattilainen"], "el": ["Αγέλη", "Προπονήσου σαν επαγγελματίας"]
  };
  const DEF = { en: "en-US", fr: "fr-FR", pt: "pt-PT", es: "es-ES", nb: "no", nn: "no" };
  ZG.BRAND_LOCALES = L;
  /** Ключ локалі для назви: мова Зграї + регіон браузера, якщо він тієї ж мови. */
  ZG.brandLocale = () => {
    let l = ZG.lang === "custom" ? (ZG.customPack().code || "") : ZG.lang;
    if (l === "uk" || l === "ru") return "uk";
    if (DEF[l] && !/-/.test(DEF[l])) l = DEF[l];
    const nav = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ""]).map((x) => String(x));
    for (const n of nav) {
      const [a, b] = n.split("-");
      if (a && a.toLowerCase() === l && b && L[l + "-" + b.toUpperCase()]) return l + "-" + b.toUpperCase();
    }
    if (L[l]) return l;
    if (DEF[l]) return DEF[l];
    return "en-US";
  };
  /** {name, tr, slogan, line}: name — «Зграя» кирилицею для uk/ru, інакше «Zgraya»; tr — переклад назви в дужках. */
  ZG.brand = () => {
    const k = ZG.brandLocale(), e = L[k] || L["en-US"];
    if (k === "uk") {
      const slogan = ZG.lang === "ru" ? ZG.t("Тренуйся як профі") : e[1];
      return { name: "Зграя", tr: "", slogan, line: "Зграя — " + slogan };
    }
    return { name: "Zgraya", tr: e[0], slogan: e[1], line: "Zgraya (" + e[0] + ") — " + e[1] };
  };
  /** Шапка й заголовок вкладки. Викликається при запуску й після зміни мови. */
  ZG.applyBrand = () => {
    try {
      const b = ZG.brand(), logo = document.querySelector(".topbar .logo");
      if (logo && logo.lastChild && logo.lastChild.nodeType === 3) logo.lastChild.textContent = b.name;
      document.title = b.line;
    } catch (e) {}
  };
  ZG.applyBrand();
})();
