/* Зграя — вхід дорослих і серверний Pro (20.12.2026, ТЗ: tech/auth/TZ-vkhid-doroslykh.md).

   Хто входить: лише дорослі (батьки, репетитори, повнолітні учні) — Google або Telegram, без пароля.
   Дитина не входить: її пристрій приєднують до дорослого кодом/QR, і він бере Pro дорослого.
   Сервер не зберігає ні пошти, ні імені, ні номера: лише HMAC від ідентифікатора Google/Telegram.

   Секрети/змінні worker:
     AUTH_SECRET       — обов'язково, довгий випадковий рядок (підпис квитків і хеші ідентифікаторів)
     GOOGLE_CLIENT_ID  — OAuth Client ID (Web) з Google Cloud; без нього кнопки Google немає
     TG_BOT_TOKEN      — токен @zgraya_org_bot; без нього входу через Telegram немає
     TG_BOT_NAME       — ім'я бота без @ (за замовчуванням zgraya_org_bot)
     TRIAL_DAYS (14), FAMILY_MAX (5 пристроїв дітей з Pro), FAMILY_FREE_MAX (2 без Pro),
     REDEEM_TRIES (20) — скільки невдалих кодів з однієї адреси за 15 хв,
     LEGACY_CODES_UNTIL (2026-12-31) — до цієї дати ще приймаються старі коди ZGFRND-/ZGPRO- (кожен один раз)

   Маршрути:
     GET  /api/auth/config                 → {google, tg, trialDays}
     POST /api/auth/google  {cred, did, role, adult:true}  або {gc, nonce, did, role, adult:true} після redirect
     POST /api/auth/tg/start {did, adult}  → посилання t.me/<бот>?start=L<token>;  POST /api/auth/tg/poll {token, did, role, adult}
     POST /api/tg/hook                     ← вебхук бота (заголовок X-Telegram-Bot-Api-Secret-Token)
     POST /api/auth/google/redirect        ← форма від Google (телефон), 303 на сайт з ?gc= або ?gce=1
     POST /api/auth/telegram {widget|init, did, role, adult:true}
     POST /api/auth/me      (Bearer)       → свіжий квиток і стан
     POST /api/pro/trial    (Bearer, дорослий) → пробний період, один раз на обліковий запис
     POST /api/pro/redeem   {code, did, move?} (Bearer необов'язково) → код Pro або код приєднання дитини
     POST /api/family/code  (Bearer, дорослий) → {code, exp}: код на 15 хв для пристрою дитини
     GET  /api/family       (Bearer, дорослий) → пристрої дітей
     POST /api/family/remove {id} (Bearer, дорослий)
     POST /api/admin/codes  {n, days, note} (Bearer STATS_KEY) → нові одноразові коди Pro
   Квиток: base64url(JSON).base64url(HMAC-SHA256), живе 7 днів; /api/auth/me оновлює його й прострочений (до 90 днів), якщо пристрій ще є в D1. */

const DAY = 86400000;
const TICKET_TTL = 7 * DAY;
const enc = new TextEncoder();
const b64u = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => Uint8Array.from(atob(String(s).replace(/-/g, "+").replace(/_/g, "/") + "===".slice((String(s).length + 3) % 4)), (c) => c.charCodeAt(0));
const hexOf = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const DID = /^[A-Za-z0-9_-]{8,64}$/;
const ROLES = new Set(["parent", "tutor", "student"]);

async function hmacKey(secret) {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
async function hmac(secret, msg) { return new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), typeof msg === "string" ? enc.encode(msg) : msg)); }
function sameBytes(a, b) { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a[i] ^ b[i]; return x === 0; }
const rnd = (n) => b64u(crypto.getRandomValues(new Uint8Array(n)));

