import { Router } from "express";
import db from "../lib/bet-db.js";

const router = Router();
const EXTERNAL = "http://24.144.81.106:3000";

// Local market IDs are offset by 1,000,000 to avoid colliding with external IDs
const LOCAL_MARKET_OFFSET = 1_000_000;

const LOCAL_MARKET_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function isMarketExpired(m: any): boolean {
  // External market with an explicit resolve timestamp
  if (m.resolves_at) {
    const raw = String(m.resolves_at);
    // SQLite datetime strings have no "T" — append UTC so JS parses correctly
    const ts = raw.includes("T") ? raw : raw + " UTC";
    return new Date(ts) < new Date();
  }
  // Local market — expires 7 days after creation
  if (m.local && m.created_at) {
    const raw = String(m.created_at);
    const ts = raw.includes("T") ? raw : raw + " UTC";
    return Date.now() > new Date(ts).getTime() + LOCAL_MARKET_TTL_MS;
  }
  return false;
}

function parseJsonField(value: unknown): any[] {
  if (Array.isArray(value)) return value;
  if (typeof value === "string" && value.trim().startsWith("[")) {
    try { return JSON.parse(value); } catch { return []; }
  }
  return [];
}

function deduplicateById(arr: any[]): any[] {
  const seen = new Set();
  return arr.filter((item) => {
    if (item?.id == null) return true;
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

function stripHashtags(str: string): string {
  return str.replace(/#\S+/g, "").replace(/\s{2,}/g, " ").trim();
}

function renameCult(str: string): string {
  return str
    .replace(/\bcult classic\b/gi, "cold start classic")
    .replace(/\bcult\b/gi, "cold start classic");
}

function transformMarket(m: any): any {
  const question = m.question ? stripHashtags(renameCult(m.question)) : m.question;
  return {
    ...m,
    market_type: m.market_type ? renameCult(m.market_type) : m.market_type,
    question,
  };
}

// Pick a threshold and market type based on judged_score
function marketParamsFromScore(score: number | null): { threshold: number; market_type: string } {
  const s = Number(score) || 0;
  if (s >= 8.5) return { threshold: 500_000, market_type: "viral" };
  if (s >= 7)   return { threshold: 100_000, market_type: "short-term" };
  if (s >= 5)   return { threshold: 25_000,  market_type: "short-term" };
  return         { threshold: 5_000,   market_type: "long-term" };
}

// Return or lazily create a local market for a post
const getOrCreateLocalMarket = db.transaction((post: any) => {
  const existing = db.prepare(
    "SELECT * FROM local_markets WHERE post_id = ?"
  ).get(post.id) as any;
  if (existing) return existing;

  const title = (post.title || "this track").slice(0, 70).trim();
  const { threshold, market_type } = marketParamsFromScore(post.judged_score);
  const thresholdStr = threshold >= 1_000_000
    ? `${threshold / 1_000_000}M`
    : threshold >= 1_000
    ? `${threshold / 1_000}K`
    : String(threshold);

  const dayLabel = market_type === "viral" ? "14 days" : market_type === "short-term" ? "7 days" : "30 days";
  const question = `Will "${title}" reach ${thresholdStr} views in ${dayLabel}?`;

  const info = db.prepare(
    "INSERT OR IGNORE INTO local_markets (post_id, question, market_type, threshold) VALUES (?, ?, ?, ?)"
  ).run(post.id, question, market_type, threshold);

  return db.prepare("SELECT * FROM local_markets WHERE post_id = ?").get(post.id) as any;
});

router.get("/all-posts", async (req, res) => {
  const t = Date.now();
  try {
    const upstream = await fetch(`${EXTERNAL}/api/all-posts?t=${t}`);
    if (!upstream.ok) {
      res.status(upstream.status).json({ error: "Upstream /api/all-posts failed" });
      return;
    }
    const raw: any[] = await upstream.json();

    const seen = new Set<number>();
    const data = raw
      .map((post) => ({
        ...post,
        title: post.title ? stripHashtags(post.title) : post.title,
        markets: deduplicateById(parseJsonField(post.markets)).map(transformMarket),
        bot_predictions: deduplicateById(parseJsonField(post.bot_predictions)),
      }))
      .filter((post) => {
        if (seen.has(post.id)) return false;
        seen.add(post.id);
        return true;
      });

    // Auto-generate a local market for every post that has no external markets
    for (const post of data) {
      if (post.markets.length === 0) {
        try {
          const lm = getOrCreateLocalMarket(post);
          if (lm) {
            post.markets = [{
              id: LOCAL_MARKET_OFFSET + post.id,
              question: lm.question,
              market_type: lm.market_type,
              threshold: lm.threshold,
              created_at: lm.created_at,
              local: true,
            }];
          }
        } catch {
          // If DB write fails, just leave the post marketless — don't crash the response
        }
      }
    }

    // Hide posts whose markets have expired
    const active = data.filter(
      (post) => post.markets.length === 0 || !post.markets.some(isMarketExpired)
    );

    res.json(active);
  } catch (err: any) {
    res.status(502).json({ error: "Could not reach upstream API", detail: err?.message });
  }
});

export default router;
