import express, { type Express } from "express";
import cors from "cors";
import session from "express-session";
import SessionFileStore from "session-file-store";
import pinoHttp from "pino-http";
import { createProxyMiddleware } from "http-proxy-middleware";
import path from "path";
import router from "./routes";
import { logger } from "./lib/logger";

const FileStore = SessionFileStore(session);

const EXTERNAL_API = "http://24.144.81.106:3000";

const app: Express = express();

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

// Session middleware — persisted to disk so logins survive server restarts
const cwd = process.cwd();
const SESSION_DIR = path.basename(cwd) === "api-server"
  ? path.resolve(cwd, ".sessions")
  : path.resolve(cwd, "artifacts/api-server/.sessions");
app.use(
  session({
    store: new FileStore({
      path: SESSION_DIR,
      ttl: 7 * 24 * 3600,   // 7 days in seconds
      retries: 0,
      logFn: () => {},       // silence verbose file-store logs
    }),
    secret: process.env.SESSION_SECRET ?? "cowabungalink-bet-secret-changeme",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: false,
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    },
  }),
);

// Local routes (e.g. GET /api/healthz, POST /api/bet/*)
app.use("/api", router);

// Catch-all: forward unmatched /api/* requests to the external server.
// Mounted at app root so the full path (including /api) is preserved.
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
