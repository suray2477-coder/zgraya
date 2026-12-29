/* Тест worker-auth.js: node test/test-auth.mjs (без мережі; Google перевіряємо підробленим ключем) */
import { webcrypto } from "node:crypto";
import { fakeD1 } from "./fake-d1.mjs";
import { authRoute, ticketPro, _test } from "../worker-auth.js";
let fails = 0; const ok = (c, m) => { console.log((c ? "✓ " : "✗ ") + m); if (!c) fails++; };
const json = (req, data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers: Object.assign({ "content-type": "application/json" }, extra) });
const BOT = "123456:TESTTOKEN";
const env = { DB: fakeD1(), AUTH_SECRET: "s".repeat(40), GOOGLE_CLIENT_ID: "cid.apps.googleusercontent.com", TG_BOT_TOKEN: BOT, STATS_KEY: "owner", FAMILY_MAX: "2", FAMILY_FREE_MAX: "1", LEGACY_CODES_UNTIL: "2099-01-01" };
const isOwner = async (req) => (req.headers.get("authorization") || "") === "Bearer owner";
const call = async (path, body, tok, method) => {
  const req = new Request("https://api.test" + path, { method: method || (body ? "POST" : "GET"), headers: Object.assign({ "content-type": "application/json" }, tok ? { authorization: "Bearer " + tok } : {}), body: body ? JSON.stringify(body) : undefined });
  const r = await authRoute(req, env, new URL(req.url), json, isOwner);
  return { status: r.status, j: await r.json() };
};
const enc = new TextEncoder(), hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const hm = async (key, msg) => new Uint8Array(await crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", typeof key === "string" ? enc.encode(key) : key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), enc.encode(msg)));

/* --- Google: підроблений набір ключів --- */
const kp = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const jwk = Object.assign(await crypto.subtle.exportKey("jwk", kp.publicKey), { kid: "k1", alg: "RS256", use: "sig" });
const realFetch = globalThis.fetch;
const tgCalls = []; let tgHookUrl = "";
globalThis.fetch = async (u, o) => {
  u = String(u);
  if (u.includes("googleapis.com/oauth2/v3/certs")) return new Response(JSON.stringify({ keys: [jwk] }));
  if (u.startsWith("https://api.telegram.org/bot")) {
    const method = u.split("/").pop(), body = o && o.body ? JSON.parse(o.body) : {};
    tgCalls.push({ method, body });
    if (method === "getWebhookInfo") return new Response(JSON.stringify({ ok: true, result: { url: tgHookUrl } }));
    if (method === "setWebhook") { tgHookUrl = body.url; return new Response(JSON.stringify({ ok: true, result: true })); }
    return new Response(JSON.stringify({ ok: true, result: {} }));
  }
  return realFetch(u, o);
};
const b64u = (u8) => Buffer.from(u8).toString("base64url");
async function gToken(claims) {
  const h = b64u(enc.encode(JSON.stringify({ alg: "RS256", kid: "k1", typ: "JWT" }))), p = b64u(enc.encode(JSON.stringify(claims)));
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", kp.privateKey, enc.encode(h + "." + p)));
  return h + "." + p + "." + b64u(sig);
}
const now = Math.floor(Date.now() / 1000);
const good = await gToken({ iss: "https://accounts.google.com", aud: env.GOOGLE_CLIENT_ID, sub: "g-111", exp: now + 600, email: "x@y" });

let r = await call("/api/auth/config");
ok(r.j.google === env.GOOGLE_CLIENT_ID && r.j.tg === "zgraya_org_bot" && r.j.trialDays === 14, "config віддає Google client id і бота");
r = await call("/api/auth/google", { cred: good, did: "adultDevice01", role: "parent" });
ok(r.status === 400 && r.j.error === "adult", "без підтвердження 18+ вхід не проходить");
r = await call("/api/auth/google", { cred: await gToken({ iss: "https://accounts.google.com", aud: "other", sub: "g-111", exp: now + 600 }), did: "adultDevice01", adult: true });
ok(r.status === 401, "чужий aud відхилено");
r = await call("/api/auth/google", { cred: await gToken({ iss: "https://accounts.google.com", aud: env.GOOGLE_CLIENT_ID, sub: "g-111", exp: now - 10 }), did: "adultDevice01", adult: true });
ok(r.status === 401, "прострочений токен Google відхилено");
const forged = good.slice(0, -6) + (good.slice(-6, -5) === "A" ? "B" : "A") + good.slice(-5);
r = await call("/api/auth/google", { cred: forged, did: "adultDevice01", adult: true });
ok(r.status === 401, "зіпсований підпис Google відхилено");
r = await call("/api/auth/google", { cred: good, did: "adultDevice01", role: "parent", adult: true });
ok(r.status === 200 && r.j.st.k === "adult" && r.j.st.tu === false && !r.j.st.pu, "вхід через Google: дорослий, тріал не використано");
let T1 = r.j.ticket;
const rawRow = env.DB.raw.prepare("select sub from accounts").get();
ok(!JSON.stringify(rawRow).includes("g-111") && !JSON.stringify(env.DB.raw.prepare("select * from accounts").all()).includes("x@y"), "у D1 немає ні sub, ні пошти — лише хеш");

r = await call("/api/pro/trial", {}, T1);
ok(r.status === 200 && r.j.st.te > Date.now() + 13 * 864e5 && r.j.st.tu === true, "пробний період почався на сервері");
T1 = r.j.ticket;
ok(await ticketPro(new Request("https://x", { headers: { authorization: "Bearer " + T1 } }), env), "квиток дає Pro для лімітів AI");
r = await call("/api/pro/trial", {}, T1);
ok(r.j.already === true, "другий тріал на тому ж обліковому записі не стартує заново");

/* очищення сховища / новий браузер: новий did, той самий Google → той самий тріал */
r = await call("/api/auth/google", { cred: good, did: "freshBrowser99", adult: true });
ok(r.j.st.tu === true && r.j.st.te > 0, "новий браузер + той самий Google = тріал уже використано (не обнуляється)");

r = await call("/api/pro/trial", {}, null);
ok(r.status === 401, "без входу тріал не стартує");
const fake = T1.split(".")[0] + "." + "A".repeat(43);
r = await call("/api/pro/trial", {}, fake);
ok(r.status === 401, "квиток із чужим підписом відхилено");
ok(!(await ticketPro(new Request("https://x", { headers: { authorization: "Bearer " + fake } }), env)), "підроблений квиток не дає Pro для AI");

/* --- пристрій дитини --- */
r = await call("/api/family/code", {}, T1);
ok(/^\d{6}$/.test(r.j.code), "дорослий отримав 6-значний код для дитини");
const jc = r.j.code;
r = await call("/api/pro/redeem", { code: jc, did: "kidDevice0001", label: "Оля" });
ok(r.status === 200 && r.j.st.k === "kid" && r.j.st.te > Date.now(), "дитина приєдналась і бере Pro дорослого");
const KT = r.j.ticket;
r = await call("/api/pro/redeem", { code: jc, did: "kidDevice0002" });
ok(r.status === 404, "код приєднання одноразовий");
r = await call("/api/pro/trial", {}, KT);
ok(r.status === 401, "дитина не може сама почати тріал");
r = await call("/api/family/code", {}, KT);
ok(r.status === 401, "дитина не може видавати коди");
for (const d of ["kidDevice0002", "kidDevice0003"]) { const c = (await call("/api/family/code", {}, T1)).j.code; r = await call("/api/pro/redeem", { code: c, did: d }); }
ok(r.status === 409 && r.j.error === "family_full", "ліміт пристроїв дітей (FAMILY_MAX=2) працює");
r = await call("/api/family", null, T1);
ok(r.j.devices.length === 2 && r.j.devices[0].label === "" && !JSON.stringify(env.DB.raw.prepare("select * from devices").all()).includes("Оля"), "дорослий бачить пристрої дітей; нік дитини на сервері не зберігаємо");
ok(r.j.max === 2 && r.j.free === 1 && r.j.pro === 2, "з Pro (пробним) ліміт родини — FAMILY_MAX");
{ const a = await env.DB.prepare("select id, trial_start from accounts where trial_start > 0").first();
  await env.DB.prepare("update accounts set trial_start = 1 where id = ?").bind(a.id).run();
  r = await call("/api/family", null, T1);
  ok(r.j.max === 1, "без Pro ліміт родини — FAMILY_FREE_MAX");
  const c = (await call("/api/family/code", {}, T1)).j.code; r = await call("/api/pro/redeem", { code: c, did: "kidDevice0009" });
  ok(r.status === 409 && r.j.max === 1, "без Pro нові пристрої понад безкоштовний ліміт не під'єднуються");
  await env.DB.prepare("update accounts set trial_start = ? where id = ?").bind(a.trial_start, a.id).run(); }
r = await call("/api/family/remove", { id: "kidDevice0001" }, T1);
r = await call("/api/auth/me", {}, KT);
ok(r.status === 401, "вилучений пристрій дитини більше не оновлює квиток");

/* --- кодів Pro немає (27.12.2026) --- */
for (const [n, code] of ["ZG-ABCD-EFGH", "ZGFRND-AB12-0000", "ZGPRO-AB12-0000", ""].entries()) {
  r = await call("/api/pro/redeem", { code, did: "oldTester000" + n });
  ok(r.status === 404 && r.j.error === "code", "код Pro більше не приймається: " + (code || "порожній"));
}
ok((await authRoute(new Request("https://api.test/api/admin/codes", { method: "POST", headers: { authorization: "Bearer owner" }, body: "{}" }), env, new URL("https://api.test/api/admin/codes"), json)) === null, "маршруту видачі кодів немає");

/* --- Telegram --- */
const tw = { id: 777, first_name: "Мама", auth_date: String(now) };
const dcs = Object.keys(tw).sort().map((k) => k + "=" + tw[k]).join("\n");
tw.hash = hex(await hm(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(BOT))), dcs));
r = await call("/api/auth/telegram", { widget: tw, did: "tgDevice00001", adult: true, role: "tutor" });
ok(r.status === 200 && r.j.st.k === "adult" && r.j.st.r === "tutor", "вхід через Telegram Login Widget (репетитор)");
r = await call("/api/auth/telegram", { widget: Object.assign({}, tw, { id: 778 }), did: "tgDevice00002", adult: true });
ok(r.status === 401, "змінене поле Telegram відхилено");
const user = JSON.stringify({ id: 999, first_name: "Учень" });
const init = new URLSearchParams({ auth_date: String(now), query_id: "q1", user });
const idcs = [...init.keys()].sort().map((k) => k + "=" + init.get(k)).join("\n");
init.set("hash", hex(await hm(await hm("WebAppData", BOT), idcs)));
r = await call("/api/auth/telegram", { init: init.toString(), did: "miniApp000001", adult: true, role: "student" });
ok(r.status === 200 && r.j.st.r === "student", "вхід у Telegram Mini App (повнолітній учень)");
const oldTw = Object.assign({}, tw, { auth_date: String(now - 3 * 86400) });
const odcs = Object.keys(oldTw).filter((k) => k !== "hash").sort().map((k) => k + "=" + oldTw[k]).join("\n");
oldTw.hash = hex(await hm(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(BOT))), odcs));
r = await call("/api/auth/telegram", { widget: oldTw, did: "tgDevice00003", adult: true });
ok(r.status === 401, "застарілий (3 дні) вхід Telegram відхилено");

