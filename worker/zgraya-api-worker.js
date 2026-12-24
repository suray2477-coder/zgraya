/* Зграя — сервер на Cloudflare Workers + D1 (перенесено з Netlify 28.11.2026).
   Прив'язки: DB (D1 «zgraya»), STATS_KEY (секрет для сторінки /stats).
   POST /api/e        — анонімні події статистики
   POST /api/s {q}    — коротке посилання → {id};  GET /api/s/:id → {q}
   POST /api/fb       — звернення «Повідомити про помилку» → таблиця feedback (29.11.2026)
   GET  /api/fb       — список звернень для власника (Authorization: Bearer STATS_KEY)
   GET  /api/stats    — звіт для власника (Authorization: Bearer STATS_KEY)
   GET  /api/tts?l=uk-UA&t=… — озвучка фрази (05.12.2026): Google Cloud Text-to-Speech, голоси Chirp 3 HD.
        Кеш Cloudflare на рік: одна фраза озвучується один раз. Облік у D1: tts_daily (фраз і символів за добу).
        Секрети/змінні: GCP_TTS_KEY (ключ Google Cloud з доступом лише до Text-to-Speech), TTS_VOICE (за замовч. Kore → uk-UA-Chirp3-HD-Kore),
        TTS_RATE (темп, 0.9; тире — пауза через markup [pause]), TTS_DAY (ліміт нових фраз на добу, 2000); необов'язково GEMINI_KEY/TTS_MODEL — запасне джерело.
        Без ключів — 503, і сайт читає голосом браузера.
   28.11.2026: події офлайн-додатка (app_build_start/done, app_install, app_open_offline, app_transfer).
   POST /api/pics/missing {names} — назви картинок, яких немає в js/pics.js (таблиця pic_requests); GET — список для власника (Bearer STATS_KEY).
   POST /api/ai/check, GET /api/stress — Вікіпедія: перевірка карток і наголоси для озвучки (06.12.2026), див. нижче.
   20.12.2026: /api/auth/*, /api/pro/*, /api/family*, /api/admin/codes — вхід дорослих (Google/Telegram), пробний період і коди Pro на сервері,
        приєднання пристрою дитини; секрети AUTH_SECRET, GOOGLE_CLIENT_ID, TG_BOT_TOKEN — див. worker-auth.js.
   POST /api/ai/cards — «Фото аркуша → гра» (ТЗ tz-photo-ai.md, гілка photo, 05.12.2026): до 4 фото (base64 JPEG) + запит конструктора
        → Gemini (GEMINI_KEY, модель AI_MODEL) → текст карток у форматі «питання ; відповідь ; пояснення ; хибні». Фото ніде не зберігаються.
        Ліміти: без Pro — AI_FREE_WEEK (3) ігор з фото на пристрій за тиждень (пн–нд, UTC; рішення власника 24.12) і не більше 3×AI_FREE_WEEK з хешу IP за добу; з Pro — AI_PRO_MONTH (30) ігор з фото
        на місяць на всю родину (акаунт дорослого + пристрої дітей, рішення власника 20.12; таблиця ai_quota), денна стеля AI_DAY_CAP (300, таблиця ai_daily),
        необов'язково Cloudflare Turnstile (TURNSTILE_SECRET). Відмова → {error: limit|budget|unavailable|unreadable|bot} → сайт показує запасний шлях. */

import VOICES_PAGE from "./voices_page.js";
import { i18nRoute } from "./worker-i18n.js"; /* 12.12.2026: переклад інтерфейсу, див. worker-i18n.js */
import { authRoute, ticketPool } from "./worker-auth.js"; /* 20.12.2026: вхід дорослих, серверний Pro, коди, див. worker-auth.js */

const ORIGINS = new Set(["https://zgraya.org", "https://www.zgraya.org", "https://suray2477-coder.github.io"]);
const cors = (req) => {
  const o = req.headers.get("origin") || "";
  const h = { "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "content-type,authorization", "access-control-max-age": "86400", vary: "origin" };
  if (ORIGINS.has(o) || /^http:\/\/localhost(:\d+)?$/.test(o)) h["access-control-allow-origin"] = o;
  return h;
};
const json = (req, data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: Object.assign({ "content-type": "application/json; charset=utf-8" }, cors(req), extra) });
const empty = (req, status) => new Response(null, { status, headers: cors(req) });

/* ---------- приймання анонімних подій ---------- */
const TYPES = new Set(["visit", "view", "game_create", "game_open", "round_end", "sim_done", "share", "card_open", "teacher_import", "pro_trial", "pro_activate",
  "app_build_start", "app_build_done", "app_install", "app_open_offline", "app_transfer",
  "course"]); /* 15.12.2026: події курсів «Підготовки до конкурсів» */
const KINDS = new Set(["game_link", "game_parents", "challenge", "parent_card", "report", "parent_ack", "pro_gift", "invite", "other",
  "kid", "teacher", "android", "ios", "desktop", "link", "qr", "code",
  /* курс: share → course; type=course → вид події */
  "course", "view", "play", "play_topic", "open", "round", "stage_done", "quit", "leave", "ask_yes", "ask_no", "like", "dislike", "round_t", "stage_start"]);
/* route події курсу: «crs:<напрям>» або «crs:<напрям>.<номер теми>» */
const CRS_ROUTE = /^crs:[a-z0-9]{1,20}(\.[12]?\d)?$/;
const routeOf = (v) => oneOf(v, ROUTES) || (typeof v === "string" && CRS_ROUTE.test(v) ? v : "");
const CHANNELS = new Set(["telegram", "whatsapp", "viber", "native", "copy", "qr"]);
const ROUTES = new Set(["home", "create", "play", "card", "teacher", "pro", "legal", "app", "apphome", "transfer", "classgames"]);
const str = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "");
const oneOf = (v, set) => (typeof v === "string" && set.has(v) ? v : "");
const int = (v, max) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : 0);
const gid = (v) => (typeof v === "string" && /^[0-9a-z]{1,13}$/.test(v) ? v : null);
const domain = (v) => (typeof v === "string" && /^[a-z0-9.-]{1,80}$/i.test(v) ? v.toLowerCase() : "");

