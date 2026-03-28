import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, "../../bet.sqlite");

const db = new Database(DB_PATH);

// Enable WAL mode for better concurrent performance
db.pragma("journal_mode = WAL");

// ── Schema ──────────────────────────────────────────────────────────────────

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT    NOT NULL UNIQUE,
    password TEXT    NOT NULL,
    points   INTEGER NOT NULL DEFAULT 1000,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS markets (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    title       TEXT    NOT NULL,
    description TEXT    NOT NULL DEFAULT '',
    option_a    TEXT    NOT NULL,
    option_b    TEXT    NOT NULL,
    closes_at   TEXT,
    active      INTEGER NOT NULL DEFAULT 1,
    created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS bets (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id),
    market_id  INTEGER NOT NULL REFERENCES markets(id),
    option     TEXT    NOT NULL CHECK (option IN ('A', 'B')),
    amount     INTEGER NOT NULL CHECK (amount > 0),
    placed_at  TEXT    NOT NULL DEFAULT (datetime('now'))
  );
`);

// ── Seed sample markets ──────────────────────────────────────────────────────

const marketCount = (db.prepare("SELECT COUNT(*) as n FROM markets").get() as { n: number }).n;

if (marketCount === 0) {
  const insertMarket = db.prepare(`
    INSERT INTO markets (title, description, option_a, option_b, closes_at)
    VALUES (@title, @description, @option_a, @option_b, @closes_at)
  `);

  const markets = [
    {
      title: "Will Bitcoin hit $150k before end of 2025?",
      description: "Predict whether Bitcoin's price will reach $150,000 USD at any point before December 31, 2025.",
      option_a: "Yes, it will hit $150k",
      option_b: "No, it won't hit $150k",
      closes_at: "2025-12-31T23:59:59Z",
    },
    {
      title: "Next major AI breakthrough: language or vision?",
      description: "Which domain will see the next headline-grabbing AI leap — language models or computer vision?",
      option_a: "Language models",
      option_b: "Computer vision",
      closes_at: null,
    },
    {
      title: "Will remote work remain dominant in tech by 2026?",
      description: "Will more than 50% of tech workers still be primarily remote by January 2026?",
      option_a: "Yes, remote stays dominant",
      option_b: "No, offices come back",
      closes_at: "2026-01-01T00:00:00Z",
    },
    {
      title: "First company to reach $5 trillion market cap?",
      description: "Which company will be the first to sustain a $5 trillion market capitalization?",
      option_a: "Nvidia",
      option_b: "Apple / Microsoft",
      closes_at: null,
    },
    {
      title: "Will a major social network launch a native crypto feature in 2025?",
      description: "A top-10 social platform (by MAU) adds a native crypto wallet or token feature in 2025.",
      option_a: "Yes",
      option_b: "No",
      closes_at: "2025-12-31T23:59:59Z",
    },
  ];

  for (const m of markets) insertMarket.run(m);
}

export default db;
