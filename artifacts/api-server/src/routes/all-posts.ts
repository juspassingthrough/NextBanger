import { Router } from "express";

const router = Router();
const EXTERNAL = "http://24.144.81.106:3000";

router.get("/all-posts", async (req, res) => {
  const t = Date.now();

  try {
    const postsResp = await fetch(`${EXTERNAL}/api/all-posts?t=${t}`);
    if (!postsResp.ok) {
      res.status(postsResp.status).json({ error: "Failed to fetch posts from upstream" });
      return;
    }
    const posts: any[] = await postsResp.json();

    const [marketsResult, predsResult] = await Promise.allSettled([
      fetch(`${EXTERNAL}/api/markets?t=${t}`),
      fetch(`${EXTERNAL}/api/bot-predictions?t=${t}`),
    ]);

    let allMarkets: any[] = [];
    let allPredictions: any[] = [];

    if (marketsResult.status === "fulfilled" && marketsResult.value.ok) {
      allMarkets = await marketsResult.value.json();
    }
    if (predsResult.status === "fulfilled" && predsResult.value.ok) {
      allPredictions = await predsResult.value.json();
    }

    const marketsByPostId = new Map<number, any[]>();
    for (const m of allMarkets) {
      const pid = Number(m.post_id);
      if (!marketsByPostId.has(pid)) marketsByPostId.set(pid, []);
      marketsByPostId.get(pid)!.push(m);
    }

    const predsByMarketId = new Map<number, any[]>();
    for (const p of allPredictions) {
      const mid = Number(p.market_id);
      if (!predsByMarketId.has(mid)) predsByMarketId.set(mid, []);
      predsByMarketId.get(mid)!.push(p);
    }

    const enriched = posts.map((post: any) => {
      const markets = marketsByPostId.get(Number(post.id)) ?? [];
      const bot_predictions = markets.flatMap(
        (m: any) => predsByMarketId.get(Number(m.id)) ?? []
      );
      return { ...post, markets, bot_predictions };
    });

    res.json(enriched);
  } catch (err: any) {
    res.status(500).json({ error: "Enrichment failed", detail: err?.message });
  }
});

export default router;