/* ---------- схема D1 ---------- */
const SCHEMA = [
  "create table if not exists accounts (id text primary key, prov text not null, sub text not null, role text not null default '', created integer not null, trial_start integer not null default 0, pro_until integer not null default 0, plan text not null default '', seen integer not null default 0, unique (prov, sub))",
  "create table if not exists devices (id text primary key, acct text not null default '', kind text not null, label text not null default '', pro_until integer not null default 0, created integer not null, seen integer not null default 0)",
  "create index if not exists devices_acct on devices (acct)",
  "create table if not exists join_codes (code text primary key, acct text not null, exp integer not null)",
  "create table if not exists redeem_tries (k text primary key, n integer not null, exp integer not null)",
  "create table if not exists auth_codes (code text primary key, cred text not null, exp integer not null)",
  "create table if not exists tg_logins (token text primary key, did text not null, exp integer not null, tg text not null default '')",
  "create table if not exists pro_codes (code text primary key, days integer not null, note text not null default '', created integer not null, used_by text not null default '', used_at integer not null default 0)",
];
let schemaReady = false;
async function ensure(env) {
  if (schemaReady) return;
  await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s)));
  schemaReady = true;
}

/* ---------- квиток ---------- */
async function sign(env, payload) {
  const body = b64u(enc.encode(JSON.stringify(payload)));
  return body + "." + b64u(await hmac(env.AUTH_SECRET, body));
}
export async function readTicket(req, env, grace = 0) {
  if (!env.AUTH_SECRET) return null;
  const t = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const m = t.match(/^([A-Za-z0-9_-]{10,2000})\.([A-Za-z0-9_-]{20,100})$/);
  if (!m) return null;
  try {
    if (!sameBytes(await hmac(env.AUTH_SECRET, m[1]), unb64u(m[2]))) return null;
    const p = JSON.parse(new TextDecoder().decode(unb64u(m[1])));
    return p && p.x + grace > Date.now() ? p : null;
  } catch (e) { return null; }
}
/** Для інших маршрутів (наприклад, ліміти AI): чи діє Pro за підписаним квитком. */
export async function ticketPro(req, env) {
  return !!(await ticketPool(req, env));
}
/** Спільний ліміт AI для Pro (рішення власника 20.12): чий пул рахувати — родини (акаунт дорослого
    і всі під'єднані пристрої дітей) або, якщо Pro лише на пристрої (старий код без входу), цього пристрою. null — Pro немає. */
export async function ticketPool(req, env) {
  const p = await readTicket(req, env);
  if (!p || !(Math.max(p.pu || 0, p.te || 0) > Date.now())) return null;
  /* від'єднаний пристрій: квиток підписано на 7 днів, але рядка в devices уже немає (або він в іншій родині) */
  const dev = await env.DB.prepare("select acct from devices where id = ?").bind(p.d || "").first();
  if (!dev || (dev.acct || "") !== (p.a || "")) return null;
  return p.a ? "a:" + p.a : p.d ? "d:" + p.d : null;
}
const trialDays = (env) => Number(env.TRIAL_DAYS) || 14;
const trialEnd = (env, a) => (a && a.trial_start ? a.trial_start + trialDays(env) * DAY : 0);
/* пристрої дітей у родині (рішення власника 20.12): безкоштовно 2, з Pro (зокрема пробним) 5 */
const familyPro = (env) => Number(env.FAMILY_MAX) || 5;
const familyFree = (env) => Number(env.FAMILY_FREE_MAX) || 2;
const familyMax = (env, a) => (a && Math.max(a.pro_until || 0, trialEnd(env, a)) > Date.now() ? familyPro(env) : familyFree(env));

async function issue(req, env, json, did) {
  /* збирає стан із D1 і видає свіжий квиток для пристрою did */
  const dev = await env.DB.prepare("select * from devices where id = ?").bind(did).first();
  if (!dev) return json(req, { error: "device" }, 401);
  const acct = dev.acct ? await env.DB.prepare("select * from accounts where id = ?").bind(dev.acct).first() : null;
  if (dev.acct && !acct) return json(req, { error: "device" }, 401);
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("update devices set seen = ? where id = ?").bind(now, did),
    ...(acct ? [env.DB.prepare("update accounts set seen = ? where id = ?").bind(now, acct.id)] : []),
  ]);
  const st = {
    k: dev.kind,                               // adult | kid | dev
    r: acct ? acct.role : "",
    pu: Math.max(acct ? acct.pro_until : 0, dev.pro_until || 0),
    te: trialEnd(env, acct),
    tu: acct ? !!acct.trial_start : false,     // пробний уже використано
    plan: acct ? acct.plan : "",
  };
  const ticket = await sign(env, Object.assign({ a: acct ? acct.id : "", d: did, x: now + TICKET_TTL }, st));
  return json(req, { ok: true, ticket, st: Object.assign({ x: now + TICKET_TTL }, st) }, 200, { "cache-control": "no-store" });
}