/* --- дорослий пристрій не стає дитячим --- */
const c2 = (await call("/api/family/code", {}, T1)).j.code;
r = await call("/api/pro/redeem", { code: c2, did: "adultDevice01" }, T1);
ok(r.status === 409, "дорослий пристрій не приєднується як дитячий");

/* --- Google на телефоні: redirect → одноразовий код → квиток (20.12) --- */
const N = "0123456789abcdef0123456789abcdef";
const form = async (cred) => {
  const req = new Request("https://api.test/api/auth/google/redirect", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ credential: cred, g_csrf_token: "x" }).toString() });
  return authRoute(req, env, new URL(req.url), json, isOwner);
};
let rr = await form(await gToken({ iss: "https://accounts.google.com", aud: env.GOOGLE_CLIENT_ID, sub: "g-222", exp: now + 600, nonce: N }));
const loc = rr.headers.get("location") || "";
ok(rr.status === 303 && /^https:\/\/zgraya\.org\/\?gc=[A-Za-z0-9_-]{16,40}$/.test(loc), "redirect: Google-форма → 303 на сайт з одноразовим кодом");
const gc = decodeURIComponent(loc.split("gc=")[1] || "");
r = await call("/api/auth/google", { gc, nonce: "ffffffffffffffffffffffffffffffff", did: "phoneDevice01", adult: true, role: "tutor" });
ok(r.status === 401, "redirect: код із чужим nonce не спрацьовує");
r = await call("/api/auth/google", { gc, nonce: N, did: "phoneDevice01", adult: true, role: "tutor" });
ok(r.status === 401, "redirect: код одноразовий (після невдалої спроби вже згорів)");
rr = await form(await gToken({ iss: "https://accounts.google.com", aud: env.GOOGLE_CLIENT_ID, sub: "g-222", exp: now + 600, nonce: N }));
const gc2 = decodeURIComponent((rr.headers.get("location") || "").split("gc=")[1] || "");
r = await call("/api/auth/google", { gc: gc2, nonce: N, did: "phoneDevice01", role: "tutor" });
ok(r.status === 400 && r.j.error === "adult", "redirect: без 18+ код не міняється");
rr = await form(await gToken({ iss: "https://accounts.google.com", aud: env.GOOGLE_CLIENT_ID, sub: "g-222", exp: now + 600, nonce: N }));
const gc3 = decodeURIComponent((rr.headers.get("location") || "").split("gc=")[1] || "");
r = await call("/api/auth/google", { gc: gc3, nonce: N, did: "phoneDevice01", adult: true, role: "tutor" });
ok(r.status === 200 && r.j.st.k === "adult" && r.j.st.r === "tutor", "redirect: правильний код + nonce = вхід дорослого");
r = await call("/api/auth/google", { gc: gc3, nonce: N, did: "phoneDevice02", adult: true });
ok(r.status === 401, "redirect: повторне використання коду відхилено");
rr = await form(await gToken({ iss: "https://accounts.google.com", aud: env.GOOGLE_CLIENT_ID, sub: "g-222", exp: now + 600 }));
ok(rr.status === 303 && /\?gce=1$/.test(rr.headers.get("location") || ""), "redirect: токен без nonce → помилка на сайті");
rr = await form(forged);
ok(rr.status === 303 && /\?gce=1$/.test(rr.headers.get("location") || ""), "redirect: зіпсований токен → помилка на сайті");

