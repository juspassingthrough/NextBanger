import Database from "better-sqlite3";
import path from "path";

// __dirname is injected by esbuild's CJS bundle; in development tsx also provides it
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore - __dirname exists in CJS and tsx environments
const _dir: string = typeof __dirname !== "undefined" ? __dirname : process.cwd();
const DB_PATH = path.resolve(_dir, "../../bet.sqlite");

const db = new Database(DB_PATH);

db.pragma("journal_mode = WAL");

// ── Schema ──────────────────────────────────────────────────────────────────

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    username   TEXT    NOT NULL UNIQUE,
    password   TEXT    NOT NULL,
    points     INTEGER NOT NULL DEFAULT 1000,
    created_at TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS bets (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id      INTEGER NOT NULL REFERENCES users(id),
    market_id    INTEGER NOT NULL,
    market_title TEXT    NOT NULL DEFAULT '',
    option       TEXT    NOT NULL,
    amount       INTEGER NOT NULL CHECK (amount > 0),
    placed_at    TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS local_markets (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id      INTEGER NOT NULL UNIQUE,
    question     TEXT    NOT NULL,
    market_type  TEXT    NOT NULL DEFAULT 'short-term',
    threshold    INTEGER NOT NULL DEFAULT 10000,
    created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL REFERENCES users(id),
    bet_id        INTEGER NOT NULL UNIQUE,
    market_id     INTEGER NOT NULL,
    market_title  TEXT    NOT NULL,
    user_option   TEXT    NOT NULL,
    market_result TEXT    NOT NULL,
    won           INTEGER NOT NULL,
    payout        INTEGER NOT NULL,
    read_at       TEXT,
    created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
  );
`);

// ── Migrations ───────────────────────────────────────────────────────────────

const betCols = (db.prepare("PRAGMA table_info(bets)").all() as Array<{ name: string }>)
  .map((c) => c.name);
if (!betCols.includes("market_title")) {
  db.exec("ALTER TABLE bets ADD COLUMN market_title TEXT NOT NULL DEFAULT ''");
}
if (!betCols.includes("settled")) {
  db.exec("ALTER TABLE bets ADD COLUMN settled INTEGER NOT NULL DEFAULT 0");
}
if (!betCols.includes("result")) {
  db.exec("ALTER TABLE bets ADD COLUMN result TEXT");
}

export default db;