async function body(req, max = 8000) {
  const t = await req.text();
  if (t.length > max) return null;
  try { return JSON.parse(t); } catch (e) { return null; }
}

/* ---------- Google: перевірка ID-токена (RS256, ключі Google) ---------- */
async function googleKeys() {
  const r = await fetch("https://www.googleapis.com/oauth2/v3/certs", { cf: { cacheTtl: 3600, cacheEverything: true } });
  if (!r.ok) throw new Error("google certs " + r.status);
  return (await r.json()).keys || [];
}
async function verifyGoogle(env, cred) { const c = await googleClaims(env, cred); return c && c.sub ? String(c.sub) : null; }
async function googleClaims(env, cred) {
  const parts = String(cred || "").split(".");
  if (parts.length !== 3) return null;
  const head = JSON.parse(new TextDecoder().decode(unb64u(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(unb64u(parts[1])));
  if (head.alg !== "RS256") return null;
  const jwk = (await googleKeys()).find((k) => k.kid === head.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, unb64u(parts[2]), enc.encode(parts[0] + "." + parts[1]));
  if (!ok) return null;
  if (claims.aud !== env.GOOGLE_CLIENT_ID) return null;
  if (claims.iss !== "accounts.google.com" && claims.iss !== "https://accounts.google.com") return null;
  if (!(claims.exp * 1000 > Date.now())) return null;
  return claims;
}

/* ---------- Google на телефоні: ux_mode redirect (20.12) ----------
   Google надсилає форму (credential) сюди, ми перевіряємо токен, кладемо його на 2 хвилини під одноразовим кодом
   і повертаємо людину на сайт: ?gc=код. Сайт міняє код на квиток через /api/auth/google {gc, nonce, did, role, adult}.
   nonce сайт задав до входу, він є в токені: чужий код без свого nonce не спрацює. */
async function googleRedirect(req, env) {
  const site = (env.SITE_URL || "https://zgraya.org/").replace(/\/?$/, "/");
  const back = (q) => new Response(null, { status: 303, headers: { location: site + "?" + q, "cache-control": "no-store", "referrer-policy": "no-referrer" } });
  let cred = "";
  try { const t = await req.text(); if (t.length < 8000) cred = new URLSearchParams(t).get("credential") || ""; } catch (e) {}
  let claims = null;
  try { claims = env.GOOGLE_CLIENT_ID && cred ? await googleClaims(env, cred) : null; } catch (e) { console.error("auth google redirect", e && e.message); }
  if (!claims || !claims.sub || !claims.nonce) return back("gce=1");
  const code = rnd(18), now = Date.now();
  await env.DB.batch([
    env.DB.prepare("delete from auth_codes where exp < ?").bind(now),
    env.DB.prepare("insert into auth_codes (code, cred, exp) values (?, ?, ?)").bind(code, cred, now + 120000),
  ]);
  return back("gc=" + encodeURIComponent(code));
}
async function takeGoogleCode(env, code, nonce) {
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(String(code || "")) || !/^[0-9a-f]{16,64}$/.test(String(nonce || ""))) return null;
  const row = await env.DB.prepare("select cred, exp from auth_codes where code = ?").bind(code).first();
  if (!row) return null;
  await env.DB.prepare("delete from auth_codes where code = ?").bind(code).run();
  if (!(row.exp > Date.now())) return null;
  const c = await googleClaims(env, row.cred);
  return c && c.sub && c.nonce === nonce ? String(c.sub) : null;
}

/* ---------- Telegram: віджет входу або Mini App (initData) ---------- */
function checkString(obj) {
  return Object.keys(obj).filter((k) => k !== "hash" && obj[k] !== undefined && obj[k] !== null).sort().map((k) => k + "=" + obj[k]).join("\n");
}
async function verifyTelegram(env, b) {
  const token = env.TG_BOT_TOKEN;
  if (!token) return null;
  let data, secret;
  if (typeof b.init === "string" && b.init.length < 4096) {            // Mini App
    data = Object.fromEntries(new URLSearchParams(b.init));
    secret = await hmac("WebAppData", token);
  } else if (b.widget && typeof b.widget === "object") {                // Login Widget
    data = {};
    for (const k of ["id", "first_name", "last_name", "username", "photo_url", "auth_date", "hash"]) if (b.widget[k] !== undefined) data[k] = String(b.widget[k]);
    secret = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(token)));
  } else return null;
  if (!/^[0-9a-f]{64}$/.test(data.hash || "")) return null;
  const sig = await crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), enc.encode(checkString(data)));
  if (hexOf(sig) !== data.hash) return null;
  if (!(Number(data.auth_date) * 1000 > Date.now() - DAY)) return null;  // не старше доби
  let id = data.id;
  if (!id && data.user) { try { id = JSON.parse(data.user).id; } catch (e) {} }
  return id ? String(id) : null;
}