async function collect(req, env) {
  const body = await req.text();
  if (body.length > 20000) return empty(req, 413);
  let data;
  try { data = JSON.parse(body); } catch { return empty(req, 400); }
  const list = Array.isArray(data && data.ev) ? data.ev.slice(0, 30) : [];
  const lang = str(data.lang, 8), tg = data.tg === true ? 1 : 0;
  const geo = str((req.cf && req.cf.country) || "", 2);
  const stmts = [];
  for (const e of list) {
    const type = oneOf(e && e.t, TYPES);
    if (!type) continue;
    const g = gid(e.gid);
    stmts.push(env.DB.prepare("insert into events (type, game_id, route, kind, channel, first_on_device, n, referrer, lang, tg, geo_country) values (?,?,?,?,?,?,?,?,?,?,?)")
      .bind(type, g, routeOf(e.route), oneOf(e.kind, KINDS), oneOf(e.ch, CHANNELS), e.first === true ? 1 : 0, int(e.n, 10000), domain(e.ref), lang, tg, geo));
    const m = e.game;
    if (g && m && typeof m === "object" && (type === "game_create" || type === "game_open")) {
      const created = type === "game_create";
      const vals = [g, str(m.t, 80), int(m.p, 5000), int(m.e, 5000), str(m.r, 12), str(m.ag, 8), str(m.cc, 4), str(m.ex, 40), str(m.ul, 8), str(m.th, 20)];
      if (created) stmts.push(env.DB.prepare(
        "insert into games (id,title,cards,equations,role,age_group,school_country,exam,ui_lang,theme,created_here,created_at,geo_country) values (?,?,?,?,?,?,?,?,?,?,1,unixepoch(),?) " +
        "on conflict(id) do update set created_here=1, created_at=coalesce(games.created_at, unixepoch()), geo_country=excluded.geo_country, title=excluded.title").bind(...vals, geo));
      else stmts.push(env.DB.prepare("insert into games (id,title,cards,equations,role,age_group,school_country,exam,ui_lang,theme) values (?,?,?,?,?,?,?,?,?,?) on conflict(id) do nothing").bind(...vals));
    }
  }
  if (stmts.length) await env.DB.batch(stmts);
  return empty(req, 204);
}

/* ---------- звернення «Повідомити про помилку» ---------- */
const FB_CATS = new Set(["check", "card", "bug", "idea", "other"]);
const FB_MODES = /^[a-z]{1,16}$/;
const clipJson = (v, max) => { if (!v || typeof v !== "object") return ""; const s = JSON.stringify(v); return s.length <= max ? s : ""; };
async function feedback(req, env) {
  const body = await req.text();
  if (body.length > 40000) return empty(req, 413);
  let d;
  try { d = JSON.parse(body); } catch { return empty(req, 400); }
  const cat = oneOf(d && d.cat, FB_CATS);
  if (!cat) return json(req, { error: "bad category" }, 400);
  const text = typeof d.text === "string" ? d.text.replace(/[\u0000-\u0008\u000b-\u001f]/g, " ").trim().slice(0, 1500) : "";
  const card = clipJson(d.card, 4000), ctx = clipJson(d.ctx, 4000);
  if (!text && !card) return json(req, { error: "empty" }, 400);
  const g = typeof d.g === "string" && /^[A-Za-z0-9+\-$_=&%.]{0,30000}$/.test(d.g) ? d.g : "";
  const geo = str((req.cf && req.cf.country) || "", 2);
  /* захист від засмічення: не більше 20 звернень за годину з однієї країни+браузера */
  const ua = str(req.headers.get("user-agent") || "", 300);
  const recent = await env.DB.prepare("select count(*) as c from feedback where ts > unixepoch() - 3600 and ua = ? and geo = ?").bind(ua, geo).first();
  if (recent && recent.c >= 20) return json(req, { error: "too many" }, 429);
  const r = await env.DB.prepare("insert into feedback (cat, text, route, mode, game_id, game_title, card, ctx, g, ver, ua, lang, geo) values (?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .bind(cat, text, oneOf(d.route, ROUTES), typeof d.mode === "string" && FB_MODES.test(d.mode) ? d.mode : "", gid(d.gid), str(d.title, 120),
      card, ctx, g, str(d.ver, 20), ua, str(d.lang, 8), geo).run();
  return json(req, { ok: true, id: r && r.meta ? r.meta.last_row_id : null });
}
async function feedbackList(req, env, url) {
  const status = str(url.searchParams.get("status") || "new", 12);
  const rows = await env.DB.prepare("select id, strftime('%Y-%m-%dT%H:%M:%SZ', ts, 'unixepoch') as at, cat, text, route, mode, game_id, game_title, card, ctx, ver, lang, geo, status, note from feedback where status = ? order by id desc limit 200").bind(status).all();
  return json(req, { status, items: rows.results || [] }, 200, { "cache-control": "no-store" });
}

/* ---------- озвучка (Gemini TTS) ---------- */
const TTS_STYLE = {
  uk: "Читай українською з правильними наголосами, природно, тепло і чітко, у спокійному темпі, як добра вчителька для дитини.",
  ru: "Читай по-русски естественно, тепло и чётко, в спокойном темпе.",
  nl: "Lees in het Nederlands, natuurlijk, warm en duidelijk, in een rustig tempo, zoals een vriendelijke juf.",
  de: "Lies auf Deutsch, natürlich, warm und deutlich, in ruhigem Tempo, wie eine freundliche Lehrerin.",
  pl: "Czytaj po polsku naturalnie, ciepło i wyraźnie, spokojnym tempem.",
  cs: "Čti česky přirozeně, vřele a zřetelně, klidným tempem.",
  en: "Read in English, natural, warm and clear, at a calm pace, like a friendly teacher.",
};
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
/** Шукає в відповіді API перший base64-аудіо (формат Interactions або generateContent). */
function findAudio(x, depth) {
  if (!x || typeof x !== "object" || depth > 8) return null;
  if (typeof x.data === "string" && x.data.length > 100 && (x.type === "audio" || /audio/.test(x.mimeType || x.mime_type || ""))) return x.data;
  const kids = Array.isArray(x) ? x.slice().reverse() : Object.values(x);
  for (const v of kids) { const r = findAudio(v, (depth || 0) + 1); if (r) return r; }
  return null;
}
function wav(pcm, rate) {
  const h = new DataView(new ArrayBuffer(44)), w = (o, s) => { for (let i = 0; i < s.length; i++) h.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); h.setUint32(4, 36 + pcm.length, true); w(8, "WAVE"); w(12, "fmt "); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true);
  h.setUint32(24, rate, true); h.setUint32(28, rate * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); w(36, "data"); h.setUint32(40, pcm.length, true);
  const out = new Uint8Array(44 + pcm.length); out.set(new Uint8Array(h.buffer), 0); out.set(pcm, 44); return out;
}
/** Google Cloud Text-to-Speech, голоси Chirp 3 HD: 1 млн символів на місяць безкоштовно. Мова → код голосу. */
const CHIRP_VOICES = new Set(["Achernar", "Achird", "Algenib", "Algieba", "Alnilam", "Aoede", "Autonoe", "Callirrhoe", "Charon", "Despina", "Enceladus", "Erinome", "Fenrir", "Gacrux", "Iapetus", "Kore",
  "Laomedeia", "Leda", "Orus", "Pulcherrima", "Puck", "Rasalgethi", "Sadachbia", "Sadaltager", "Schedar", "Sulafat", "Umbriel", "Vindemiatrix", "Zephyr", "Zubenelgenubi"]);
const GCP_LANGS = { uk: "uk-UA", ru: "ru-RU", nl: "nl-NL", de: "de-DE", pl: "pl-PL", cs: "cs-CZ", en: "en-US" };
const b64bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
/* Наголос (06.12): знак U+0301 у тексті Chirp читає як зайвий звук («засмок»). Тому без ?ph=1 знаки прибираємо,
   а з ?ph=1 (лише перевірка власником) — слово з наголосом іде через SSML <phoneme> у МФА. */
