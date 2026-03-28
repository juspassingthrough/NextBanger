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
      market_id   AS marketId,
      market_title AS marketTitle,
      option,
      amount,
      placed_at   AS placedAt
    FROM bets
    WHERE user_id = ?
    ORDER BY placed_at DESC
  `).all(req.session.userId);
  res.json(bets);
});

export default router;