/* ---------- вхід ---------- */
async function login(req, env, json, prov) {
  const b = await body(req);
  if (!b || !DID.test(b.did || "")) return json(req, { error: "bad request" }, 400);
  if (b.adult !== true) return json(req, { error: "adult" }, 400);   // вхід лише для дорослих (18+), підтвердження на екрані
  let sub = null;
  try { sub = prov === "google" ? (!env.GOOGLE_CLIENT_ID ? null : b.gc ? await takeGoogleCode(env, b.gc, b.nonce) : await verifyGoogle(env, b.cred)) : await verifyTelegram(env, b); }
  catch (e) { console.error("auth", prov, e && e.message); return json(req, { error: "unavailable" }, 503); }
  if (!sub) return json(req, { error: "denied" }, 401);
  return finishLogin(req, env, json, prov, sub, b.did, b.role);
}
async function finishLogin(req, env, json, prov, sub, did, roleIn) {
  const b = { did };
  const sh = hexOf(await hmac(env.AUTH_SECRET, prov + ":" + sub));
  const role = ROLES.has(roleIn) ? roleIn : "";
  const now = Date.now();
  let acct = await env.DB.prepare("select id from accounts where prov = ? and sub = ?").bind(prov, sh).first();
  if (!acct) {
    acct = { id: "a" + rnd(12) };
    await env.DB.prepare("insert into accounts (id, prov, sub, role, created) values (?, ?, ?, ?, ?) on conflict(prov, sub) do nothing").bind(acct.id, prov, sh, role, now).run();
    acct = await env.DB.prepare("select id from accounts where prov = ? and sub = ?").bind(prov, sh).first();
  } else if (role) await env.DB.prepare("update accounts set role = ? where id = ?").bind(role, acct.id).run();
  /* пристрій дорослого: якщо цей did уже був пристроєм дитини іншого дорослого — переносимо */
  await env.DB.prepare("insert into devices (id, acct, kind, created) values (?, ?, 'adult', ?) on conflict(id) do update set acct = excluded.acct, kind = 'adult'").bind(b.did, acct.id, now).run();
  return issue(req, env, json, b.did);
}

/* ---------- Telegram через бота (20.12, рішення власника: без введення номера телефону) ----------
   1) сайт: POST /api/auth/tg/start {did, adult:true} → {token, link: t.me/<бот>?start=L<token>} (10 хв)
   2) людина тисне «Start» у боті; Telegram шле оновлення на /api/tg/hook (секрет у заголовку) → записуємо id Telegram
   3) сайт: POST /api/auth/tg/poll {token, did, role, adult:true} → квиток (той самий обліковий запис, що й через віджет).
   Вебхук ставимо самі, лише якщо в бота його ще немає або він уже наш (getUpdates іншої програми не ламаємо). */
