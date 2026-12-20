import { fakeD1 } from "./fake-d1.mjs";
const w = (await import("../zgraya-api-worker.auth.bundle.js")).default;
const env = { DB: fakeD1(), AUTH_SECRET: "y".repeat(40), TG_BOT_TOKEN: "1:B" };
const r1 = await w.fetch(new Request("https://a/api/auth/config"), env, {});
const r2 = await w.fetch(new Request("https://a/api/pro/redeem", { method: "POST", body: JSON.stringify({ code: "ZG-XXXX-YYYY", did: "abcdefgh12" }) }), env, {});
const r3 = await w.fetch(new Request("https://a/"), env, {});
console.log(r1.status, await r1.text(), r2.status, await r2.text(), r3.status, await r3.text());
