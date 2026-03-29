import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export async function initDb(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id         SERIAL PRIMARY KEY,
      username   TEXT    NOT NULL UNIQUE,
      password   TEXT    NOT NULL,
      points     INTEGER NOT NULL DEFAULT 1000,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS bets (
      id           SERIAL PRIMARY KEY,
      user_id      INTEGER NOT NULL REFERENCES users(id),
      market_id    TEXT    NOT NULL,
      market_title TEXT    NOT NULL DEFAULT '',
      option       TEXT    NOT NULL,
      amount       INTEGER NOT NULL CHECK (amount > 0),
      settled      INTEGER NOT NULL DEFAULT 0,
      result       TEXT,
      placed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS local_markets (
      id           SERIAL PRIMARY KEY,
      post_id      INTEGER NOT NULL UNIQUE,
      question     TEXT    NOT NULL,
      market_type  TEXT    NOT NULL DEFAULT 'short-term',
      threshold    INTEGER NOT NULL DEFAULT 10000,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id            SERIAL PRIMARY KEY,
      user_id       INTEGER NOT NULL REFERENCES users(id),
      bet_id        INTEGER NOT NULL UNIQUE,
      market_id     TEXT    NOT NULL,
      market_title  TEXT    NOT NULL,
      user_option   TEXT    NOT NULL,
      market_result TEXT    NOT NULL,
      won           INTEGER NOT NULL,
      payout        INTEGER NOT NULL,
      read_at       TIMESTAMPTZ,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

export default pool;
