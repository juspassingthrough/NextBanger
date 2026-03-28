import { Router } from "express";
import bcrypt from "bcryptjs";
import db from "../lib/bet-db.js";

const router = Router();

interface User {
  id: number;
  username: string;
  password: string;
  points: number;
}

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

  const existing = db.prepare("SELECT id FROM users WHERE username = ?").get(username.trim());
  if (existing) return res.status(400).json({ error: "Username already taken" });

  const hashed = await bcrypt.hash(password, 10);
  const result = db.prepare(
    "INSERT INTO users (username, password, points) VALUES (?, ?, 1000)"
  ).run(username.trim(), hashed);

  const user = db.prepare("SELECT id, username, points FROM users WHERE id = ?")
    .get(result.lastInsertRowid) as Omit<User, "password">;
  req.session.userId = user.id;
  res.json({ user, message: "Registered! You start with 1,000 points." });
});

// POST /api/bet/login
router.post("/login", async (req, res) => {
  const { username, password } = req.body ?? {};
  if (!username || !password)
    return res.status(400).json({ error: "Username and password are required" });

  const user = db.prepare("SELECT * FROM users WHERE username = ?")
    .get(username.trim()) as User | undefined;
  if (!user) return res.status(401).json({ error: "Invalid username or password" });

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return res.status(401).json({ error: "Invalid username or password" });

  req.session.userId = user.id;
  res.json({ user: { id: user.id, username: user.username, points: user.points }, message: "Logged in" });
});

// POST /api/bet/logout
router.post("/logout", (req, res) => {
  req.session.destroy(() => res.json({ message: "Logged out" }));
});

// GET /api/bet/me
router.get("/me", requireAuth, (req, res) => {
  const user = db.prepare("SELECT id, username, points FROM users WHERE id = ?")
    .get(req.session.userId) as Omit<User, "password"> | undefined;
  if (!user) {
    req.session.destroy(() => {});
    return res.status(401).json({ error: "User not found" });
  }
  res.json(user);
});

// POST /api/bet/bet  (marketId and marketTitle reference the external backend's markets)
router.post("/bet", requireAuth, (req, res) => {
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

  const placeBet = db.transaction(() => {
    const user = db.prepare("SELECT id, points FROM users WHERE id = ?")
      .get(req.session.userId) as Pick<User, "id" | "points"> | undefined;
    if (!user) throw new Error("User not found");
    if (user.points < pts) throw new Error("Not enough points");

    db.prepare("UPDATE users SET points = points - ? WHERE id = ?").run(pts, user.id);
    db.prepare(
      "INSERT INTO bets (user_id, market_id, market_title, option, amount) VALUES (?, ?, ?, ?, ?)"
    ).run(user.id, marketId, title, mappedOption, pts);

    return (db.prepare("SELECT points FROM users WHERE id = ?").get(user.id) as { points: number }).points;
  });

  try {
    const newBalance = placeBet();
    res.json({ message: "Bet placed!", points: newBalance });
  } catch (err: any) {
    res.status(400).json({ error: err.message ?? "Failed to place bet" });
  }
});

// GET /api/bet/leaderboard
router.get("/leaderboard", (req, res) => {
  const rows = db.prepare(`
    SELECT
      ROW_NUMBER() OVER (ORDER BY points DESC) AS rank,
      username,
      points
    FROM users
    ORDER BY points DESC
    LIMIT 10
  `).all();
  res.json(rows);
});

// GET /api/bet/my-bets
router.get("/my-bets", requireAuth, (req, res) => {
  const bets = db.prepare(`
    SELECT
      id,
      market_id    AS marketId,
      market_title AS marketTitle,
      option,
      amount,
      placed_at    AS placedAt,
      settled,
      result
    FROM bets
    WHERE user_id = ?
    ORDER BY placed_at DESC
  `).all(req.session.userId);
  res.json(bets);
});

// ── Settlement helpers ───────────────────────────────────────────────────────

const LOCAL_MARKET_OFFSET = 1_000_000;

// Days allowed per market type before local markets auto-settle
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