const botName = (env) => env.TG_BOT_NAME || "zgraya_org_bot";
const hookPath = "/api/tg/hook";
const hookSecret = async (env) => hexOf(await hmac(env.AUTH_SECRET, "tg-webhook")).slice(0, 48);
let hookOk = false;
async function tgApi(env, method, payload) {
  try {
    const r = await fetch("https://api.telegram.org/bot" + env.TG_BOT_TOKEN + "/" + method, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload || {}) });
    return await r.json();
  } catch (e) { console.error("tg api", method, e && e.message); return { ok: false }; }
}
async function ensureHook(env, origin) {
  if (hookOk || !env.TG_BOT_TOKEN) return hookOk;
  const want = origin + hookPath;
  const info = await tgApi(env, "getWebhookInfo");
  const cur = info && info.result ? info.result.url || "" : null;
  if (cur === want) return (hookOk = true);
  if (cur === "" || (cur && cur.endsWith(hookPath))) {
    const r = await tgApi(env, "setWebhook", { url: want, secret_token: await hookSecret(env), allowed_updates: ["message"], drop_pending_updates: false });
    hookOk = !!(r && r.ok);
  } else console.error("tg webhook belongs to another app:", cur);
  return hookOk;
}
async function tgStart(req, env, json) {
  const b = await body(req);
  if (!b || !DID.test(b.did || "")) return json(req, { error: "bad request" }, 400);
  if (b.adult !== true) return json(req, { error: "adult" }, 400);
  if (!env.TG_BOT_TOKEN) return json(req, { error: "unavailable" }, 503);
  if (!(await ensureHook(env, new URL(req.url).origin))) return json(req, { error: "unavailable" }, 503);
  const token = rnd(18), now = Date.now();
  await env.DB.batch([
    env.DB.prepare("delete from tg_logins where exp < ?").bind(now),
    env.DB.prepare("insert into tg_logins (token, did, exp) values (?, ?, ?)").bind(token, b.did, now + 10 * 60000),
  ]);
  return json(req, { ok: true, token, link: "https://t.me/" + botName(env) + "?start=L" + token }, 200, { "cache-control": "no-store" });
}
async function tgPoll(req, env, json) {
  const b = await body(req);
  if (!b || !DID.test(b.did || "") || !/^[A-Za-z0-9_-]{16,40}$/.test(b.token || "")) return json(req, { error: "bad request" }, 400);
  if (b.adult !== true) return json(req, { error: "adult" }, 400);
  const row = await env.DB.prepare("select did, exp, tg from tg_logins where token = ?").bind(b.token).first();
  if (!row || row.did !== b.did || !(row.exp > Date.now())) return json(req, { error: "expired" }, 410);
  if (!row.tg) return json(req, { pending: true }, 200, { "cache-control": "no-store" });
  await env.DB.prepare("delete from tg_logins where token = ?").bind(b.token).run();
  return finishLogin(req, env, json, "telegram", row.tg, b.did, b.role);
}
async function tgHook(req, env) {
  const ok = () => new Response("ok");
  if (!env.TG_BOT_TOKEN || req.headers.get("x-telegram-bot-api-secret-token") !== (await hookSecret(env))) return new Response("forbidden", { status: 403 });
  let u = null; try { u = JSON.parse(await req.text()); } catch (e) { return ok(); }
  const m = u && u.message;
  if (!m || !m.from || !m.chat || m.chat.type !== "private" || typeof m.text !== "string") return ok();
  const site = (env.SITE_URL || "https://zgraya.org/").replace(/\/?$/, "/");
  const btn = (text) => ({ inline_keyboard: [[{ text, url: site + "#pro" }]] });
  const mt = m.text.match(/^\/start(?:@\w+)?\s+L([A-Za-z0-9_-]{16,40})$/);
  if (mt) {
    const r = await env.DB.prepare("update tg_logins set tg = ? where token = ? and exp > ? and tg = ''").bind(String(m.from.id), mt[1], Date.now()).run();
    const done = r && r.meta && r.meta.changes > 0;
    await tgApi(env, "sendMessage", done
      ? { chat_id: m.chat.id, text: "✅ Готово! Поверніться на сайт «Зграї» — вхід уже виконано.\nМи не отримуємо ні номера телефону, ні імені.", reply_markup: btn("Повернутися до Зграї") }
      : { chat_id: m.chat.id, text: "Посилання для входу застаріло. Натисніть «Увійти через Telegram» на сайті ще раз.", reply_markup: btn("Відкрити Зграю") });
    return ok();
  }
  if (/^\/start\b/.test(m.text)) await tgApi(env, "sendMessage", { chat_id: m.chat.id, text: "Привіт! Це бот «Зграї». Щоб увійти дорослим, натисніть «Увійти через Telegram» на сторінці Pro.", reply_markup: btn("Відкрити Зграю") });
  return ok();
}

