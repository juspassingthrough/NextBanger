import { Router } from "express";

const router = Router();
const EXTERNAL = "http://24.144.81.106:3000";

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

    res.json(data);
  } catch (err: any) {
    res.status(502).json({ error: "Could not reach upstream API", detail: err?.message });
  }
});

export default router;
