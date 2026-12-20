/* Зграя — переклад інтерфейсу на сервері (12.12.2026, рішення власника: DeepL + Gemini запасний).
   GET /api/i18n            → {langs:[{code, name, deepl}]} — мови, які можна обрати
   GET /api/i18n/<мова>?v=… → {lang, v, dict:{"укр. рядок":"переклад"}, n, total, complete, by}

   Як працює:
   1. Офіційний список рядків — https://zgraya.org/i18n/strings.json ({v, s:[…]}, збирає tools/i18n-strings.mjs).
      Сервер перекладає ЛИШЕ ці рядки, довільного тексту від користувача не приймає.
   2. Готові переклади лежать у D1 (таблиця i18n: мова + укр. рядок → переклад, хто переклав, пріоритет).
      Кожен рядок кожною мовою перекладається один раз для всіх користувачів.
   3. Нова версія сайту → перекладаються лише нові/змінені рядки (яких ще немає в D1).
   4. Рушій: DeepL (DEEPL_KEY; ключ із «:fx» → api-free.deepl.com), для мов без DeepL або при збої — Gemini (GEMINI_KEY).
   5. Повний словник кешується на краю Cloudflare за (мова, v) на добу.
   Пріоритет (prio): 0 — машинний, 10 — кілька користувачів, 20 — Вчитель Pro, 30 — власник (етап 2; машинний переклад
   ніколи не перезаписує рядок із prio > 0).
   Змінні: DEEPL_KEY (необов'язково), GEMINI_KEY, I18N_MODEL (за замовч. AI_MODEL / gemini-flash-latest),
   I18N_DAY (ліміт нових символів на добу, 200000), I18N_ALLOW (мови, за замовч. nl,es,pt,de,fr), I18N_SRC (адреса strings.json). */

export const I18N_LANGS = {
  pl: { n: "Polski", d: "PL" }, de: { n: "Deutsch", d: "DE" }, cs: { n: "Čeština", d: "CS" }, nl: { n: "Nederlands", d: "NL" },
  es: { n: "Español", d: "ES" }, it: { n: "Italiano", d: "IT" }, fr: { n: "Français", d: "FR" }, pt: { n: "Português", d: "PT-PT" },
  ro: { n: "Română", d: "RO" }, sk: { n: "Slovenčina", d: "SK" }, hu: { n: "Magyar", d: "HU" }, bg: { n: "Български", d: "BG" },
  lt: { n: "Lietuvių", d: "LT" }, lv: { n: "Latviešu", d: "LV" }, et: { n: "Eesti", d: "ET" }, fi: { n: "Suomi", d: "FI" },
  sv: { n: "Svenska", d: "SV" }, da: { n: "Dansk", d: "DA" }, nb: { n: "Norsk", d: "NB" }, el: { n: "Ελληνικά", d: "EL" },
  tr: { n: "Türkçe", d: "TR" }, ka: { n: "ქართული", d: "" }, he: { n: "עברית", d: "HE" },
};
/* Дозволені мови (рішення власника 12.12.2026): змінна I18N_ALLOW = "nl,es,pt,de,fr" — щоб ліміт DeepL не витрачали інші мови. */
const DEFAULT_ALLOW = "nl,es,pt,de,fr";
const allowed = (env) => new Set(String(env.I18N_ALLOW || DEFAULT_ALLOW).split(",").map((x) => x.trim()).filter((c) => I18N_LANGS[c]));
const FORMALITY = new Set(["DE", "FR", "IT", "ES", "NL", "PL", "PT-PT"]);
const SRC_URL = "https://zgraya.org/i18n/strings.json";

/** FNV-1a над рядками через \n + кількість — той самий, що в js/core.js (ZG.i18nHash) і tools/i18n-strings.mjs. */
export function i18nHash(list) {
  let h = 0x811c9dc5;
  const s = list.join("\n");
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0") + "-" + list.length;
}
const ph = (s) => (String(s).match(/\{\d+\}/g) || []).sort().join(",");
/** Перевірка перекладу: не порожній, ті самі {0}…, без розмітки, розумна довжина. */
export function okTr(src, tr) {
  if (typeof tr !== "string") return "";
  tr = tr.replace(/<\/?x>/g, "").replace(/[<>]/g, "").trim();
  if (!tr || tr.length > src.length * 4 + 60 || ph(tr) !== ph(src)) return "";
  return tr;
}
/* Назва сервісу не перекладається: «Зграя/Зграї/Зграю/Зграєю» → Zgraya (як в англійській версії). */
const BRAND = /Згра(?:єю|я|ї|ю)/g;
const xmlEsc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const xmlUn = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const toDeepL = (s) => xmlEsc(s).replace(/\{\d+\}/g, (m) => "<x>" + m + "</x>").replace(BRAND, "<x>Zgraya</x>");
const fromDeepL = (s) => xmlUn(String(s).replace(/<\/?x>/g, ""));