async function requireAdult(req, env, json) {
  const p = await readTicket(req, env);
  if (!p || p.k !== "adult" || !p.a) return { err: json(req, { error: "login" }, 401) };
  return { p };
}

async function startTrial(req, env, json) {
  const { p, err } = await requireAdult(req, env, json);
  if (err) return err;
  const r = await env.DB.prepare("update accounts set trial_start = ? where id = ? and trial_start = 0").bind(Date.now(), p.a).run();
  const used = !(r.meta && r.meta.changes);
  const res = await issue(req, env, json, p.d);
  if (used) { const j = await res.json(); return json(req, Object.assign(j, { already: true }), res.status, { "cache-control": "no-store" }); }
  return res;
}

/* Старі коди ZGFRND-/ZGPRO- (генератор був у браузері): приймаємо до LEGACY_CODES_UNTIL і кожен лише раз. */
function legacyHash(s) { /* копія ZG.hash з js/core.js (djb2 → base36) */
  s = String(s); let h = 5381;
  for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/* ---------- перебір кодів (23.12.2026) ----------
   6 цифр — лише мільйон варіантів, тож з однієї адреси приймаємо REDEEM_TRIES невдалих спроб за 15 хв (стільки живе код).
   Спробу рахуємо до перевірки коду, щоб паралельні запити не проскочили; успішну повертаємо. IP не зберігаємо, лише HMAC. */
const TRY_WINDOW = 15 * 60000;
function ipNet(ip) { /* IPv6: одному абонентові дають цілу мережу /64, тому рахуємо її, а не окрему адресу */
  ip = String(ip || "");
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [a, z] = ip.toLowerCase().split("::"), l = a ? a.split(":") : [], r = z ? z.split(":") : [];
  const g = z === undefined ? l : l.concat(Array(Math.max(0, 8 - l.length - r.length)).fill("0"), r);
  return g.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":");
}
async function redeem(req, env, json) {
  const k = b64u(await hmac(env.AUTH_SECRET, "redeem|" + ipNet(req.headers.get("cf-connecting-ip")))).slice(0, 24), now = Date.now();
  await env.DB.prepare("delete from redeem_tries where exp < ?").bind(now).run();
  const t = await env.DB.prepare("insert into redeem_tries (k, n, exp) values (?, 1, ?) on conflict(k) do update set n = n + 1 returning n, exp").bind(k, now + TRY_WINDOW).first();
  if (t && t.n > (Number(env.REDEEM_TRIES) || 20)) return json(req, { error: "tries", wait: Math.max(1, Math.ceil((t.exp - now) / 60000)) }, 429, { "cache-control": "no-store" });
  const res = await redeemCode(req, env, json);
  /* код уже використано: збій лічильника не має перетворити успіх на помилку */
  if (res.ok) try { await env.DB.prepare("update redeem_tries set n = n - 1 where k = ? and n > 0").bind(k).run(); } catch (e) {}
  return res;
}

