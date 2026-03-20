import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import { createProxyMiddleware } from "http-proxy-middleware";
import router from "./routes";
import { logger } from "./lib/logger";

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
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Local routes (e.g. GET /api/healthz)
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