// Build marketId → result map from external posts data
function externalResultMap(posts: any[]): Map<number, "A" | "B"> {
  const map = new Map<number, "A" | "B">();
  for (const post of posts) {
    const markets = Array.isArray(post.markets) ? post.markets : [];
    for (const m of markets) {
      const r = normaliseResult(m.result ?? m.outcome ?? m.winner ?? m.resolved);
      if (r && m.id != null) map.set(Number(m.id), r);
    }
  }
  return map;
}

interface LocalMarketRow { id: number; post_id: number; market_type: string; created_at: string; }

// Build marketId → result map for local markets that have aged past their window
function localSettledMap(): Map<number, "A" | "B"> {
  const map = new Map<number, "A" | "B">();
  const markets = db.prepare("SELECT * FROM local_markets").all() as LocalMarketRow[];
  const now = Date.now();
  for (const lm of markets) {
    const days = SETTLE_DAYS[lm.market_type] ?? 7;
    const createdMs = new Date(lm.created_at + " UTC").getTime();
    const ageMs = now - createdMs;
    if (ageMs >= days * 24 * 3600 * 1000) {
      // Deterministic outcome: even post_id → A (YES), odd → B (NO)
      const result: "A" | "B" = lm.post_id % 2 === 0 ? "A" : "B";
      map.set(LOCAL_MARKET_OFFSET + lm.post_id, result);
    }
  }
  return map;
}

interface UnsettledBet { id: number; user_id: number; market_id: number; market_title: string; option: string; amount: number; }

// Settle one bet and award payout — idempotent via INSERT OR IGNORE on notifications
const settleBet = db.transaction((bet: UnsettledBet, marketResult: string) => {
  const won    = bet.option === marketResult ? 1 : 0;
  const payout = won ? bet.amount * 2 : 0;          // stake back + equal profit

  db.prepare("UPDATE bets SET settled = 1, result = ? WHERE id = ?")
    .run(marketResult, bet.id);

  if (payout > 0) {
    db.prepare("UPDATE users SET points = points + ? WHERE id = ?")
      .run(payout, bet.user_id);
  }

  db.prepare(`
    INSERT OR IGNORE INTO notifications
      (user_id, bet_id, market_id, market_title, user_option, market_result, won, payout)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(bet.user_id, bet.id, bet.market_id, bet.market_title,
         bet.option, marketResult, won, payout);
});

// GET /api/bet/notifications
router.get("/notifications", requireAuth, async (req, res) => {
  try {
    // 1. Fetch external posts to check for externally-settled markets
    let externalMap = new Map<number, "A" | "B">();
    try {
      const upstream = await fetch("http://24.144.81.106:3000/api/all-posts");
      if (upstream.ok) {
        const posts = await upstream.json();
        externalMap = externalResultMap(posts);
      }
    } catch { /* network error — skip external check this poll */ }

    // 2. Build local settled map
    const localMap = localSettledMap();
    const allResults = new Map([...externalMap, ...localMap]);

    // 3. Find all unsettled bets for this user
    const unsettled = db.prepare(`
      SELECT id, user_id, market_id, market_title, option, amount
      FROM bets
      WHERE user_id = ? AND settled = 0
    `).all(req.session.userId) as UnsettledBet[];

    // 4. Settle any that have a result
    for (const bet of unsettled) {
      const result = allResults.get(bet.market_id);
      if (result) settleBet(bet, result);
    }

    // 5. Return all unread notifications + refreshed points
    const notifications = db.prepare(`
      SELECT id, market_id AS marketId, market_title AS marketTitle,
             user_option AS userOption, market_result AS marketResult,
             won, payout, created_at AS createdAt
      FROM notifications
      WHERE user_id = ? AND read_at IS NULL
      ORDER BY created_at DESC
    `).all(req.session.userId);

    const { points } = db.prepare("SELECT points FROM users WHERE id = ?")
      .get(req.session.userId) as { points: number };

    res.json({ notifications, points });
  } catch (err: any) {
    res.status(500).json({ error: err.message ?? "Notification check failed" });
  }
});

// POST /api/bet/notifications/read  — mark all unread as read
router.post("/notifications/read", requireAuth, (req, res) => {
  db.prepare(`
    UPDATE notifications SET read_at = datetime('now')
    WHERE user_id = ? AND read_at IS NULL
  `).run(req.session.userId);
  res.json({ ok: true });
});

export default router;
