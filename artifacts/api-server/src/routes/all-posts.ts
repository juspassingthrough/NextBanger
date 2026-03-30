import { Router } from "express";
import pool from "../lib/bet-db.js";

const router = Router();
const EXTERNAL = process.env.UPSTREAM_API_URL?.replace(/\/$/, "") || "http://24.144.81.106:3000";

// Local market IDs are offset by 1,000,000 to avoid colliding with external IDs
const LOCAL_MARKET_OFFSET = 1_000_000;

// How long a local market runs (7 days), plus a 1-day grace before the track
// is hidden — so tracks disappear from the feed the day AFTER markets settle.
const LOCAL_MARKET_TTL_MS   = 7 * 24 * 60 * 60 * 1000; // 7 days (market duration)
const EXPIRY_GRACE_MS        = 1 * 24 * 60 * 60 * 1000; // +1 day grace period

function parseTimestamp(val: any): number | null {
  if (val == null) return null;
  // Already a number — treat as Unix seconds if small, ms if large
  if (typeof val === "number") {
    return val < 1e10 ? val * 1000 : val;
  }
  const raw = String(val).trim();
  if (!raw) return null;
  // Try ISO / RFC strings first
  let ms = Date.parse(raw);
  if (!isNaN(ms)) return ms;
  // SQLite datetime with no timezone — assume UTC
  ms = Date.parse(raw + " UTC");
  if (!isNaN(ms)) return ms;
  // Pure numeric string
  const n = Number(raw);
  if (!isNaN(n)) return n < 1e10 ? n * 1000 : n;
  return null;
}