const UK_V = { "а": "a", "е": "ɛ", "и": "ɪ", "і": "i", "о": "ɔ", "у": "u" }, UK_J = { "є": "ɛ", "ї": "i", "ю": "u", "я": "a" };
const UK_C = { "б": "b", "в": "ʋ", "г": "ɦ", "ґ": "ɡ", "д": "d", "ж": "ʒ", "з": "z", "й": "j", "к": "k", "л": "l", "м": "m", "н": "n", "п": "p", "р": "r", "с": "s", "т": "t", "ф": "f", "х": "x", "ц": "t͡s", "ч": "t͡ʃ", "ш": "ʃ", "щ": "ʃt͡ʃ" };
function ukIpa(word) {
  const w = word.normalize("NFD").replace(/[\u0306\u0308]/g, (m) => m).normalize("NFC").toLowerCase();
  const out = []; let stressAt = -1, prevCons = false, sep = true;
  for (let i = 0; i < w.length; i++) {
    const ch = w[i], acc = w[i + 1] === "\u0301";
    if (ch === "\u0301") continue;
    if (ch === "'" || ch === "’" || ch === "ʼ") { sep = true; prevCons = false; continue; }
    if (ch === "ь") { if (out.length) out[out.length - 1] += "ʲ"; continue; }
    if (ch === "д" && (w[i + 1] === "ж" || w[i + 1] === "з")) { out.push(w[i + 1] === "ж" ? "d͡ʒ" : "d͡z"); i++; prevCons = true; sep = false; continue; }
    if (UK_V[ch]) { if (acc) stressAt = out.length; out.push(UK_V[ch]); prevCons = false; sep = false; continue; }
    if (UK_J[ch]) {
      if (prevCons && !sep && ch !== "ї") { out[out.length - 1] += "ʲ"; if (acc) stressAt = out.length; out.push(UK_J[ch]); }
      else { if (acc) stressAt = out.length; out.push("j"); out.push(UK_J[ch]); }
      prevCons = false; sep = false; continue;
    }
    if (UK_C[ch]) { out.push(UK_C[ch]); prevCons = true; sep = false; continue; }
    return ""; /* незнайома літера — без фонем */
  }
  if (stressAt < 0) return "";
  let k = stressAt; if (k > 0 && /[^aɛɪiɔu]$/.test(out[k - 1]) && out[k - 1] !== "j") k--; else if (k > 0 && out[k - 1] === "j") k--;
  out.splice(k, 0, "ˈ");
  return out.join("");
}
const xmlEsc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function ukSsml(t) {
  const DASH = /\s+[—–-]\s+/g;
  const body = t.split(DASH).map((part) => part.replace(/[\p{L}\u0301'’ʼ]+/gu, "\u0000$&\u0000").split("\u0000").map((seg) => {
    if (!/\u0301/.test(seg)) return xmlEsc(seg);
    const ipa = ukIpa(seg), plain = seg.replace(/\u0301/g, "");
    return ipa ? `<phoneme alphabet="ipa" ph="${xmlEsc(ipa)}">${xmlEsc(plain)}</phoneme>` : xmlEsc(plain);
  }).join("")).join(' <break time="400ms"/> ');
  return "<speak>" + body + "</speak>";
}
async function ttsGcp(env, t, lang, voice, ph) {
  const code = GCP_LANGS[lang.slice(0, 2).toLowerCase()] || lang;
  /* паузи (05.12, власник): трохи повільніше загалом, а на тире — помітна пауза.
     Chirp 3 HD приймає input.markup з [pause short] / [pause] / [pause long]; якщо ні — текст, де тире → «, …» */
  const DASH = /\s+[—–-]\s+/g;
  const markup = t.replace(/\[/g, "(").replace(/\]/g, ")").replace(DASH, " [pause] ");
  const plain = t.replace(DASH, ", … ");
  const call = (input, audioConfig) => fetch("https://texttospeech.googleapis.com/v1/text:synthesize", {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": env.GCP_TTS_KEY },
    body: JSON.stringify({ input, voice: { languageCode: code, name: code + "-Chirp3-HD-" + voice }, audioConfig }),
  });
  const rate = Number(env.TTS_RATE) || 0.9;
  let mode = "markup", r;
  if (ph && /\u0301/.test(t) && code === "uk-UA") {
    mode = "ssml"; r = await call({ ssml: ukSsml(t) }, { audioEncoding: "MP3", speakingRate: rate });
    if (r.ok) { const j = await r.json(); if (j.audioContent) return { bytes: b64bytes(j.audioContent), type: "audio/mpeg", mode }; }
    mode = "markup";
  }
  r = await call({ markup: markup.replace(/\u0301/g, "") }, { audioEncoding: "MP3", speakingRate: rate });
  if (r.status === 400) { mode = "text"; r = await call({ text: plain.replace(/\u0301/g, "") }, { audioEncoding: "MP3", speakingRate: rate }); } /* markup не підтримано */
  if (r.status === 400) r = await call({ text: plain.replace(/\u0301/g, "") }, { audioEncoding: "MP3" }); /* якщо голос не приймає темп — без нього */
  if (!r.ok) return { err: r.status, detail: (await r.text()).slice(0, 300) };
  const j = await r.json();
  if (!j.audioContent) return { err: 502, detail: "no audioContent" };
  return { bytes: b64bytes(j.audioContent), type: "audio/mpeg", mode };
}
async function ttsGemini(env, t, lang, voice) {
  const style = TTS_STYLE[lang.slice(0, 2).toLowerCase()] || TTS_STYLE.en;
  const r = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_KEY },
    body: JSON.stringify({
      model: env.TTS_MODEL || "gemini-3.8-flash-tts",
      input: [{ type: "user_input", content: [{ type: "text", text: t, annotations: [{ type: "speech_metadata", style }] }] }],
      response_format: { type: "audio" },
      generation_config: { speech_config: [{ voice }] },
    }),
  });
  if (!r.ok) return { err: r.status, detail: (await r.text()).slice(0, 300) };
  const b64 = findAudio(await r.json(), 0);
  if (!b64) return { err: 502, detail: "no audio" };
  let bytes = b64bytes(b64);
  if (!(bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46)) bytes = wav(bytes, 24000); /* сирий PCM 24 кГц → WAV */
  return { bytes, type: "audio/wav" };
}
async function tts(req, env, ctx, url) {
  const ph = url.searchParams.get("ph") === "1";
  let t = str(url.searchParams.get("t") || "", 240);
  if (!ph) t = t.replace(/\u0301/g, ""); /* знак наголосу без ?ph=1 не озвучуємо (Chirp читає його як звук) */
  const lang = /^[a-z]{2}(-[A-Za-z]{2})?$/.test(url.searchParams.get("l") || "") ? url.searchParams.get("l") : "uk-UA";
  if (!t) return json(req, { error: "empty" }, 400);
  /* джерело: Google Cloud TTS (Chirp 3 HD), якщо є ключ; інакше Gemini (необов'язково); інакше — голос браузера на сайті */
  const prov = env.GCP_TTS_KEY ? "gcp" : env.GEMINI_KEY ? "gemini" : "";
  /* ?v=Голос — лише для порівняння голосів власником (список Chirp 3 HD); сайт параметр не передає */
  const vq = url.searchParams.get("v") || "";
  const voice = CHIRP_VOICES.has(vq) ? vq : env.TTS_VOICE || "Kore";
  const ck = new Request("https://tts-cache.zgraya.org/" + hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("p2|" + prov + "|" + voice + "|" + lang + "|" + (ph && /\u0301/.test(t) ? "ph|" : "") + t))));
  const cache = caches.default;
  const send = (r) => { const h = new Headers(r.headers); for (const [k, v] of Object.entries(cors(req))) h.set(k, v); return new Response(r.body, { status: r.status, headers: h }); };
  const hit = await cache.match(ck);
  if (hit) return send(hit);
  if (!prov) return json(req, { error: "tts not configured" }, 503);
  /* денна стеля нових фраз (кешовані не рахуються); символи — для контролю безкоштовного ліміту */
  const day = new Date().toISOString().slice(0, 10), cap = Number(env.TTS_DAY) || 2000;
  await env.DB.prepare("create table if not exists tts_daily (day text primary key, n integer not null default 0, chars integer not null default 0)").run();
  const row = await env.DB.prepare("insert into tts_daily (day, n, chars) values (?, 1, ?) on conflict(day) do update set n = n + 1, chars = chars + excluded.chars returning n").bind(day, t.length).first();
  if (row && row.n > cap) return json(req, { error: "daily limit" }, 429);
  const out = prov === "gcp" ? await ttsGcp(env, t, lang, voice, ph) : await ttsGemini(env, t.replace(/\u0301/g, ""), lang, voice);
  if (out.err) { console.error("tts", prov, out.err, out.detail); return json(req, { error: "tts " + prov + " " + out.err, detail: out.detail }, 502); }
  const res = new Response(out.bytes, { headers: { "content-type": out.type, "cache-control": "public, max-age=31536000, immutable", "x-tts-mode": out.mode || prov } });
  ctx.waitUntil(cache.put(ck, res.clone()));
  return send(res);
}

