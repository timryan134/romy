import { Router, type IRouter } from "express";
import { db, meditationSoundsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { randomUUID } from "crypto";

const router: IRouter = Router();

const VALID_TYPES = ["begin", "stage_switch", "end"] as const;
type SoundType = (typeof VALID_TYPES)[number];

router.get("/meditation-sounds", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const sounds = await db.select().from(meditationSoundsTable).where(eq(meditationSoundsTable.userId, req.user.id));
  res.json({ sounds });
});

router.put("/meditation-sounds/:type", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const soundType = req.params.type as SoundType;
  if (!VALID_TYPES.includes(soundType)) { res.status(400).json({ error: "Invalid sound type" }); return; }
  const { objectPath, originalName } = req.body;
  if (!objectPath) { res.status(400).json({ error: "objectPath required" }); return; }

  const userId = req.user.id;
  const existing = await db.select().from(meditationSoundsTable)
    .where(and(eq(meditationSoundsTable.userId, userId), eq(meditationSoundsTable.soundType, soundType)));

  if (existing.length > 0) {
    const [updated] = await db.update(meditationSoundsTable)
      .set({ objectPath, originalName: originalName ?? "Custom sound", updatedAt: Date.now() })
      .where(and(eq(meditationSoundsTable.userId, userId), eq(meditationSoundsTable.soundType, soundType)))
      .returning();
    res.json(updated);
  } else {
    const [created] = await db.insert(meditationSoundsTable).values({
      id: randomUUID(), userId, soundType, objectPath,
      originalName: originalName ?? "Custom sound", updatedAt: Date.now(),
    }).returning();
    res.json(created);
  }
});

router.delete("/meditation-sounds/:type", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const soundType = req.params.type as SoundType;
  if (!VALID_TYPES.includes(soundType)) { res.status(400).json({ error: "Invalid sound type" }); return; }
  await db.delete(meditationSoundsTable)
    .where(and(eq(meditationSoundsTable.userId, req.user.id), eq(meditationSoundsTable.soundType, soundType)));
  res.json({ success: true });
});

export default router;