function isMarketExpired(m: any): boolean {
  const now = Date.now();

  // External market: has an explicit resolve timestamp from the upstream.
  // A track is considered stale EXPIRY_GRACE_MS (1 day) after that timestamp
  // so it disappears from the feed the day after the market settles.
  if (m.resolves_at != null) {
    const ts = parseTimestamp(m.resolves_at);
    if (ts === null) {
      console.warn("[all-posts] unparseable resolves_at:", m.resolves_at);
      return false; // unknown → assume still active
    }
    const hideAt = ts + EXPIRY_GRACE_MS;
    const expired = hideAt < now;
    if (expired) console.log(`[all-posts] market expired: type=${m.market_type} resolves_at=${m.resolves_at} hide_after=${new Date(hideAt).toISOString()}`);
    return expired;
  }

  // Local market: no upstream resolves_at, so we compute it from created_at.
  // Market runs LOCAL_MARKET_TTL_MS (7 days); track hidden after + EXPIRY_GRACE_MS (1 day).
  if (m.local && m.created_at) {
    const ts = parseTimestamp(m.created_at);
    if (ts === null) return false;
    const hideAt = ts + LOCAL_MARKET_TTL_MS + EXPIRY_GRACE_MS;
    return now > hideAt;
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

// Pick a views threshold and market duration based on judged_score
function marketParamsFromScore(score: number | null): { viewsThreshold: number; market_type: string } {
  const s = Number(score) || 0;
  if (s >= 8.5) return { viewsThreshold: 500_000, market_type: "viral" };
  if (s >= 7)   return { viewsThreshold: 100_000, market_type: "short-term" };
  if (s >= 5)   return { viewsThreshold: 25_000,  market_type: "short-term" };
  return         { viewsThreshold: 5_000,   market_type: "long-term" };
}

const METRICS: Array<{ metric: string; label: string; divisor: number }> = [
  { metric: "views",    label: "views",    divisor: 1   },
  { metric: "likes",    label: "likes",    divisor: 50  },
  { metric: "comments", label: "comments", divisor: 200 },
];

// Return or lazily create 3 local markets (views/likes/comments) for a post
async function getOrCreateLocalMarkets(post: any): Promise<any[]> {
  const existing = await pool.query(
    "SELECT * FROM local_markets WHERE post_id = $1 ORDER BY metric", [post.id]
  );
  if (existing.rows.length >= 3) return existing.rows;

  const title = (post.title || "this track").slice(0, 70).trim();
  const { viewsThreshold, market_type } = marketParamsFromScore(post.judged_score);
  const dayLabel = market_type === "viral" ? "14 days" : market_type === "short-term" ? "7 days" : "30 days";

  for (const { metric, label, divisor } of METRICS) {
    const threshold = Math.max(1, Math.round(viewsThreshold / divisor));
    const thresholdStr = threshold >= 1_000_000
      ? `${threshold / 1_000_000}M`
      : threshold >= 1_000
      ? `${(threshold / 1_000).toFixed(threshold % 1000 === 0 ? 0 : 1)}K`
      : String(threshold);
    const question = `Will "${title}" reach ${thresholdStr} ${label} in ${dayLabel}?`;

    await pool.query(
      `INSERT INTO local_markets (post_id, metric, question, market_type, threshold)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (post_id, metric) DO NOTHING`,
      [post.id, metric, question, market_type, threshold]
    );
  }

  const final = await pool.query(
    "SELECT * FROM local_markets WHERE post_id = $1 ORDER BY metric", [post.id]
  );
  return final.rows;
}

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

    // Hide posts 8+ days old (7-day markets + 1-day buffer).
    // Posts are filtered here rather than deleted — expired data stays in the
    // upstream DB and can be surfaced in a future archive/history view.
    const MAX_POST_AGE_MS = 8 * 24 * 60 * 60 * 1000; // 8 days in ms
    const fresh = data.filter((post) => {
      if (!post.created_at) return true; // no timestamp → keep (can't determine age)
      const ts = parseTimestamp(post.created_at);
      if (ts === null) return true;      // unparseable → keep
      return Date.now() - ts < MAX_POST_AGE_MS;
    });

    // Auto-generate 3 local markets (views/likes/comments) for every post with no external markets
    for (const post of fresh) {
      if (post.markets.length === 0) {
        try {
          const localMarkets = await getOrCreateLocalMarkets(post);
          post.markets = localMarkets.map((lm) => {
            const createdMs = parseTimestamp(lm.created_at) ?? Date.now();
            // resolves_at = created_at + 7 days; surfaced so the frontend countdown works
            const resolvesAt = new Date(createdMs + LOCAL_MARKET_TTL_MS).toISOString();
            return {
              id: LOCAL_MARKET_OFFSET + post.id * 10 + ['views','likes','comments'].indexOf(lm.metric),
              question: lm.question,
              market_type: lm.metric,   // views | likes | comments — matches frontend filter
              threshold: lm.threshold,
              created_at: lm.created_at,
              resolves_at: resolvesAt,  // used by isMarketExpired + frontend countdown
              local: true,
            };
          });
        } catch {
          // If DB write fails, leave the post marketless — don't crash the response
        }
      }
    }

    // Secondary expiry filter: hide a track once ALL of its markets have passed
    // their resolves_at + 1-day grace window. Complements the age filter above —
    // catches cases where the upstream sends a resolves_at that differs from created_at.
    const active = fresh.filter((post) =>
      post.markets.length === 0 ||
      !post.markets.every((m: any) => isMarketExpired(m))
    );

    console.log(`[all-posts] upstream=${raw.length} dedup=${data.length} age-filtered=${fresh.length} active=${active.length}`);

    res.json(active);
  } catch (err: any) {
    res.status(502).json({ error: "Could not reach upstream API", detail: err?.message });
  }
});

// Debug endpoint — shows raw upstream data without any filtering
router.get("/debug/upstream-posts", async (req, res) => {
  try {
    const upstream = await fetch(`${EXTERNAL}/api/all-posts?t=${Date.now()}`);
    if (!upstream.ok) {
      res.status(upstream.status).json({ error: "Upstream failed", status: upstream.status, url: EXTERNAL });
      return;
    }
    const raw: any[] = await upstream.json();
    res.json({
      upstream_url: EXTERNAL,
      count: raw.length,
      posts: raw.map((p) => ({
        id: p.id,
        title: p.title?.slice(0, 60),
        markets_raw: p.markets,
        markets_count: Array.isArray(p.markets) ? p.markets.length
          : typeof p.markets === "string" ? "JSON string"
          : typeof p.markets,
        resolves_at_sample: Array.isArray(p.markets) && p.markets[0]?.resolves_at,
      })),
    });
  } catch (err: any) {
    res.status(502).json({ error: "Could not reach upstream", detail: err?.message, url: EXTERNAL });
  }
});

export default router;
