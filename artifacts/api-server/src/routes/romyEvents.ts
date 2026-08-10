/**
 * GET /api/romy/events  — Server-Sent Events stream for Romy activity
 * Requires authentication (browser connects with session cookie).
 */
import { Router } from "express";
import { addSseClient, removeSseClient } from "../lib/romyEvents";

const router = Router();

router.get("/romy/events", (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).end();
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no"); // disable nginx buffering
  res.flushHeaders();

  // Send a heartbeat comment every 25s to keep the connection alive
  const heartbeat = setInterval(() => {
    try {
      res.write(": heartbeat\n\n");
    } catch {
      clearInterval(heartbeat);
    }
  }, 25_000);

  addSseClient(res);

  req.on("close", () => {
    clearInterval(heartbeat);
    removeSseClient(res);
  });
});

export default router;
