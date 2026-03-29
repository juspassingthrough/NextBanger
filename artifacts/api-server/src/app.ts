import express, { type Express } from "express";
import cors from "cors";
import session from "express-session";
import ConnectPgSimple from "connect-pg-simple";
import pinoHttp from "pino-http";
import { createProxyMiddleware } from "http-proxy-middleware";
import router from "./routes";
import { logger } from "./lib/logger";
import pool from "./lib/bet-db.js";

const PgStore = ConnectPgSimple(session);

const EXTERNAL_API = "http://24.144.81.106:3000";

const app: Express = express();
app.set("trust proxy", 1);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(
  session({
    store: new PgStore({
      pool,
      tableName: "session",
      createTableIfMissing: true,
    }),
    secret: process.env.SESSION_SECRET ?? "cwl-bet-secret-please-set-env",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    },
  }),
);

// Local routes (e.g. GET /api/healthz, POST /api/bet/*)
app.use("/api", router);

// Catch-all: forward unmatched /api/* requests to the external server
app.use(
  createProxyMiddleware({
    target: EXTERNAL_API,
    changeOrigin: true,
    pathFilter: "/api",
    on: {
      error: (_err, _req, res: any) => {
        res.status(502).json({ error: "External API unavailable" });
      },
    },
  }),
);

export default app;