/* --- Telegram через бота: без номера телефону (20.12) --- */
r = await call("/api/auth/tg/start", { did: "botDevice0001" });
ok(r.status === 400 && r.j.error === "adult", "бот: без 18+ посилання не видається");
r = await call("/api/auth/tg/start", { did: "botDevice0001", adult: true });
ok(r.status === 200 && /^https:\/\/t\.me\/zgraya_org_bot\?start=L[A-Za-z0-9_-]{16,40}$/.test(r.j.link), "бот: сайт отримує посилання t.me/…?start=L…");
ok(tgHookUrl === "https://api.test/api/tg/hook" && tgCalls.some((c) => c.method === "setWebhook" && c.body.secret_token), "бот: вебхук поставлено на наш сервер із секретом");
const tok = r.j.token;
const secret = tgCalls.find((c) => c.method === "setWebhook").body.secret_token;
const hook = async (text, from, sec = secret) => {
  const req = new Request("https://api.test/api/tg/hook", { method: "POST", headers: Object.assign({ "content-type": "application/json" }, sec ? { "x-telegram-bot-api-secret-token": sec } : {}), body: JSON.stringify({ update_id: 1, message: { message_id: 1, from: { id: from, first_name: "Мама" }, chat: { id: from, type: "private" }, text } }) });
  return authRoute(req, env, new URL(req.url), json, isOwner);
};
r = await call("/api/auth/tg/poll", { token: tok, did: "botDevice0001", adult: true, role: "parent" });
ok(r.status === 200 && r.j.pending === true, "бот: поки людина не натиснула Start — чекаємо");
let hr = await hook("/start L" + tok, 777, "wrong");
ok(hr.status === 403, "бот: вебхук без правильного секрету відхилено");
r = await call("/api/auth/tg/poll", { token: tok, did: "botDevice0001", adult: true });
ok(r.j.pending === true, "бот: підроблений вебхук нічого не підтвердив");
hr = await hook("/start L" + tok, 777);
ok(hr.status === 200 && tgCalls.some((c) => c.method === "sendMessage" && /Готово/.test(c.body.text)), "бот: Start з токеном → відповідь «Готово»");
r = await call("/api/auth/tg/poll", { token: tok, did: "otherDevice01", adult: true });
ok(r.status === 410, "бот: токен не спрацює на чужому пристрої");
r = await call("/api/auth/tg/poll", { token: tok, did: "botDevice0001", adult: true, role: "parent" });
ok(r.status === 200 && r.j.st.k === "adult" && r.j.st.r === "parent", "бот: сайт отримав квиток дорослого");
r = await call("/api/auth/tg/poll", { token: tok, did: "botDevice0001", adult: true });
ok(r.status === 410, "бот: токен одноразовий");
const accN = env.DB.raw.prepare("select count(*) n from accounts where prov = 'telegram'").get().n;
r = await call("/api/auth/tg/start", { did: "botDevice0002", adult: true });
await hook("/start L" + r.j.token, 777);
r = await call("/api/auth/tg/poll", { token: r.j.token, did: "botDevice0002", adult: true });
ok(r.status === 200 && env.DB.raw.prepare("select count(*) n from accounts where prov = 'telegram'").get().n === accN, "бот: той самий Telegram = той самий обліковий запис");
tgHookUrl = "https://other.app/hook"; const before = tgCalls.length;
const mod = await import("../worker-auth.js?x=" + Date.now());
const req2 = new Request("https://api.test/api/auth/tg/start", { method: "POST", body: JSON.stringify({ did: "botDevice0003", adult: true }) });
const r2 = await mod.authRoute(req2, env, new URL(req2.url), json, isOwner);
ok(r2.status === 503 && !tgCalls.slice(before).some((c) => c.method === "setWebhook"), "бот: чужий вебхук не перезаписуємо");

