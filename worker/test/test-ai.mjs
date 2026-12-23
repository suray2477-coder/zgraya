/* Тест лімітів «фото → гра»: node test/test-ai.mjs (Gemini підроблено, мережі не треба).
   Рішення власника 20.12: з Pro — спільно 30 ігор з фото на місяць на всю родину; без Pro — 3 на пристрій за добу. */
import { fakeD1 } from "./fake-d1.mjs";
import { _test } from "../worker-auth.js";
const w = (await import("../zgraya-api-worker.js")).default;
let fails = 0; const ok = (c, m) => { console.log((c ? "✓ " : "✗ ") + m); if (!c) fails++; };
const env = { DB: fakeD1(), AUTH_SECRET: "s".repeat(40), GEMINI_KEY: "test", AI_PRO_MONTH: "4", AI_FREE_DAY: "2" };
env.DB.raw.exec("create table events (id integer primary key, ts integer default (strftime('%s','now')), type text, kind text, n integer)");
const real = globalThis.fetch;
globalThis.fetch = async (u, o) => String(u).includes("generativelanguage")
  ? new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "Питання 1 ; Відповідь 1\nПитання 2 ; Відповідь 2" }] } }] }))
  : real(u, o);
const img = [{ mime: "image/jpeg", data: "AAAA" }];
const ai = async (dev, tok, ip = "1.1.1.1") => {
  const r = await w.fetch(new Request("https://a/api/ai/cards", { method: "POST", headers: Object.assign({ "content-type": "application/json", "cf-connecting-ip": ip }, tok ? { authorization: "Bearer " + tok } : {}), body: JSON.stringify({ dev, prompt: "p", images: img }) }), env, {});
  return { status: r.status, j: await r.json() };
};
const x = Date.now() + 3600e3, month = 30 * 864e5;
const adult = await _test.sign(env, { a: "acct1", d: "adultDev0001", x, k: "adult", pu: 0, te: Date.now() + month });
const kid1 = await _test.sign(env, { a: "acct1", d: "kidDev000001", x, k: "kid", pu: 0, te: Date.now() + month });
const kid2 = await _test.sign(env, { a: "acct1", d: "kidDev000002", x, k: "kid", pu: Date.now() + month, te: 0 });
const other = await _test.sign(env, { a: "acct2", d: "otherDev0001", x, k: "adult", pu: Date.now() + month, te: 0 });
const expired = await _test.sign(env, { a: "acct3", d: "oldDev000001", x, k: "adult", pu: Date.now() - 1000, te: 0 });
const devOnly = await _test.sign(env, { a: "", d: "legacyDev001", x, k: "dev", pu: Date.now() + month, te: 0 });

/* сервер звіряє, що пристрій досі у своїй родині */
await _test.ensure(env);
for (const [id, acct, kind] of [["adultDev0001", "acct1", "adult"], ["kidDev000001", "acct1", "kid"], ["kidDev000002", "acct1", "kid"], ["otherDev0001", "acct2", "adult"], ["oldDev000001", "acct3", "adult"], ["legacyDev001", "", "dev"]])
  env.DB.raw.prepare("insert into devices (id, acct, kind, created) values (?, ?, ?, 0)").run(id, acct, kind);

let r = await ai("adultDev0001", adult);
ok(r.status === 200 && r.j.per === "month" && r.j.lim === 4 && r.j.left === 3, "Pro: перша гра з фото, лишилось 3 з 4 на місяць");
r = await ai("kidDev000001", kid1, "2.2.2.2");
ok(r.status === 200 && r.j.left === 2, "пристрій дитини бере з того ж пулу родини");
r = await ai("kidDev000002", kid2, "3.3.3.3");
ok(r.status === 200 && r.j.left === 1, "другий пристрій дитини — той самий пул");
r = await ai("adultDev0001", adult);
ok(r.status === 200 && r.j.left === 0, "четверта гра — пул вичерпано");
r = await ai("kidDev000001", kid1, "9.9.9.9");
ok(r.status === 429 && r.j.error === "limit" && r.j.per === "month" && r.j.lim === 4, "п'ята гра родини відхилена з per=month");
r = await ai("otherDev0001", other, "1.1.1.1");
ok(r.status === 200 && r.j.left === 3, "інша родина з тієї ж адреси має свій пул (IP для Pro не рахуємо)");
r = await ai("legacyDev001", devOnly);
ok(r.status === 200 && r.j.per === "month", "Pro лише на пристрої (без входу) — окремий місячний пул пристрою");
const fake = adult.split(".")[0] + "." + "A".repeat(43);
r = await ai("fakeDev00001", fake, "5.5.5.5");
ok(r.status === 200 && r.j.per === "day" && r.j.lim === 2, "підроблений квиток — звичайний безкоштовний ліміт");
r = await ai("oldDev000001", expired, "6.6.6.6");
ok(r.status === 200 && r.j.per === "day", "прострочений Pro — безкоштовний ліміт");
r = await ai("freeDev00001", null, "7.7.7.7"); r = await ai("freeDev00001", null, "7.7.7.7");
ok(r.status === 200 && r.j.left === 0, "без Pro: 2 на добу на пристрій");
r = await ai("freeDev00001", null, "7.7.7.7");
ok(r.status === 429 && r.j.per === "day", "без Pro третя за добу відхилена з per=day");
env.DB.raw.exec("delete from devices where id = 'kidDev000001'");
r = await ai("kidDev000001", kid1, "8.8.8.8");
ok(r.status === 200 && r.j.per === "day", "від'єднаний пристрій дитини: Pro-ліміту немає одразу, хоча квиток ще підписаний");
env.DB.raw.exec("update devices set acct = 'acct2' where id = 'kidDev000002'");
r = await ai("kidDev000002", kid2, "8.8.4.4");
ok(r.status === 200 && r.j.per === "day", "пристрій перейшов в іншу родину: старий квиток не дає пулу попередньої");
const rows = env.DB.raw.prepare("select day, k, n from ai_quota where k like 'm:%' order by k").all();
ok(rows.length === 3 && rows[0].k === "m:a:acct1" && rows[0].n === 4 && /^\d{4}-\d{2}$/.test(rows[0].day), "лічильник родини — один рядок на місяць");
if (fails) { console.log(fails + " перевірок не пройшли"); process.exit(1); } else console.log("Усі перевірки пройшли");
