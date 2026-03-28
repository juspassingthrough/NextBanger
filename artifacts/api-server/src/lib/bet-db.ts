import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, "../../bet.sqlite");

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
`);

// ── Migrate: add market_title column if it doesn't exist yet ──────────────

const betCols = (db.prepare("PRAGMA table_info(bets)").all() as Array<{ name: string }>)
  .map((c) => c.name);
if (!betCols.includes("market_title")) {
  db.exec("ALTER TABLE bets ADD COLUMN market_title TEXT NOT NULL DEFAULT ''");
}

export default db;