/* --- пристрій дитини переходить до іншого дорослого лише після згоди на ньому (26.12) --- */
{ const raw = env.DB.raw, A = raw.prepare("select id from accounts limit 1").get().id, B = "acctSecondAdult";
  raw.prepare("insert into accounts (id, prov, sub, created) values (?, 'google', 'second', ?)").run(B, Date.now());
  const code = (c, a) => raw.prepare("insert into join_codes (code, acct, exp) values (?, ?, ?)").run(c, a, Date.now() + 9e5);
  const own = () => raw.prepare("select acct from devices where id = 'movKid000001'").get().acct;
  const jn = (c, o) => call("/api/pro/redeem", Object.assign({ code: c, did: "movKid000001" }, o));
  const m0 = env.FAMILY_MAX, f0 = env.FAMILY_FREE_MAX; env.FAMILY_MAX = env.FAMILY_FREE_MAX = "99";
  code("810001", A); r = await jn("810001"); ok(r.status === 200 && own() === A, "вільний пристрій під'єднується без запитання");
  code("810002", A); r = await jn("810002"); ok(r.status === 200, "той самий дорослий: без запитання");
  code("810003", B); r = await jn("810003"); ok(r.status === 409 && r.j.error === "linked" && own() === A, "інший дорослий: без згоди пристрій лишається в попереднього");
  r = await jn("810003", { move: "1" }); ok(r.status === 409 && own() === A, "згода — лише move: true");
  r = await jn("810003", { move: true }); ok(r.status === 200 && own() === B, "після згоди той самий код діє, пристрій у нового дорослого");
  env.FAMILY_MAX = m0; env.FAMILY_FREE_MAX = f0; }

