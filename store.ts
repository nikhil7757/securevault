import postgres from "postgres";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
const ddl = [
  "CREATE TABLE IF NOT EXISTS users(email TEXT PRIMARY KEY,salt TEXT NOT NULL,verifier TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS security_preferences(email TEXT PRIMARY KEY REFERENCES users(email) ON DELETE CASCADE,settings TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,email TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE,expires BIGINT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires)",
];
type Row = Record<string, string>;
type Query = (
  sql: string,
  params: (string | number)[],
) => Promise<Row | undefined>;
async function open(): Promise<Query> {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    const db = postgres(url, { max: 3, prepare: false, idle_timeout: 10 });
    for (const sql of ddl) await db.unsafe(sql);
    return async (sql, args) => (await db.unsafe<Row[]>(sql, args))[0];
  }
  if (process.env.VERCEL) throw Error("Configure DATABASE_URL");
  mkdirSync("data", { recursive: true });
  const db = new DatabaseSync(
    process.env.TEST_DB === "1" ? ":memory:" : "data/local.sqlite",
  );
  db.exec(
    "PRAGMA foreign_keys=ON;PRAGMA journal_mode=WAL;PRAGMA busy_timeout=5000",
  );
  for (const sql of ddl)
    db.exec(
      sql.replace("BIGINT", "INTEGER") +
        (sql.startsWith("CREATE TABLE") ? " STRICT" : ""),
    );
  return async (sql, args) =>
    db.prepare(sql.replace(/\$\d+/g, "?")).get(...args) as Row | undefined;
}
let connection: Promise<Query> | undefined;
export const query: Query = async (sql, args) => {
  connection ??= open().catch((e) => {
    connection = undefined;
    throw e;
  });
  return (await connection)(sql, args);
};