async function redeemCode(req, env, json) {
  const b = await body(req);
  if (!b || !DID.test(b.did || "")) return json(req, { error: "bad request" }, 400);
  const code = String(b.code || "").trim().toUpperCase().replace(/\s+/g, "");
  const now = Date.now();
  const tk = await readTicket(req, env);

  /* 1) код приєднання дитини: 6 цифр */
  if (/^\d{6}$/.test(code)) {
    const j = await env.DB.prepare("select acct, exp from join_codes where code = ?").bind(code).first();
    if (!j || j.exp < now) return json(req, { error: "code" }, 404);
    if (tk && tk.k === "adult") return json(req, { error: "adult_device" }, 409);   // дорослий пристрій не стає дитячим
    const fam = await env.DB.prepare("select * from accounts where id = ?").bind(j.acct).first();
    const max = familyMax(env, fam);
    const n = await env.DB.prepare("select count(*) as c from devices where acct = ? and kind = 'kid' and id <> ?").bind(j.acct, b.did).first();
    if (n && n.c >= max) return json(req, { error: "family_full", max }, 409);
    /* пристрій уже в іншого дорослого: змінюємо лише після згоди на самому пристрої (move), код лишається дійсним (26.12) */
    const cur = await env.DB.prepare("select acct, kind from devices where id = ?").bind(b.did).first();
    if (cur && cur.kind === "kid" && cur.acct && cur.acct !== j.acct && b.move !== true) return json(req, { error: "linked" }, 409);
    const label = ""; /* нік дитини не приймаємо, навіть якщо його надішле стара збірка сайту (23.12) */
    await env.DB.batch([
      env.DB.prepare("insert into devices (id, acct, kind, label, created) values (?, ?, 'kid', ?, ?) on conflict(id) do update set acct = excluded.acct, kind = 'kid', label = excluded.label").bind(b.did, j.acct, label, now),
      env.DB.prepare("delete from join_codes where code = ?").bind(code),
    ]);
    return issue(req, env, json, b.did);
  }

  /* 2) одноразовий код Pro: ZG-XXXX-XXXX (видає власник через /api/admin/codes) або старий ZGFRND-/ZGPRO- */
  let days = 0;
  const row = await env.DB.prepare("select days, used_by from pro_codes where code = ?").bind(code).first();
  if (row) {
    if (row.used_by) return json(req, { error: "used" }, 409);
    days = row.days;
  } else {
    const m = code.match(/^(ZGPRO|ZGFRND)-([A-Z0-9]{4})-([A-Z0-9]{4})$/);
    const until = Date.parse((env.LEGACY_CODES_UNTIL || "2026-12-31") + "T23:59:59Z");
    if (!m || !(now <= until)) return json(req, { error: "code" }, 404);
    const friend = m[1] === "ZGFRND";
    const want = friend ? legacyHash("F" + m[2]).slice(0, 4).toUpperCase() : legacyHash(m[2]).slice(0, 4).toUpperCase().padEnd(4, "0");
    if (want !== m[3]) return json(req, { error: "code" }, 404);
    days = friend ? 90 : 31;
    await env.DB.prepare("insert into pro_codes (code, days, note, created) values (?, ?, 'legacy', ?) on conflict(code) do nothing").bind(code, days, now).run();
  }
  const who = tk && tk.a ? tk.a : "d:" + b.did;
  const claim = await env.DB.prepare("update pro_codes set used_by = ?, used_at = ? where code = ? and used_by = ''").bind(who, now, code).run();
  if (!(claim.meta && claim.meta.changes)) return json(req, { error: "used" }, 409);
  if (tk && tk.a) {
    await env.DB.prepare("update accounts set pro_until = max(pro_until, ?) + ? where id = ?").bind(now, days * DAY, tk.a).run();
    return issue(req, env, json, tk.d);
  }
  /* без входу: Pro прив'язується до цього пристрою */
  await env.DB.prepare("insert into devices (id, kind, pro_until, created) values (?, 'dev', ?, ?) on conflict(id) do update set pro_until = max(devices.pro_until, ?) + ?")
    .bind(b.did, now + days * DAY, now, now, days * DAY).run();
  return issue(req, env, json, b.did);
}

async function familyCode(req, env, json) {
  const { p, err } = await requireAdult(req, env, json);
  if (err) return err;
  const now = Date.now(), exp = now + 15 * 60000;
  await env.DB.prepare("delete from join_codes where exp < ? or acct = ?").bind(now, p.a).run();
  for (let i = 0; i < 5; i++) {
    const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000;
    const code = String(n).padStart(6, "0");
    const r = await env.DB.prepare("insert into join_codes (code, acct, exp) values (?, ?, ?) on conflict(code) do nothing").bind(code, p.a, exp).run();
    if (r.meta && r.meta.changes) return json(req, { code, exp }, 200, { "cache-control": "no-store" });
  }
  return json(req, { error: "busy" }, 503);
}

async function familyList(req, env, json) {
  const { p, err } = await requireAdult(req, env, json);
  if (err) return err;
  const rows = await env.DB.prepare("select id, label, created, seen from devices where acct = ? and kind = 'kid' order by created").bind(p.a).all();
  const fam = await env.DB.prepare("select * from accounts where id = ?").bind(p.a).first();
  return json(req, { devices: (rows.results || []).map((d) => ({ ref: d.id, label: d.label, created: d.created, seen: d.seen })), max: familyMax(env, fam), free: familyFree(env), pro: familyPro(env) }, 200, { "cache-control": "no-store" });
}