/* --- пробний Pro лише один раз: обліковий запис і пристрій (29.12) --- */
{ const m0 = env.FAMILY_MAX, f0 = env.FAMILY_FREE_MAX; env.FAMILY_MAX = env.FAMILY_FREE_MAX = "99";
  const inG = async (sub, did, o) => call("/api/auth/google", Object.assign({ cred: await gToken({ iss: "https://accounts.google.com", aud: env.GOOGLE_CLIENT_ID, sub, exp: now + 600 }), did, adult: true }, o));
  const start = async (t, o) => (await call("/api/pro/trial", o || {}, t)).j;
  const join = async (t, did, o) => call("/api/pro/redeem", Object.assign({ code: (await call("/api/family/code", {}, t)).j.code, did }, o));
  const on = (j) => j.st.te > Date.now();
  const a = (await inG("one-A", "onceDevice01")).j; const sa = await start(a.ticket);
  ok(on(sa) && !sa.already, "перший пробний стартує");
  const kid = (await join(a.ticket, "onceKid00001")).j; ok(on(kid), "дитина родини має пробний");
  const b2 = (await inG("one-B", "onceDevice01")).j;
  ok(!on(b2) && b2.st.tu === true, "інший Google на тому ж пристрої: пробний уже використано");
  const sb = await start(b2.ticket); ok(sb.already === true && !on(sb), "інший Google на тому ж пристрої: другий пробний не стартує");
  ok(env.DB.raw.prepare("select count(*) n from accounts where trial_start > 0 and id = (select acct from devices where id = 'onceDevice01')").get().n === 0, "відмова не записує пробний новому обліковому запису");
  ok((await start(a.ticket)).error === "device", "старий квиток переданого пристрою пробного не відкриває");
  const back = (await inG("one-A", "onceDevice01")).j; ok(on(back), "перший обліковий запис повернувся: його пробний триває");
  const c = (await inG("one-C", "onceDevice02")).j; ok(on(await start(c.ticket)), "інший дорослий на чистому пристрої бере свій пробний");
  let k = await join(c.ticket, "onceKid00001", { move: true });
  ok(k.status === 200 && !on(k.j) && k.j.st.tu, "дитина переходить до іншого дорослого: другого пробного немає");
  ok(!(await ticketPro(new Request("https://x", { headers: { authorization: "Bearer " + k.j.ticket } }), env)), "і AI-ліміту Pro такий квиток не дає");
  ok(!on((await inG("one-C", "onceDevice01")).j), "пробний, узятий в інкогніто, не переноситься на пристрій, де пробний уже був");
  await call("/api/family/remove", { id: "onceKid00001" }, c.ticket);
  k = await join(c.ticket, "onceKid00001"); ok(!on(k.j), "від'єднати й під'єднати знову не допомагає");
  env.DB.raw.exec("update accounts set pro_until = " + (Date.now() + 30 * 864e5) + " where id = (select acct from devices where id = 'onceKid00001')");
  k = await call("/api/auth/me", {}, k.j.ticket); ok(k.j.st.pu > Date.now(), "оплачений Pro на такому пристрої працює");
  const o = (await inG("one-D", "oldTrial0001", { old: true })).j; ok(o.st.tu === true && (await start(o.ticket)).already === true, "старий локальний пробний (до 20.12) теж рахується");
  const p = (await inG("one-E", "oldTrial0002")).j; ok((await start(p.ticket, { old: true })).already === true, "старий пробний, про який сайт сказав лише при запуску");
  const q = (await inG("one-F", "parDevice001")).j, qs = await Promise.all([start(q.ticket), start(q.ticket), start(q.ticket)]);
  ok(qs.filter((x) => !x.already).length === 1, "паралельні натискання: один пробний");
  /* міграція: таблиці ще не було, пробні вже були */
  env.DB.raw.exec("drop table trial_devs");
  const md = await import("../worker-auth.js?m=" + Date.now()); await md._test.ensure(env);
  const has = (d) => !!env.DB.raw.prepare("select 1 from trial_devs where did = ?").get(d);
  ok(has("onceDevice02") && has("parDevice001") && !has("oldTrial0001"), "міграція: пристрої з пробним позначено, решту ні");
  env.FAMILY_MAX = m0; env.FAMILY_FREE_MAX = f0; }