async function deepl(env, list, target) {
  const key = env.DEEPL_KEY, host = /:fx$/.test(key) ? "https://api-free.deepl.com" : "https://api.deepl.com";
  const body = {
    text: list.map(toDeepL), source_lang: "UK", target_lang: target, tag_handling: "xml", ignore_tags: ["x"], preserve_formatting: true,
    context: "User interface of Zgraya, a learning game for school children (ages 6–18) and their parents and teachers. Short, friendly, informal.",
  };
  if (FORMALITY.has(target)) body.formality = "prefer_less";
  const r = await fetch((env.DEEPL_BASE || host) + "/v2/translate", {
    method: "POST", headers: { "content-type": "application/json", authorization: "DeepL-Auth-Key " + key }, body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error("deepl " + r.status + " " + (await r.text()).slice(0, 120));
  const out = await r.json();
  const tr = out && Array.isArray(out.translations) ? out.translations.map((t) => fromDeepL(t && t.text)) : [];
  if (tr.length !== list.length) throw new Error("deepl count");
  return tr;
}

const GEM_SYS = (name) => `You translate user-interface strings of "Zgraya", a learning game for school children (ages 4–18), their parents and teachers, from Ukrainian into ${name}.
Input: a JSON array of Ukrainian strings. Output: ONLY a JSON array of translated strings, same length, same order.
Rules: keep placeholders like {0} {1} exactly; keep emoji, numbers, "Pro", URLs and punctuation style; the brand «Зграя» (any case form) is always "Zgraya";
write short, friendly, natural ${name} for kids (informal "you"), texts for parents and teachers polite; some strings are instructions for an AI chat — translate them fully as instructions.`;

async function gemini(env, list, name) {
  if (!env.GEMINI_KEY) throw new Error("no gemini key");
  const model = env.I18N_MODEL || env.AI_MODEL || "gemini-flash-latest";
  const r = await fetch(`${env.AI_BASE || "https://generativelanguage.googleapis.com"}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_KEY },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: GEM_SYS(name) }] },
      contents: [{ role: "user", parts: [{ text: JSON.stringify(list) }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 32768, responseMimeType: "application/json", thinkingConfig: { thinkingBudget: 0 } },
    }),
  });
  if (!r.ok) throw new Error("gemini " + r.status);
  const out = await r.json().catch(() => ({}));
  const c = out && out.candidates && out.candidates[0];
  const text = c && c.content && Array.isArray(c.content.parts) ? c.content.parts.map((p) => p.text || "").join("") : "";
  let arr; try { arr = JSON.parse(text.replace(/^```[a-z]*\n?|```\s*$/g, "")); } catch { throw new Error("gemini json"); }
  if (!Array.isArray(arr) || arr.length !== list.length) throw new Error("gemini count");
  return arr.map((t) => (typeof t === "string" ? t.replace(/\{\{(\d+)\}\}/g, "{$1}") : ""));
}

/** Ділить рядки на шматки: не більше max рядків і chars символів у шматку. */
function chunks(list, max, chars) {
  const out = []; let cur = [], n = 0;
  for (const s of list) {
    if (cur.length && (cur.length >= max || n + s.length > chars)) { out.push(cur); cur = []; n = 0; }
    cur.push(s); n += s.length;
  }
  if (cur.length) out.push(cur);
  return out;
}
/** Запускає задачі не більше k одночасно. */
async function pool(items, k, fn) {
  const res = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(k, items.length) }, async () => { while (i < items.length) { const j = i++; res[j] = await fn(items[j]); } }));
  return res;
}

async function loadSource(env) {
  const r = await fetch(env.I18N_SRC || SRC_URL, { cf: { cacheTtl: 300, cacheEverything: true } });
  if (!r.ok) throw new Error("src " + r.status);
  const d = await r.json();
  const s = d && Array.isArray(d.s) ? d.s.filter((x) => typeof x === "string" && x && x.length <= 4000).slice(0, 5000) : [];
  if (!s.length) throw new Error("src empty");
  return { v: i18nHash(s), s };
}

const SCHEMA = [
  "create table if not exists i18n (lang text not null, src text not null, tr text not null, by text not null default '', prio integer not null default 0, ts integer not null default (unixepoch()), primary key (lang, src))",
  "create table if not exists i18n_daily (day text primary key, chars integer not null default 0, calls integer not null default 0)",
];

export async function i18nRoute(req, env, ctx, url, json) {
  const lang = url.pathname.replace(/^\/api\/i18n\/?/, "");
  const allow = allowed(env);
  if (!lang) return json(req, { langs: Array.from(allow).map((c) => ({ code: c, name: I18N_LANGS[c].n, deepl: !!(env.DEEPL_KEY && I18N_LANGS[c].d) })) }, 200, { "cache-control": "public, max-age=3600" });
  const L = allow.has(lang) ? I18N_LANGS[lang] : null;
  if (!L) return json(req, { error: "lang" }, 404);
  let src;
  try { src = await loadSource(env); } catch (e) { console.error("i18n", e.message); return json(req, { error: "unavailable" }, 503); }

  const cache = typeof caches !== "undefined" ? caches.default : null;
  const ck = new Request("https://i18n-cache.zgraya.org/v1/" + lang + "/" + src.v);
  if (cache) { const hit = await cache.match(ck); if (hit) { const h = new Headers(hit.headers); Object.entries(corsOf(json, req)).forEach(([k, v]) => h.set(k, v)); return new Response(hit.body, { status: 200, headers: h }); } }

  await env.DB.batch(SCHEMA.map((q) => env.DB.prepare(q)));
  const rows = (await env.DB.prepare("select src, tr from i18n where lang = ?").bind(lang).all()).results || [];
  const have = new Map(rows.map((r) => [r.src, r.tr]));
  let missing = src.s.filter((s) => !have.has(s));
  let by = "", err = "";

  if (missing.length) {
    const day = new Date().toISOString().slice(0, 10), cap = Number(env.I18N_DAY) || 200000;
    const used = await env.DB.prepare("select chars from i18n_daily where day = ?").bind(day).first();
    let room = cap - ((used && used.chars) || 0), take = [];
    for (const s of missing) { if (s.length > room) break; take.push(s); room -= s.length; }
    if (!take.length) err = "budget";
    const useDeepL = !!(env.DEEPL_KEY && L.d);
    const parts = useDeepL ? chunks(take, 50, 20000) : chunks(take, 120, 12000);
    let chars = 0, calls = 0, deeplFail = 0;
    const got = await pool(parts, 4, async (part) => {
      let tr = null, eng = "";
      /* після 2 збоїв DeepL (ліміт, ключ) решту шматків одразу віддаємо Gemini — менше запитів у межах одного виклику воркера */
      if (useDeepL && deeplFail < 2) { try { calls++; tr = await deepl(env, part, L.d); eng = "deepl"; } catch (e) { deeplFail++; console.error("i18n", e.message); } }
      if (!tr) { try { calls++; tr = await gemini(env, part, L.n); eng = "gemini"; } catch (e) { console.error("i18n", e.message); } }
      if (!tr) return [];
      chars += part.reduce((a, s) => a + s.length, 0);
      return part.map((s, i) => [s, okTr(s, tr[i]), eng]).filter((x) => x[1]);
    });
    const fresh = got.flat();
    for (let i = 0; i < fresh.length; i += 80) {
      await env.DB.batch(fresh.slice(i, i + 80).map(([s, t, e]) => env.DB.prepare("insert into i18n (lang, src, tr, by) values (?, ?, ?, ?) on conflict(lang, src) do nothing").bind(lang, s, t, e)));
    }
    if (calls) await env.DB.batch([
      env.DB.prepare("insert into i18n_daily (day, chars, calls) values (?, ?, ?) on conflict(day) do update set chars = chars + excluded.chars, calls = calls + excluded.calls").bind(day, chars, calls),
      env.DB.prepare("insert into events (type, kind, n) values ('i18n', ?, ?)").bind(lang, fresh.length),
    ]);
    fresh.forEach(([s, t]) => have.set(s, t));
    by = Array.from(new Set(fresh.map((x) => x[2]))).join("+");
    missing = src.s.filter((s) => !have.has(s));
    if (!fresh.length && take.length && !err) err = "engine";
  }

  const dict = {};
  src.s.forEach((s) => { if (have.has(s)) dict[s] = have.get(s); });
  const complete = missing.length === 0;
  const body = { lang, name: L.n, v: src.v, dict, n: Object.keys(dict).length, total: src.s.length, complete, by, error: err || undefined };
  if (!complete) return json(req, body, 200, { "cache-control": "no-store" });
  const res = json(req, body, 200, { "cache-control": "public, max-age=86400" });
  if (cache && ctx) ctx.waitUntil(cache.put(ck, new Response(JSON.stringify(body), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=86400" } })));
  return res;
}
/* CORS-заголовки з основного json() воркера (для відповіді з кешу). */
function corsOf(json, req) {
  const h = {}; json(req, {}).headers.forEach((v, k) => { if (k.startsWith("access-control") || k === "vary") h[k] = v; });
  return h;
}
