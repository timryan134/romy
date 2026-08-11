import { Router } from "express";
import { getCostSummary } from "../lib/costTracking";

const router = Router();

router.get("/costs", async (req, res) => {
  try {
    const summary = await getCostSummary(req.householdId!);
    res.json(summary);
  } catch (err: any) {
    res.status(500).json({ error: err.message ?? "Failed to load costs" });
  }
});

export default router;
