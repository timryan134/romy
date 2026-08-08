import { Router, type IRouter } from "express";
import { db, entriesTable, ideasTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

router.get("/entries", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const owner = (req.query.owner as string) || "tim";
  const entries = await db.select().from(entriesTable).where(and(eq(entriesTable.userId, userId), eq(entriesTable.owner, owner)));
  res.json({ entries });
});

router.post("/entries", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id, date, eventType, label, value, note, ideaId, owner } = req.body;
  const ownerVal = owner || "tim";
  const [entry] = await db
    .insert(entriesTable)
    .values({ id, userId, owner: ownerVal, date, eventType, label, value, note: note ?? null, ideaId: ideaId ?? null })
    .returning();
  if (ideaId) {
    const usedAt = new Date(date + "T12:00:00").getTime();
    await db.update(ideasTable).set({ usedAt }).where(and(eq(ideasTable.id, ideaId), eq(ideasTable.userId, userId)));
  }
  res.status(201).json(entry);
});

router.put("/entries/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id } = req.params;
  const { date, eventType, label, value, note, ideaId } = req.body;
  const [entry] = await db
    .update(entriesTable)
    .set({ date, eventType, label, value, note: note ?? null, ideaId: ideaId ?? null })
    .where(and(eq(entriesTable.id, id), eq(entriesTable.userId, userId)))
    .returning();
  if (!entry) { res.status(404).json({ error: "Not found" }); return; }
  if (ideaId) {
    const usedAt = new Date(date + "T12:00:00").getTime();
    await db.update(ideasTable).set({ usedAt }).where(and(eq(ideasTable.id, ideaId), eq(ideasTable.userId, userId)));
  }
  res.json(entry);
});

router.delete("/entries/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id } = req.params;
  const deleted = await db
    .delete(entriesTable)
    .where(and(eq(entriesTable.id, id), eq(entriesTable.userId, userId)))
    .returning();
  if (!deleted.length) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ success: true });
});

export default router;
