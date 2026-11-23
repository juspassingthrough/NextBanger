# Next Banger

**Find the next banger.** A prediction game for underground music: fans compete to forecast how brand-new songs will perform on YouTube — views, likes, and comments — during the critical first 7 days after release.

![Next Banger home](docs/images/home-header.png)

## What it is

Mainstream prediction markets (Kalshi, Polymarket) can't serve underground music — there's no liquidity for the long tail. Next Banger turns that forecasting into a game anyone can play for free: browse fresh drops, place predictions on future YouTube stats, and climb the leaderboard as results come in. Every forecast generates crowd data on songs that algorithms and A&R teams otherwise have no signal on.

Built solo, end to end, in March 2026 — product design, frontend, API, database, auth, and deployment.

## What's in the app

- **Fresh Drops** — a feed of newly released tracks pulled from an upstream posts API
- **Prediction Markets** — bet on future views / likes / comments for fresh songs
- **Accounts** — register, log in, session-based auth
- **Leaderboard & High Scores** — ranked forecasters
- **My Bets & Notifications** — track your open predictions and get updates
- **API server** — markets, bets, leaderboard, and user endpoints with request/response validation

## Stack

- **Monorepo:** TypeScript + pnpm workspaces, Node 24
- **Frontend:** React + Vite (two apps: the prediction app and a public dashboard)
- **API:** Express 5
- **Database:** PostgreSQL with Drizzle ORM (plus a local SQLite store for markets)
- **Contracts:** OpenAPI spec with Orval codegen — generated React Query client and Zod schemas shared between frontend and API
- **Built with:** Replit (AI-assisted development)

## Structure

```text
artifacts/
  betting-app/   # React prediction app (dashboard, login, register)
  dashboard/     # Public-facing track feed
  api-server/    # Express API (routes: bet, all-posts, health)
lib/
  api-spec/      # OpenAPI spec + codegen config
  api-client-react/  # Generated React Query hooks
  api-zod/       # Generated Zod schemas
  db/            # Drizzle schema + connection
scripts/         # Utility scripts
```

## Running it

```bash
pnpm install
# Requires: DATABASE_URL (Postgres), SESSION_SECRET
pnpm --filter @workspace/api-server run dev   # API
pnpm --filter @workspace/betting-app run dev  # Frontend
```

## Status

v1 was published at nextbanger.xyz in March 2026 and ran a first tournament. Hosting is currently paused, so the live site is offline; this repo is the complete source. A v2 — an AI gem-prediction system trained on my own ratings — is in development separately.

— Jon Hunter, solo founder
