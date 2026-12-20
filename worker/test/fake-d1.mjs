import { DatabaseSync } from "node:sqlite";
export function fakeD1() {
  const db = new DatabaseSync(":memory:");
  const wrap = (sql) => {
    let args = [];
    const st = {
      bind(...a) { args = a; return st; },
      async first() { return db.prepare(sql).get(...args) ?? null; },
      async all() { return { results: db.prepare(sql).all(...args) }; },
      async run() { if (/^\s*(create|drop)/i.test(sql)) { db.exec(sql); return { meta: { changes: 0 } }; } const r = db.prepare(sql).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
    };
    return st;
  };
  return { prepare: wrap, async batch(list) { const out = []; for (const s of list) out.push(await s.run()); return out; }, raw: db };
}
