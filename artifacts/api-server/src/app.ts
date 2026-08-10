import express, { type Express } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import router from "./routes";
import romyWebhookRouter from "./routes/romyWebhook";
import romyEventsRouter from "./routes/romyEvents";
import { logger } from "./lib/logger";
import { authMiddleware } from "./middlewares/authMiddleware";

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
app.use(cors({ credentials: true, origin: true }));
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
// Romy webhook — must be before authMiddleware (no session cookie from OpenPhone)
app.use("/api", romyWebhookRouter);

app.use(authMiddleware);

// Romy SSE — authenticated browser clients only
app.use("/api", romyEventsRouter);

app.use("/api", router);

export default app;
