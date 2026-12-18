// In-memory D1 fake for tests: implements prepare/bind/all/first/run/batch
// on top of node:sqlite (Node >= 22.5). Test-only, not shipped to Workers.
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

export class FakeD1 {
  constructor() {
    this.db = new DatabaseSync(":memory:");
    this.db.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
  }
  prepare(sql) {
    const db = this.db;
    let params = [];
    const stmt = {
      bind(...args) {
        params = args.map((a) => (a === undefined ? null : typeof a === "boolean" ? (a ? 1 : 0) : a));
        return stmt;
      },
      async all() { return { results: db.prepare(sql).all(...params) }; },
      async first() { return db.prepare(sql).get(...params) ?? null; },
      async run() { const r = db.prepare(sql).run(...params); return { success: true, meta: { changes: Number(r.changes) } }; },
    };
    return stmt;
  }
  async batch(stmts) {
    // Mirror D1: batch is a transaction, all-or-nothing.
    const out = [];
    this.db.exec("BEGIN");
    try {
      for (const s of stmts) out.push(await s.run());
      this.db.exec("COMMIT");
    } catch (e) {
      try { this.db.exec("ROLLBACK"); } catch { }
      throw e;
    }
    return out;
  }
}