/* ---------- короткі посилання ---------- */
const LINK_PARAMS = new Set(["g", "c", "card", "lang", "rep", "ack", "sheet"]); /* rep/ack — звіт учня й підтвердження батьків для кабінету вчителя; sheet — шпаргалка (06.12) */
const B62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
async function linkId(query, len) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(query)));
  let out = "";
  for (let i = 0; i < len; i++) out += B62[h[i] % 62];
  return out;
}
function validQuery(q) {
  if (typeof q !== "string" || q.length < 3 || q.length > 30000) return false;
  if (!/^[A-Za-z0-9+\-$_=&%.]+$/.test(q)) return false;
  const keys = q.split("&").map((p) => p.split("=")[0]);
  return keys.length <= 4 && keys.every((k) => LINK_PARAMS.has(k)) && ["g", "card", "rep", "ack"].some((k) => keys.includes(k));
}
async function shorten(req, env) {
  const body = await req.text();
  if (body.length > 32000) return empty(req, 413);
  let data;
  try { data = JSON.parse(body); } catch { return empty(req, 400); }
  const query = data && data.q;
  if (!validQuery(query)) return json(req, { error: "bad link" }, 400);
  for (const len of [7, 10, 14]) {
    const id = await linkId(query, len);
    await env.DB.prepare("insert into links (id, query) values (?, ?) on conflict(id) do nothing").bind(id, query).run();
    const row = await env.DB.prepare("select query from links where id = ?").bind(id).first();
    if (row && row.query === query) return json(req, { id });
  }
  return json(req, { error: "collision" }, 500);
}
async function resolve(req, env, id) {
  if (!/^[0-9A-Za-z]{5,16}$/.test(id)) return json(req, { error: "not found" }, 404);
  const row = await env.DB.prepare("select query from links where id = ?").bind(id).first();
  if (!row) return json(req, { error: "not found" }, 404);
  return json(req, { q: row.query }, 200, { "cache-control": "public, max-age=31536000, immutable" });
}

/* ---------- звіт для власника ---------- */
async function authorized(req, env) {
  const key = env.STATS_KEY;
  if (!key) return false;
  const given = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!given) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(given)), crypto.subtle.digest("SHA-256", enc.encode(key))]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
async function stats(req, env, url) {
  const days = Math.max(1, Math.min(365, Number(url.searchParams.get("days")) || 30));
  const since = Math.floor(Date.now() / 1000) - days * 86400;
  const q = (sql) => env.DB.prepare(sql).bind(since).all().then((r) => r.results || []);
  const [totals, daily, shares, topGames, newGames, byRole, byAge, byCountry, byExam, referrers, views, sharers, app, courses] = await Promise.all([
    q("select type, count(*) as c, sum(first_on_device) as first, coalesce(sum(n),0) as n from events where ts >= ?1 group by type"),
    q("select strftime('%Y-%m-%d', ts, 'unixepoch') as d, type, count(*) as c from events where ts >= ?1 and type in ('game_create','game_open','round_end','share','visit') group by 1, 2 order by 1"),
    q("select kind, channel, count(*) as c from events where ts >= ?1 and type = 'share' group by 1, 2 order by 3 desc"),
    q(`select g.id, g.title, g.role, g.cards, g.equations, g.age_group, g.school_country, g.exam, g.created_here,
         sum(e.type = 'game_open') as opens, sum(e.type = 'game_open' and e.first_on_device) as devices,
         sum(e.type = 'round_end') as rounds, sum(e.type = 'share') as shares, sum(e.type = 'card_open') as cards_opened
       from events e join games g on g.id = e.game_id where e.ts >= ?1 group by g.id order by devices desc, opens desc limit 30`),
    q(`select g.id, g.title, g.role, g.cards, g.equations, g.age_group, g.school_country, g.exam, g.ui_lang, g.geo_country,
         strftime('%Y-%m-%dT%H:%M:%SZ', g.created_at, 'unixepoch') as created_at,
         (select count(*) from events e where e.game_id = g.id and e.type = 'game_open' and e.first_on_device) as devices,
         (select count(*) from events e where e.game_id = g.id and e.type = 'share') as shares
       from games g where g.created_here and g.created_at >= ?1 order by g.created_at desc limit 60`),
    q("select role as k, count(*) as c from games where created_here and created_at >= ?1 group by 1 order by 2 desc"),
    q("select age_group as k, count(*) as c from games where created_here and created_at >= ?1 group by 1 order by 2 desc"),
    q("select school_country as k, count(*) as c from games where created_here and created_at >= ?1 group by 1 order by 2 desc limit 12"),
    q("select exam as k, count(*) as c from games where created_here and created_at >= ?1 and exam <> '' group by 1 order by 2 desc limit 12"),
    q("select referrer as k, count(*) as c from events where ts >= ?1 and type = 'visit' group by 1 order by 2 desc limit 12"),
    q("select route as k, count(*) as c from events where ts >= ?1 and type in ('view','visit') group by 1 order by 2 desc"),
    q(`select coalesce(g.role, '') as role, e.kind, count(*) as c from events e left join games g on g.id = e.game_id
       where e.ts >= ?1 and e.type = 'share' group by 1, 2 order by 3 desc`),
    q("select type, kind, count(*) as c from events where ts >= ?1 and type like 'app\\_%' escape '\\' group by 1, 2 order by 1, 3 desc"),
    /* курси: по кожній темі — скільки разів подія, скільки разів уперше на пристрої (≈ учнів), середнє n
       (round — % правильних, quit — відповідей до виходу, view — % курсу, play — тем у грі курсу, ask_* — % етапу) */
    q("select route, kind, count(*) as c, sum(first_on_device) as f, round(avg(n)) as n from events where ts >= ?1 and type = 'course' group by 1, 2 order by 1, 2"),
  ]);
  return json(req, { days, generatedAt: new Date().toISOString(), totals, daily, shares, topGames, newGames, byRole, byAge, byCountry, byExam, referrers, views, sharers, app, courses }, 200, { "cache-control": "no-store" });
}