async function familyRemove(req, env, json) {
  const { p, err } = await requireAdult(req, env, json);
  if (err) return err;
  const b = await body(req);
  if (!b || !DID.test(b.id || "")) return json(req, { error: "bad request" }, 400);
  await env.DB.prepare("delete from devices where id = ? and acct = ? and kind = 'kid'").bind(b.id, p.a).run();
  return json(req, { ok: true });
}

async function adminCodes(req, env, json, isOwner) {
  if (!(await isOwner(req, env))) return json(req, { error: "unauthorized" }, 401);
  const b = (await body(req)) || {};
  const n = Math.max(1, Math.min(200, Number(b.n) || 1)), days = Math.max(1, Math.min(366, Number(b.days) || 30));
  const note = String(b.note || "").slice(0, 60), now = Date.now(), A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const pick = (k) => Array.from(crypto.getRandomValues(new Uint8Array(k)), (x) => A[x % A.length]).join("");
  const codes = Array.from({ length: n }, () => "ZG-" + pick(4) + "-" + pick(4));
  await env.DB.batch(codes.map((c) => env.DB.prepare("insert into pro_codes (code, days, note, created) values (?, ?, ?, ?) on conflict(code) do nothing").bind(c, days, note, now)));
  return json(req, { codes, days, links: codes.map((c) => "https://zgraya.org/?pro=" + c) }, 200, { "cache-control": "no-store" });
}

/** Обробник усіх /api/auth/*, /api/pro/*, /api/family*, /api/admin/codes. Повертає null, якщо маршрут не наш. */
export async function authRoute(req, env, url, json, isOwner) {
  const p = url.pathname, M = req.method;
  if (p === hookPath && req.method === "POST") { if (!env.AUTH_SECRET) return new Response("forbidden", { status: 403 }); await ensure(env); return tgHook(req, env); }
  if (!(p.startsWith("/api/auth/") || p.startsWith("/api/pro/") || p === "/api/family" || p.startsWith("/api/family/") || p === "/api/admin/codes")) return null;
  if (p === "/api/auth/config" && M === "GET")
    return json(req, { google: env.GOOGLE_CLIENT_ID || null, tg: env.TG_BOT_TOKEN ? env.TG_BOT_NAME || "zgraya_org_bot" : null, trialDays: trialDays(env), ready: !!env.AUTH_SECRET }, 200, { "cache-control": "public, max-age=300" });
  if (!env.AUTH_SECRET) return json(req, { error: "auth not configured" }, 503);
  await ensure(env);
  if (p === "/api/auth/google/redirect" && M === "POST") return googleRedirect(req, env);
  if (p === "/api/auth/google" && M === "POST") return login(req, env, json, "google");
  if (p === "/api/auth/telegram" && M === "POST") return login(req, env, json, "telegram");
  if (p === "/api/auth/tg/start" && M === "POST") return tgStart(req, env, json);
  if (p === "/api/auth/tg/poll" && M === "POST") return tgPoll(req, env, json);
  if (p === "/api/auth/me" && M === "POST") {
    /* прострочений до 90 днів квиток теж можна оновити: відкликання — це видалення рядка devices */
    const t = await readTicket(req, env, 90 * DAY);
    if (!t) return json(req, { error: "login" }, 401);
    return issue(req, env, json, t.d);
  }
  if (p === "/api/pro/trial" && M === "POST") return startTrial(req, env, json);
  if (p === "/api/pro/redeem" && M === "POST") return redeem(req, env, json);
  if (p === "/api/family/code" && M === "POST") return familyCode(req, env, json);
  if (p === "/api/family" && M === "GET") return familyList(req, env, json);
  if (p === "/api/family/remove" && M === "POST") return familyRemove(req, env, json);
  if (p === "/api/admin/codes" && M === "POST") return adminCodes(req, env, json, isOwner);
  return json(req, { error: "not found" }, 404);
}

export const _test = { sign, readTicket, verifyTelegram, legacyHash, checkString, ipNet, ensure };
