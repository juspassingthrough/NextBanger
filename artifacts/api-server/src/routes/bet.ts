import { Router } from "express";
import bcrypt from "bcryptjs";
import pool from "../lib/bet-db.js";

const router = Router();

function requireAuth(req: any, res: any, next: any) {
  if (!req.session?.userId) {
    return res.status(401).json({ error: "Not logged in" });
  }
  next();
}

// POST /api/bet/register
router.post("/register", async (req, res) => {
  const { username, password } = req.body ?? {};
  if (!username || !password)
    return res.status(400).json({ error: "Username and password are required" });
  if (typeof username !== "string" || username.length < 2 || username.length > 30)
    return res.status(400).json({ error: "Username must be 2–30 characters" });
  if (typeof password !== "string" || password.length < 4)
    return res.status(400).json({ error: "Password must be at least 4 characters" });

  const existing = await pool.query(
    "SELECT id FROM users WHERE username = $1", [username.trim()]
  );
  if (existing.rows.length > 0)
    return res.status(400).json({ error: "Username already taken" });

  const hashed = await bcrypt.hash(password, 10);
  const result = await pool.query(
    "INSERT INTO users (username, password, points) VALUES ($1, $2, 1000) RETURNING id, username, points",
    [username.trim(), hashed]
  );
  const user = result.rows[0];

  req.session.userId = user.id;
  req.session.save((err: any) => {
    if (err) return res.status(500).json({ error: "Session save failed" });
    res.json({ user, message: "Registered! You start with 1,000 points." });
  });
});

// POST /api/bet/login
router.post("/login", async (req, res) => {
  const { username, password } = req.body ?? {};
  if (!username || !password)
    return res.status(400).json({ error: "Username and password are required" });

  const result = await pool.query(
    "SELECT id, username, password, points FROM users WHERE username = $1",
    [username.trim()]
  );
  const user = result.rows[0];
  if (!user) return res.status(401).json({ error: "Invalid username or password" });

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return res.status(401).json({ error: "Invalid username or password" });

  req.session.userId = user.id;
  req.session.save((err: any) => {
    if (err) return res.status(500).json({ error: "Session save failed" });
    res.json({ user: { id: user.id, username: user.username, points: user.points }, message: "Logged in" });
  });
});

// POST /api/bet/logout
router.post("/logout", (req, res) => {
  req.session.destroy(() => res.json({ message: "Logged out" }));
});

// GET /api/bet/me
router.get("/me", requireAuth, async (req, res) => {
  const result = await pool.query(
    "SELECT id, username, points FROM users WHERE id = $1",
    [req.session.userId]
  );
  const user = result.rows[0];
  if (!user) {
    req.session.destroy(() => {});
    return res.status(401).json({ error: "User not found" });
  }
  res.json(user);
});

// POST /api/bet/bet
router.post("/bet", requireAuth, async (req, res) => {
  const { marketId, marketTitle, option, amount } = req.body ?? {};

  if (!marketId || !option || !amount)
    return res.status(400).json({ error: "marketId, option, and amount are required" });

  const normalised = String(option).toUpperCase();
  if (!["A", "B", "YES", "NO"].includes(normalised))
    return res.status(400).json({ error: "Option must be YES/NO (or A/B)" });
  const mappedOption = (normalised === "YES" || normalised === "A") ? "A" : "B";

  const pts = parseInt(amount, 10);
  if (isNaN(pts) || pts <= 0)
    return res.status(400).json({ error: "Amount must be a positive number" });

  const title = String(marketTitle || `Market #${marketId}`);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const userRow = await client.query(
      "SELECT id, points FROM users WHERE id = $1 FOR UPDATE",
      [req.session.userId]
    );
    const user = userRow.rows[0];
    if (!user) throw new Error("User not found");
    if (user.points < pts) throw new Error("Not enough points");

    await client.query(
      "UPDATE users SET points = points - $1 WHERE id = $2",
      [pts, user.id]
    );
    await client.query(
      "INSERT INTO bets (user_id, market_id, market_title, option, amount) VALUES ($1, $2, $3, $4, $5)",
      [user.id, String(marketId), title, mappedOption, pts]
    );

    const updated = await client.query(
      "SELECT points FROM users WHERE id = $1", [user.id]
    );
    const newBalance = updated.rows[0].points;
    await client.query("COMMIT");
    res.json({ message: "Bet placed!", points: newBalance });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message ?? "Failed to place bet" });
  } finally {
    client.release();
  }
});

// GET /api/bet/leaderboard
router.get("/leaderboard", async (_req, res) => {
  const result = await pool.query(`
    SELECT
      ROW_NUMBER() OVER (ORDER BY points DESC) AS rank,
      username,
      points
    FROM users
    ORDER BY points DESC
    LIMIT 10
  `);
  res.json(result.rows);
});