/* ---------- картинки, яких немає в наборі (рішення власника 05.12, варіант А: збираємо й домальовуємо пакетами) ---------- */
async function picsMissing(req, env) {
  const raw = await req.text();
  if (raw.length > 4000) return empty(req, 413);
  let b; try { b = JSON.parse(raw); } catch { return empty(req, 400); }
  const names = Array.isArray(b && b.names) ? [...new Set(b.names.filter((x) => typeof x === "string").map((x) => x.replace(/[\u0000-\u001f{}<>]/g, "").trim().toLowerCase().slice(0, 30)).filter(Boolean))].slice(0, 20) : [];
  if (!names.length) return empty(req, 204);
  const lang = str(b.lang, 8), ag = str(b.ag, 4);
  await env.DB.prepare("create table if not exists pic_requests (name text primary key, n integer not null default 0, lang text not null default '', ag text not null default '', first_at integer not null default (unixepoch()), last_at integer not null default (unixepoch()), status text not null default 'new')").run();
  await env.DB.batch(names.map((nm) => env.DB.prepare("insert into pic_requests (name, n, lang, ag) values (?, 1, ?, ?) on conflict(name) do update set n = n + 1, last_at = unixepoch()").bind(nm, lang, ag)));
  return empty(req, 204);
}
async function picsMissingList(req, env, url) {
  const st = str(url.searchParams.get("status") || "new", 12);
  const rows = await env.DB.prepare("select name, n, lang, ag, strftime('%Y-%m-%d', first_at, 'unixepoch') as first, strftime('%Y-%m-%d', last_at, 'unixepoch') as last, status from pic_requests where status = ? order by n desc, last_at desc limit 300").bind(st).all().catch(() => ({ results: [] }));
  return json(req, { status: st, items: rows.results || [] }, 200, { "cache-control": "no-store" });
}

/* ---------- «Фото аркуша → гра» (вбудований AI) ---------- */
const AI_SYS = "Ти — помічник навчальної гри «Зграя». Працюй лише з фото навчальних матеріалів і виконуй інструкцію користувача: " +
  "поверни тільки рядки у вказаному форматі — рядки карток, рядки «Назва:», «Предмет:», «Мова:», «Завдання:» і, якщо інструкція просить, " +
  "рядки сумніву, що починаються з «? » і стоять одразу після картки, — без вступу, пояснень і markdown. " +
  "Якщо на фото немає навчального матеріалу або текст не читається, поверни рівно одне слово: UNREADABLE.";
