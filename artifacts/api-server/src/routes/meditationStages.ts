import { Router, type IRouter } from "express";
import { db, meditationStagesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

router.get("/meditation-stages", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const stages = await db.select().from(meditationStagesTable).where(eq(meditationStagesTable.userId, req.user.id));
  res.json({ stages });
});

router.post("/meditation-stages", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { id, prompt, durationSeconds, stageType, contentTypes, sortOrder, createdAt } = req.body;
  const [stage] = await db.insert(meditationStagesTable).values({
    id, userId: req.user.id, prompt, durationSeconds,
    stageType: stageType ?? "standard", contentTypes: contentTypes ?? "[]",
    sortOrder: sortOrder ?? 0, createdAt,
  }).returning();
  res.status(201).json(stage);
});

router.put("/meditation-stages/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { prompt, durationSeconds, stageType, contentTypes } = req.body;
  const [stage] = await db.update(meditationStagesTable)
    .set({ prompt, durationSeconds, stageType: stageType ?? "standard", contentTypes: contentTypes ?? "[]" })
    .where(and(eq(meditationStagesTable.id, req.params.id), eq(meditationStagesTable.userId, req.user.id)))
    .returning();
  if (!stage) { res.status(404).json({ error: "Not found" }); return; }
  res.json(stage);
});

router.patch("/meditation-stages/reorder", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { ids } = req.body as { ids: string[] };
  await Promise.all(ids.map((id, index) =>
    db.update(meditationStagesTable)
      .set({ sortOrder: index })
      .where(and(eq(meditationStagesTable.id, id), eq(meditationStagesTable.userId, req.user.id)))
  ));
  res.json({ success: true });
});

router.delete("/meditation-stages/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const deleted = await db.delete(meditationStagesTable)
    .where(and(eq(meditationStagesTable.id, req.params.id), eq(meditationStagesTable.userId, req.user.id)))
    .returning();
  if (!deleted.length) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ success: true });
});

export default router;