// GET /api/bet/my-bets
router.get("/my-bets", requireAuth, async (req, res) => {
  const result = await pool.query(`
    SELECT
      id,
      market_id    AS "marketId",
      market_title AS "marketTitle",
      option,
      amount,
      placed_at    AS "placedAt",
      settled,
      result
    FROM bets
    WHERE user_id = $1
    ORDER BY placed_at DESC
  `, [req.session.userId]);
  res.json(result.rows);
});

// ── Settlement helpers ───────────────────────────────────────────────────────

const LOCAL_MARKET_OFFSET = 1_000_000;

const SETTLE_DAYS: Record<string, number> = {
  viral: 14,
  "short-term": 7,
  "long-term": 30,
};

function normaliseResult(raw: unknown): "A" | "B" | null {
  if (!raw || typeof raw !== "string") return null;
  const u = raw.toUpperCase();
  if (u === "A" || u === "YES") return "A";
  if (u === "B" || u === "NO")  return "B";
  return null;
}

function externalResultMap(posts: any[]): Map<string, "A" | "B"> {
  const map = new Map<string, "A" | "B">();
  for (const post of posts) {
    const markets = Array.isArray(post.markets) ? post.markets : [];
    for (const m of markets) {
      const r = normaliseResult(m.result ?? m.outcome ?? m.winner ?? m.resolved);
      if (r && m.id != null) map.set(String(m.id), r);
    }
  }
  return map;
}

async function localSettledMap(): Promise<Map<string, "A" | "B">> {
  const map = new Map<string, "A" | "B">();
  const { rows } = await pool.query("SELECT id, post_id, market_type, created_at FROM local_markets");
  const now = Date.now();
  for (const lm of rows) {
    const days = SETTLE_DAYS[lm.market_type] ?? 7;
    const createdMs = new Date(lm.created_at).getTime();
    const ageMs = now - createdMs;
    if (ageMs >= days * 24 * 3600 * 1000) {
      const result: "A" | "B" = lm.post_id % 2 === 0 ? "A" : "B";
      map.set(String(LOCAL_MARKET_OFFSET + lm.post_id), result);
    }
  }
  return map;
}

// GET /api/bet/notifications
router.get("/notifications", requireAuth, async (req, res) => {
  try {
    let externalMap = new Map<string, "A" | "B">();
    try {
      const upstream = await fetch(`${process.env.UPSTREAM_API_URL?.replace(/\/$/, "") || "http://24.144.81.106:3000"}/api/all-posts`);
      if (upstream.ok) {
        const posts = await upstream.json();
        externalMap = externalResultMap(posts);
      }
    } catch { /* network error — skip */ }

    const localMap = await localSettledMap();
    const allResults = new Map([...externalMap, ...localMap]);

    const { rows: unsettled } = await pool.query(`
      SELECT id, user_id, market_id, market_title, option, amount
      FROM bets
      WHERE user_id = $1 AND settled = 0
    `, [req.session.userId]);

    const client = await pool.connect();
    try {
      for (const bet of unsettled) {
        const result = allResults.get(String(bet.market_id));
        if (!result) continue;

        await client.query("BEGIN");
        try {
          const won = bet.option === result ? 1 : 0;
          const payout = won ? bet.amount * 2 : 0;

          await client.query(
            "UPDATE bets SET settled = 1, result = $1 WHERE id = $2",
            [result, bet.id]
          );
          if (payout > 0) {
            await client.query(
              "UPDATE users SET points = points + $1 WHERE id = $2",
              [payout, bet.user_id]
            );
          }
          await client.query(`
            INSERT INTO notifications
              (user_id, bet_id, market_id, market_title, user_option, market_result, won, payout)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            ON CONFLICT (bet_id) DO NOTHING
          `, [bet.user_id, bet.id, String(bet.market_id), bet.market_title,
              bet.option, result, won, payout]);
          await client.query("COMMIT");
        } catch {
          await client.query("ROLLBACK");
        }
      }
    } finally {
      client.release();
    }

    const { rows: notifications } = await pool.query(`
      SELECT id, market_id AS "marketId", market_title AS "marketTitle",
             user_option AS "userOption", market_result AS "marketResult",
             won, payout, created_at AS "createdAt"
      FROM notifications
      WHERE user_id = $1 AND read_at IS NULL
      ORDER BY created_at DESC
    `, [req.session.userId]);

    const { rows: userRows } = await pool.query(
      "SELECT points FROM users WHERE id = $1", [req.session.userId]
    );
    const points = userRows[0]?.points ?? 0;

    res.json({ notifications, points });
  } catch (err: any) {
    res.status(500).json({ error: err.message ?? "Notification check failed" });
  }
});

// POST /api/bet/notifications/read
router.post("/notifications/read", requireAuth, async (req, res) => {
  await pool.query(`
    UPDATE notifications SET read_at = NOW()
    WHERE user_id = $1 AND read_at IS NULL
  `, [req.session.userId]);
  res.json({ ok: true });
});

export default router;