const aiErr = async (req, env, code, status, n, detail) => {
  try {
    await env.DB.prepare("insert into events (type, kind, n) values ('ai_cards', ?, ?)").bind(code, n || 0).run();
  } catch (e) { /* статистика не критична */ }
  return json(req, detail ? { error: code, detail } : { error: code }, status);
};
/* ліміт вичерпано: сайт показує, чи це денний ліміт пристрою, чи місячний ліміт родини з Pro */
const aiErrLim = async (req, env, n, per, lim) => {
  try { await env.DB.prepare("insert into events (type, kind, n) values ('ai_cards', 'limit', ?)").bind(n || 0).run(); } catch (e) { /* не критично */ }
  return json(req, { error: "limit", per, lim }, 429);
};
async function aiCards(req, env) {
  const raw = await req.text();
  if (raw.length > 6.5e6) return json(req, { error: "too big" }, 413);
  let b; try { b = JSON.parse(raw); } catch { return empty(req, 400); }
  const imgs = Array.isArray(b && b.images) ? b.images.filter((x) => x && typeof x.data === "string" && /^image\/(jpeg|png|webp)$/.test(x.mime || "") && x.data.length < 3e6).slice(0, 4) : [];
  const prompt = typeof b.prompt === "string" ? b.prompt.slice(0, 20000) : "";
  const dev = typeof b.dev === "string" && /^[A-Za-z0-9]{8,40}$/.test(b.dev) ? b.dev : "";
  if (!imgs.length || !prompt || !dev) return json(req, { error: "bad request" }, 400);
  if (!env.GEMINI_KEY) return aiErr(req, env, "unavailable", 503, imgs.length, "no key");
  /* невидима перевірка від ботів — коли власник створить віджет Turnstile */
  if (env.TURNSTILE_SECRET) {
    const fd = new FormData(); fd.append("secret", env.TURNSTILE_SECRET); fd.append("response", String(b.ts || "")); fd.append("remoteip", req.headers.get("cf-connecting-ip") || "");
    const v = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: fd }).then((r) => r.json()).catch(() => ({}));
    if (!v.success) return aiErr(req, env, "bot", 403, imgs.length);
  }
  const day = new Date().toISOString().slice(0, 10);
  const ip = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode((req.headers.get("cf-connecting-ip") || "") + "|" + day + "|zg"))).slice(0, 24);
  await env.DB.batch([
    env.DB.prepare("create table if not exists ai_quota (day text not null, k text not null, n integer not null default 0, primary key (day, k))"),
    env.DB.prepare("create table if not exists ai_daily (day text primary key, n integer not null default 0, ok integer not null default 0, imgs integer not null default 0)"),
  ]);
  /* 20.12.2026: Pro беремо з підписаного квитка (Authorization), а не з поля pro, яке надсилає браузер.
     Pro: один лічильник на місяць для всієї родини (day = «РРРР-ММ», k = «m:a:<акаунт>»), без денного й IP-ліміту.
     Без Pro (24.12.2026, рішення власника): 3 на пристрій за тиждень (day = «W<понеділок>», k = «w:<пристрій>»)
     і за добу не більше втричі від ліміту з однієї адреси (школа, сім'я; хеш IP живе лише добу). */
  const pool = await ticketPool(req, env);
  const per = pool ? "month" : "week";
  const lim = pool ? Number(env.AI_PRO_MONTH) || 30 : Number(env.AI_FREE_WEEK) || 3;
  const qd = pool ? day.slice(0, 7) : weekKey(), qk = pool ? "m:" + pool : "w:" + dev;
  const used = await env.DB.prepare("select n from ai_quota where day = ? and k = ?").bind(qd, qk).first();
  const usedIp = pool ? null : await env.DB.prepare("select n from ai_quota where day = ? and k = ?").bind(day, "i:" + ip).first();
  if ((used && used.n >= lim) || (usedIp && usedIp.n >= lim * 3)) return aiErrLim(req, env, imgs.length, per, lim);
  const cap = Number(env.AI_DAY_CAP) || 300;
  const d = await env.DB.prepare("insert into ai_daily (day, n, imgs) values (?, 1, ?) on conflict(day) do update set n = n + 1, imgs = imgs + excluded.imgs returning n").bind(day, imgs.length).first();
  if (d && d.n > cap) return aiErr(req, env, "budget", 503, imgs.length);
  const t0 = Date.now();
  /* 06.12: тест на 13 фото власника — Flash без «роздумів» тримає правило «лише перший повний розділ» і пише якісніше за Flash-Lite, 7–10 с */
  const model = env.AI_MODEL || "gemini-flash-latest";
  const think = env.AI_THINK !== undefined && Number.isFinite(Number(env.AI_THINK)) ? Number(env.AI_THINK) : 0;
  const parts = [{ text: prompt }].concat(imgs.map((x) => ({ inline_data: { mime_type: x.mime, data: x.data } })));
  let r;
  try {
    r = await fetch(`${env.AI_BASE || "https://generativelanguage.googleapis.com"}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_KEY },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: AI_SYS }] },
        contents: [{ role: "user", parts }],
        generationConfig: Object.assign({ temperature: 0.3, maxOutputTokens: 8192 }, think >= 0 ? { thinkingConfig: { thinkingBudget: think } } : {}),
      }),
    });
  } catch (e) { return aiErr(req, env, "unavailable", 503, imgs.length); }
  if (!r.ok) {
    const txt = (await r.text()).slice(0, 400);
    console.error("ai", r.status, txt);
    /* коротка причина без ключа — для діагностики (статус Google + повідомлення) */
    let msg = ""; try { const e = JSON.parse(txt).error; msg = (e && (e.status || "") + " " + (e.message || "")).slice(0, 200); } catch { msg = txt.slice(0, 120); }
    return aiErr(req, env, "unavailable", 503, imgs.length, "gemini " + r.status + " " + msg.replace(/AIza[0-9A-Za-z_-]+|AQ\.[0-9A-Za-z_.-]+/g, "[key]"));
  }
  const out = await r.json().catch(() => ({}));
  const cand = out && out.candidates && out.candidates[0];
  const text = cand && cand.content && Array.isArray(cand.content.parts) ? cand.content.parts.map((p) => p.text || "").join("").trim() : "";
  /* прибирання: «;» усередині дужок ламає формат картки — (x ; f(x)) → (x, f(x)) */
  let clean = text.replace(/^```[a-z]*\n?|```$/g, "").trim();
  clean = clean.split("\n").map((l) => { let d = 0, o = ""; for (const ch of l) { if (ch === "(" || ch === "[") d++; else if ((ch === ")" || ch === "]") && d > 0) d--; o += ch === ";" && d > 0 ? "," : ch; } return o; }).join("\n");
  /* зайві «;» замість «|» у хибних варіантах: питання ; відповідь ; пояснення ; a ; b ; c → … ; a | b | c */
  clean = clean.split("\n").map((l) => { const p = l.split(" ; "); return p.length > 4 ? p.slice(0, 3).concat(p.slice(3).join(" | ")).join(" ; ") : l; }).join("\n");
  const cards = clean.split(/\r?\n/).filter((l) => l.split(";").length >= 2).length;
  if (!clean || /^UNREADABLE\b/.test(clean) || cards < 2) return aiErr(req, env, "unreadable", 422, imgs.length, clean.slice(0, 160));
  await env.DB.batch([
    env.DB.prepare("insert into ai_quota (day, k, n) values (?, ?, 1) on conflict(day, k) do update set n = n + 1").bind(qd, qk),
    ...(pool ? [] : [env.DB.prepare("insert into ai_quota (day, k, n) values (?, ?, 1) on conflict(day, k) do update set n = n + 1").bind(day, "i:" + ip)]),
    env.DB.prepare("update ai_daily set ok = ok + 1 where day = ?").bind(day),
    env.DB.prepare("insert into events (type, kind, n) values ('ai_cards', 'ok', ?)").bind(Date.now() - t0),
  ]);
  return json(req, { text: clean, model, think, cards, per, lim, left: Math.max(0, lim - ((used && used.n) || 0) - 1) }, 200, { "cache-control": "no-store" });
}

/* ---------- Вікіпедія (06.12.2026, рішення власника: варіанти 2 і 3) ----------
   POST /api/ai/check {cards:[[питання, відповідь]], lang, ui, dev} — звіряє картки з уривками Вікіпедії (Gemini читає лише уривки).
        → {checks:[{i, st:"ok"|"doubt"|"nf", why, title, url}]}. Ліміт: AI_CHECK_DAY (20) на пристрій за добу, денна стеля AI_CHECK_CAP (400).
   GET  /api/stress?l=uk&w=слово|слово — наголоси з першого речення статей Вікіпедії (для озвучки). → {map:{слово: "сло́во"}} (кеш 30 днів).
   Текст Вікіпедії — CC BY-SA: сайт показує назву статті й посилання. */
const WIKI_LANGS = new Set(["uk", "ru", "en", "pl", "de", "nl", "cs"]);
const WIKI_UA = { "user-agent": "ZgrayaBot/1.0 (https://zgraya.org; zgraya.org@gmail.com)", "api-user-agent": "ZgrayaBot/1.0 (https://zgraya.org)" };
const wikiApi = (lang, params) => fetch(`https://${lang}.wikipedia.org/w/api.php?` + new URLSearchParams(Object.assign({ format: "json", formatversion: "2", utf8: "1", origin: "*" }, params)), { headers: WIKI_UA, cf: { cacheTtl: 86400, cacheEverything: true } }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
const deacc = (s) => String(s).normalize("NFD").replace(/[\u0300\u0301]/g, "").normalize("NFC").toLowerCase(); /* лише знаки наголосу: й, ї лишаються */

async function aiCheck(req, env) {
  const raw = await req.text();
  if (raw.length > 40000) return json(req, { error: "too big" }, 413);
  let b; try { b = JSON.parse(raw); } catch { return empty(req, 400); }
  const cards = Array.isArray(b && b.cards) ? b.cards.filter((c) => Array.isArray(c) && typeof c[0] === "string" && typeof c[1] === "string").slice(0, 25).map((c) => [c[0].slice(0, 300), c[1].slice(0, 200)]) : [];
  const dev = typeof b.dev === "string" && /^[A-Za-z0-9]{8,40}$/.test(b.dev) ? b.dev : "";
  const lang = WIKI_LANGS.has(b.lang) ? b.lang : "uk", ui = { uk: "українською", ru: "русском", en: "English" }[b.ui] || "українською";
  if (cards.length < 1 || !dev) return json(req, { error: "bad request" }, 400);
  if (!env.GEMINI_KEY) return json(req, { error: "unavailable" }, 503);
  const day = new Date().toISOString().slice(0, 10);
  await env.DB.prepare("create table if not exists ai_quota (day text not null, k text not null, n integer not null default 0, primary key (day, k))").run();
  const used = await env.DB.prepare("select n from ai_quota where day = ? and k = ?").bind(day, "c:" + dev).first();
  const tot = await env.DB.prepare("select n from ai_quota where day = ? and k = ?").bind(day, "check:all").first();
  if (used && used.n >= (Number(env.AI_CHECK_DAY) || 20)) return json(req, { error: "limit" }, 429);
  if (tot && tot.n >= (Number(env.AI_CHECK_CAP) || 400)) return json(req, { error: "budget" }, 503);
  /* 1) пошук статті для кожної картки */
  const clean = (s) => s.replace(/\{[^}]*\}|[*_^#|]/g, " ").replace(/\s+/g, " ").trim();
  const found = await Promise.all(cards.map(([q, a]) => wikiApi(lang, { action: "query", list: "search", srsearch: clean(a + " " + q).slice(0, 250), srlimit: "1", srprop: "" })
    .then((d) => (d.query && d.query.search && d.query.search[0] ? d.query.search[0].title : ""))));
  const titles = [...new Set(found.filter(Boolean))];
  /* 2) вступ статей (по 20 за запит) */
  const ext = {};
  for (let i = 0; i < titles.length; i += 20) {
    const d = await wikiApi(lang, { action: "query", prop: "extracts", exintro: "1", explaintext: "1", exlimit: "20", redirects: "1", titles: titles.slice(i, i + 20).join("|") });
    const norm = {}; ((d.query && d.query.redirects) || []).concat((d.query && d.query.normalized) || []).forEach((r) => (norm[r.to] = r.from));
    ((d.query && d.query.pages) || []).forEach((pg) => { if (pg.extract) { ext[pg.title] = pg.extract.slice(0, 900); if (norm[pg.title]) ext[norm[pg.title]] = ext[pg.title]; } });
  }
  const lines = cards.map(([q, a], i) => `${i + 1}. Питання: ${clean(q)}\n   Відповідь картки: ${clean(a)}\n   Уривок «${found[i] || "—"}»: ${found[i] && ext[found[i]] ? ext[found[i]].replace(/\s+/g, " ") : "немає"}`);
  const sys = "Ти перевіряєш навчальні картки за уривками з Вікіпедії. Спирайся ЛИШЕ на подані уривки, нічого не вигадуй. " +
    "Для кожної картки поверни рядок: номер | статус | причина. Статус: ok — уривок підтверджує відповідь; doubt — уривок прямо суперечить відповіді картки; nf — уривок не про це або в ньому немає потрібного факту. " +
    `Причину (до 15 слів) пиши ${ui}; для doubt — назви, що саме сказано в уривку. Без вступу й markdown.`;
  let r;
  try {
    r = await fetch(`${env.AI_BASE || "https://generativelanguage.googleapis.com"}/v1beta/models/${encodeURIComponent(env.AI_MODEL || "gemini-flash-latest")}:generateContent`, {
      method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_KEY },
      body: JSON.stringify({ system_instruction: { parts: [{ text: sys }] }, contents: [{ role: "user", parts: [{ text: lines.join("\n\n") }] }], generationConfig: { temperature: 0, maxOutputTokens: 4096, thinkingConfig: { thinkingBudget: 0 } } }),
    });
  } catch (e) { return json(req, { error: "unavailable" }, 503); }
  if (!r.ok) return json(req, { error: "unavailable" }, 503);
  const out = await r.json().catch(() => ({}));
  const cand = out && out.candidates && out.candidates[0];
  const text = cand && cand.content && Array.isArray(cand.content.parts) ? cand.content.parts.map((p) => p.text || "").join("") : "";
  const checks = [];
  for (const l of text.split(/\r?\n/)) {
    const m = l.match(/^\s*(\d+)\s*[.|)]?\s*\|\s*(ok|doubt|nf)\s*\|?\s*(.*)$/i);
    if (!m) continue;
    const i = +m[1] - 1; if (i < 0 || i >= cards.length) continue;
    const st = m[2].toLowerCase(), t = found[i] || "";
    checks.push({ i, st: t ? st : "nf", why: m[3].trim().slice(0, 200), title: t, url: t ? `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(t.replace(/ /g, "_"))}` : "" });
  }
  await env.DB.batch([
    env.DB.prepare("insert into ai_quota (day, k, n) values (?, ?, 1) on conflict(day, k) do update set n = n + 1").bind(day, "c:" + dev),
    env.DB.prepare("insert into ai_quota (day, k, n) values (?, ?, 1) on conflict(day, k) do update set n = n + 1").bind(day, "check:all"),
  ]);
  return json(req, { checks, lang }, 200, { "cache-control": "no-store" });
}

async function stress(req, env, ctx, url) {
  const lang = WIKI_LANGS.has(url.searchParams.get("l")) ? url.searchParams.get("l") : "uk";
  const words = [...new Set(String(url.searchParams.get("w") || "").split("|").map((w) => w.trim()).filter((w) => w && w.length <= 60))].slice(0, 25);
  if (!words.length) return json(req, { map: {} });
  const cache = caches.default, ck = new Request("https://stress-cache.zgraya.org/v2/" + lang + "/" + encodeURIComponent(words.join("|")));
  const hit = await cache.match(ck);
  if (hit) { const h = new Headers(hit.headers); for (const [k, v] of Object.entries(cors(req))) h.set(k, v); return new Response(hit.body, { status: hit.status, headers: h }); }
  const map = {};
  /* вступи статей (exintro), де в першому реченні стоять наголоси: «Залі́зо», «Ки́їв» */
  for (let i = 0; i < words.length; i += 20) {
    const part = words.slice(i, i + 20);
    const d = await wikiApi(lang, { action: "query", prop: "extracts", exintro: "1", explaintext: "1", exsentences: "1", exlimit: "20", redirects: "1", titles: part.join("|") });
    const pages = (d.query && d.query.pages) || [];
    const back = {}; ((d.query && d.query.normalized) || []).concat((d.query && d.query.redirects) || []).forEach((r) => { back[r.to] = (back[r.from] || r.from); });
    for (const pg of pages) {
      if (!pg.extract) continue;
      const toks = (pg.extract.slice(0, 300).match(/[\p{L}́'’ʼ-]+/gu) || []).filter((t) => t.includes("́"));
      const term = back[pg.title] || pg.title;
      for (const w of String(term).split(/\s+/)) {
        const k = deacc(w); if (!k || map[k]) continue;
        const t = toks.find((x) => deacc(x) === k);
        if (t) map[k] = t.toLowerCase();
      }
    }
  }
  const res = json(req, { map }, 200, { "cache-control": "public, max-age=2592000" });
  ctx.waitUntil(cache.put(ck, res.clone()));
  return res;
}

/* ---------- синхронізація пристроїв «Зв'язати пристрої» (Pro, 06.12.2026) ----------
   Клієнт шифрує пакет на пристрої (AES-GCM, ключ лишається на пристроях) і надсилає лише шифротекст.
   id = SHA-256(ключ|"id"), токен запису wt = SHA-256(ключ|"w"); сервер зберігає SHA-256(wt), версію й час.
   Прочитати вміст сервер не може. Таблиця D1: sync(id, wh, data, ver, ts). */
const SYNC_MAX = 400000;
const sha256 = async (s) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
async function syncGet(req, env, id) {
  if (!/^[0-9a-f]{64}$/.test(id)) return json(req, { error: "bad" }, 400);
  const r = await env.DB.prepare("select data, ver, ts from sync where id = ?").bind(id).first();
  if (!r) return json(req, { error: "none" }, 404, { "cache-control": "no-store" });
  return json(req, { data: r.data, ver: r.ver, ts: r.ts }, 200, { "cache-control": "no-store" });
}
async function syncPut(req, env, id) {
  if (!/^[0-9a-f]{64}$/.test(id)) return json(req, { error: "bad" }, 400);
  if (+(req.headers.get("content-length") || 0) > SYNC_MAX + 4000) return json(req, { error: "too_big" }, 413);
  let b; try { b = await req.json(); } catch { return json(req, { error: "bad" }, 400); }
  const { data, ver, wt } = b || {};
  if (typeof data !== "string" || !data || data.length > SYNC_MAX || !/^[A-Za-z0-9+/=_-]+$/.test(data) || typeof wt !== "string" || !/^[0-9a-f]{64}$/.test(wt)) return json(req, { error: "bad" }, 400);
  const wh = await sha256(wt), now = Date.now();
  const cur = await env.DB.prepare("select wh, ver, ts from sync where id = ?").bind(id).first();
  if (!cur) {
    await env.DB.prepare("insert into sync (id, wh, data, ver, ts) values (?, ?, ?, 1, ?)").bind(id, wh, data, now).run();
    return json(req, { ok: true, ver: 1, ts: now }, 200, { "cache-control": "no-store" });
  }
  if (cur.wh !== wh) return json(req, { error: "forbidden" }, 403);
  if ((ver | 0) !== cur.ver) return json(req, { error: "conflict", ver: cur.ver }, 409, { "cache-control": "no-store" });
  if (now - cur.ts < 1500) return json(req, { error: "slow_down" }, 429);
  const r = await env.DB.prepare("update sync set data = ?, ver = ver + 1, ts = ? where id = ? and ver = ?").bind(data, now, id, cur.ver).run();
  if (!r.meta || !r.meta.changes) return json(req, { error: "conflict" }, 409);
  return json(req, { ok: true, ver: cur.ver + 1, ts: now }, 200, { "cache-control": "no-store" });
}

/** Ключ тижня для безкоштовного ліміту: «W» + дата понеділка (UTC), 11 знаків — purge() відрізняє його від доби й місяця. */
function weekKey(now = Date.now()) {
  const d = new Date(now); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return "W" + d.toISOString().slice(0, 10);
}
/* 23.12.2026: відбитки IP й лічильники минулих діб, тижнів і місяців та прострочені лічильники кодів видаляємо (так обіцяє політика).
   Не частіше ніж раз на годину на екземпляр worker і у фоні, щоб не гальмувати запит. */
let purgedAt = 0;
function purge(env, ctx) {
  const now = Date.now();
  if (!env.DB || now - purgedAt < 36e5) return;
  purgedAt = now;
  const day = new Date(now).toISOString().slice(0, 10);
  const run = (sql, ...a) => env.DB.prepare(sql).bind(...a).run().catch(() => {}); /* таблиці ще може не бути */
  const p = Promise.all([
    run("delete from ai_quota where (length(day) = 10 and day < ?) or (length(day) = 7 and day < ?) or (length(day) = 11 and day < ?)", day, day.slice(0, 7), weekKey(now)),
    run("delete from redeem_tries where exp < ?", now),
  ]);
  if (ctx && ctx.waitUntil) ctx.waitUntil(p);
}

export default {
  async fetch(req, env, ctx) {
    purge(env, ctx);
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return empty(req, 204);
    try {
      { const r = await authRoute(req, env, url, json, authorized); if (r) return r; }
      if (url.pathname === "/api/e" && req.method === "POST") return await collect(req, env);
      if (url.pathname === "/api/fb" && req.method === "POST") return await feedback(req, env);
      if (url.pathname === "/api/s" && req.method === "POST") return await shorten(req, env);
      if (url.pathname === "/api/tts" && req.method === "GET") return await tts(req, env, ctx, url);
      if (url.pathname === "/api/ai/cards" && req.method === "POST") return await aiCards(req, env);
      if (url.pathname === "/api/ai/check" && req.method === "POST") return await aiCheck(req, env);
      if (url.pathname === "/api/stress" && req.method === "GET") return await stress(req, env, ctx, url);
      if ((url.pathname === "/api/i18n" || url.pathname.startsWith("/api/i18n/")) && req.method === "GET") return await i18nRoute(req, env, ctx, url, json);
      if (url.pathname === "/api/pics/missing" && req.method === "POST") return await picsMissing(req, env);
      if (url.pathname.startsWith("/api/sync/") && req.method === "GET") return await syncGet(req, env, url.pathname.slice(10));
      if (url.pathname.startsWith("/api/sync/") && req.method === "POST") return await syncPut(req, env, url.pathname.slice(10));
      if (url.pathname.startsWith("/api/s/") && req.method === "GET") return await resolve(req, env, url.pathname.slice(7));
      if ((url.pathname === "/api/stats" || url.pathname === "/api/fb" || url.pathname === "/api/pics/missing") && req.method === "GET") {
        if (!env.STATS_KEY) return json(req, { error: "STATS_KEY is not configured" }, 503);
        if (!(await authorized(req, env))) return json(req, { error: "unauthorized" }, 401);
        if (url.pathname === "/api/pics/missing") return await picsMissingList(req, env, url);
        return url.pathname === "/api/fb" ? await feedbackList(req, env, url) : await stats(req, env, url);
      }
      if (url.pathname === "/voices" && req.method === "GET") return new Response(VOICES_PAGE, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
      if (url.pathname === "/") return json(req, { ok: true, service: "zgraya-api" });
      return json(req, { error: "not found" }, 404);
    } catch (err) {
      console.error("api error", err && err.stack || err);
      return json(req, { error: "server error" }, 500);
    }
  },
};
