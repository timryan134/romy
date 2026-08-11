import { Router } from "express";

const router = Router();

// Public — returns browser-safe config values (no secrets that should stay server-side).
// The Maps key must be in the browser to load the SDK; Google restricts it by HTTP referrer.
router.get("/config", (_req, res) => {
  res.json({
    mapsApiKey: process.env.GOOGLE_MAPS_API_KEY ?? "",
  });
});

export default router;