/* --- перебір кодів: 20 невдалих спроб з адреси за 15 хв --- */
const red = async (code, ip, did = "bruteDevice01", e = env) => {
  const q = new Request("https://api.test/api/pro/redeem", { method: "POST", headers: { "cf-connecting-ip": ip }, body: JSON.stringify({ code, did }) });
  const x = await authRoute(q, e, new URL(q.url), json, isOwner); return { status: x.status, j: await x.json() };
};
const joinCode = (c) => env.DB.raw.prepare("insert into join_codes (code, acct, exp) values (?, ?, ?)").run(c, env.DB.raw.prepare("select id from accounts limit 1").get().id, Date.now() + 9e5);
env.FAMILY_MAX = env.FAMILY_FREE_MAX = "99";
let st = (await Promise.all(Array.from({ length: 60 }, (_, i) => red(String(100000 + i), "10.0.0.1", "brute" + (1000 + i))))).map((x) => x.status);
ok(st.filter((x) => x === 404).length === 20 && st.filter((x) => x === 429).length === 40, "60 паралельних спроб з різних пристроїв однієї адреси: перевірено лише 20");
joinCode("654321");
r = await red("654321", "10.0.0.1");
ok(r.status === 429 && r.j.error === "tries" && r.j.wait >= 14 && r.j.wait <= 15, "після ліміту навіть правильний код не приймається, є час очікування");
r = await red("654321", "10.0.0.2", "kidOtherIp01");
ok(r.status === 200, "з іншої адреси код працює");
for (let i = 0; i < 30; i++) { joinCode(String(700000 + i)); r = await red(String(700000 + i), "10.0.0.3", "classKid" + (100 + i)); if (r.status !== 200) break; }
ok(r.status === 200, "30 правильних кодів поспіль з однієї адреси: успішні спроби ліміт не витрачають");
env.DB.raw.exec("update redeem_tries set exp = 1");
r = await red("111111", "10.0.0.1");
ok(r.status === 404, "через 15 хв спроби знову доступні");
ok(!JSON.stringify(env.DB.raw.prepare("select * from redeem_tries").all()).includes("10.0.0"), "IP-адреси в базі немає, лише хеш");
ok(_test.ipNet("2001:db8:1:2:aaaa::1") === _test.ipNet("2001:0db8:1:2::ffff") && _test.ipNet("2001:db8::1") === "2001:db8:0:0" && _test.ipNet("2001:db8:1:3::1") !== _test.ipNet("2001:db8:1:2::1") && _test.ipNet("10.0.0.1") === "10.0.0.1", "IPv6 рахуємо за мережею /64");

console.log(fails ? `\n${fails} перевірок не пройшли` : "\nУсі перевірки пройшли");
process.exit(fails ? 1 : 0);
