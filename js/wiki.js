/* Зграя — Вікіпедія (06.12.2026, рішення власника: варіанти 2 і 3).
   2) ZG.wiki.check(pairs) — сервер звіряє картки з уривками Вікіпедії → позначки ⚠ у перегляді конструктора.
   3) ZG.wiki.prefetchStress(game) — наголоси з першого речення статей («Залі́зо», «Ки́їв») для озвучки;
      ZG.wiki.stressOf(word) читає js/saynorm.js. Кеш на пристрої: zg2:stress.
   Текст Вікіпедії — CC BY-SA: показуємо назву статті й посилання. */
(function () {
  const ZG = (window.ZG = window.ZG || {});
  const KEY = "zg2:stress", MAXN = 3000;
  const deacc = (s) => String(s).normalize("NFD").replace(/[\u0300\u0301]/g, "").normalize("NFC").toLowerCase(); /* лише знаки наголосу: й, ї лишаються */
  let mem = null;
  const load = () => { if (!mem) { try { mem = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { mem = {}; } } return mem; };
  const save = () => { try { const k = Object.keys(mem); if (k.length > MAXN) k.slice(0, k.length - MAXN).forEach((x) => delete mem[x]); localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) {} };

  /** Мова Вікіпедії за текстом карток */
  function langOf(text) {
    const t = String(text || "");
    if (/[іїєґІЇЄҐ]/.test(t)) return "uk";
    if (/[ыэъёЫЭЪЁ]/.test(t)) return "ru";
    if (/[а-яА-Я]/.test(t)) return "uk";
    return /[A-Za-z]/.test(t) ? "en" : "uk";
  }
  const first = (a) => String(a == null ? "" : a).split(/\s*[|/]\s*/)[0].replace(/\{[^}]*\}|[*_^#]/g, " ").replace(/\p{Extended_Pictographic}/gu, "").replace(/\s+/g, " ").trim();

  /* ---------- 3) наголоси ---------- */
  function stressOf(word) {
    const m = load(), k = deacc(word);
    const f = m[k];
    return typeof f === "string" && f ? f : "";
  }
  /** Терміни гри (відповіді до 3 слів, кирилиця) → запит наголосів, яких ще немає в кеші. */
  async function prefetchStress(game) {
    try {
      if (!ZG.API || !navigator.onLine || !game || !Array.isArray(game.p)) return;
      const lang = langOf(game.p.slice(0, 20).map((p) => p[0] + " " + p[1]).join(" "));
      if (lang !== "uk") return;
      const m = load(), terms = [];
      for (const p of game.p) {
        const a = first(p[1]);
        if (!a || a.length > 40 || a.split(" ").length > 3 || !/^[\p{Script=Cyrillic}\s'’ʼ-]+$/u.test(a) || /́/.test(a)) continue;
        const words = a.split(" ").filter((w) => (deacc(w).match(/[аеєиіїоуюя]/g) || []).length >= 2);
        if (!words.length || words.every((w) => deacc(w) in m)) continue;
        terms.push(a);
        if (terms.length >= 25) break;
      }
      if (!terms.length) return;
      const r = await fetch(ZG.API + "/api/stress?l=uk&w=" + encodeURIComponent([...new Set(terms)].sort().join("|")));
      if (!r.ok) return;
      const d = await r.json();
      const map = (d && d.map) || {};
      for (const t of terms) for (const w of t.split(" ")) { const k = deacc(w); if (!(k in m)) m[k] = map[k] || ""; }
      save();
    } catch (e) {}
  }

  /* ---------- 2) перевірка карток ---------- */
  const devId = () => {
    let d = ZG.store.get("zg2:dev", "");
    if (!/^[A-Za-z0-9]{8,40}$/.test(d)) { const a = new Uint8Array(12); crypto.getRandomValues(a); d = Array.from(a, (x) => x.toString(36).padStart(2, "0")).join("").replace(/[^A-Za-z0-9]/g, "").slice(0, 24); ZG.store.set("zg2:dev", d); }
    return d;
  };
  async function check(pairs) {
    if (!ZG.API) throw new Error("unavailable");
    if (!navigator.onLine) throw new Error("offline");
    const cards = pairs.slice(0, 25).map((p) => [String(p[0] || ""), first(p[1])]);
    const lang = langOf(cards.map((c) => c[0] + " " + c[1]).join(" "));
    const r = await fetch(ZG.API + "/api/ai/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cards, lang, ui: ZG.lang, dev: devId() }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "unavailable");
    return { checks: d.checks || [], lang: d.lang || lang, n: cards.length };
  }

  ZG.wiki = { check, prefetchStress, stressOf, langOf, deacc };
})();
