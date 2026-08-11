import express, { type Express, type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import router from "./routes";
import romyWebhookRouter from "./routes/romyWebhook";
import romyEventsRouter from "./routes/romyEvents";
import { logger } from "./lib/logger";
import { authMiddleware } from "./middlewares/authMiddleware";

const app: Express = express();

// ── Request logging ───────────────────────────────────────────────────────────
app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return { id: req.id, method: req.method, url: req.url?.split("?")[0] };
      },
      res(res) {
        return { statusCode: res.statusCode };
      },
    },
  }),
);

// ── CORS ──────────────────────────────────────────────────────────────────────
// Allow requests from Replit preview domains only. Same-origin browser requests
// never include an Origin header, so they pass through unconditionally.
// Arbitrary external origins are rejected to prevent CSRF via credentialed XHR.
const ALLOWED_ORIGIN = /(\.(replit\.dev|repl\.co)(:\d+)?$|^https:\/\/fulfillment-tracker\.com$)/;
app.use(
  cors({
    credentials: true,
    origin(origin, callback) {
      // No origin = same-origin or non-browser (curl, mobile) — allow.
      if (!origin || ALLOWED_ORIGIN.test(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`CORS: origin not allowed: ${origin}`));
      }
    },
  }),
);

app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── Romy webhook (unauthenticated — inbound from OpenPhone) ───────────────────
app.use("/api", romyWebhookRouter);

// ── Session auth — populates req.user / req.householdId ──────────────────────
app.use(authMiddleware);

// ── Romy SSE — authenticated browser clients only ────────────────────────────
app.use("/api", romyEventsRouter);

// ── All other API routes (protected via requireAuth in routes/index.ts) ───────
app.use("/api", router);

// ── Global error handler ──────────────────────────────────────────────────────
// Express 5 automatically forwards async handler rejections to this.
// Returns a structured JSON error rather than Express's HTML default page.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  const message = err instanceof Error ? err.message : "Internal server error";
  const status = (err as { status?: number })?.status ?? 500;
  logger.error({ err, url: req.url, method: req.method }, "Unhandled error");
  if (!res.headersSent) {
    res.status(status).json({ error: message });
  }
});

export default app;
