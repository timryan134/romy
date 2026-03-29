import { Router, type IRouter } from "express";
import { db, entriesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

router.get("/entries", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const userId = req.user.id;
  const entries = await db
    .select()
    .from(entriesTable)
    .where(eq(entriesTable.userId, userId));
  res.json({ entries });
});

router.post("/entries", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const userId = req.user.id;
  const { id, date, eventType, label, value, note } = req.body;
  const [entry] = await db
    .insert(entriesTable)
    .values({ id, userId, date, eventType, label, value, note: note ?? null })
    .returning();
  res.status(201).json(entry);
});

router.put("/entries/:id", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const userId = req.user.id;
  const { id } = req.params;
  const { date, eventType, label, value, note } = req.body;
  const [entry] = await db
    .update(entriesTable)
    .set({ date, eventType, label, value, note: note ?? null })
    .where(and(eq(entriesTable.id, id), eq(entriesTable.userId, userId)))
    .returning();
  if (!entry) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.json(entry);
});

router.delete("/entries/:id", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const userId = req.user.id;
  const { id } = req.params;
  const deleted = await db
    .delete(entriesTable)
    .where(and(eq(entriesTable.id, id), eq(entriesTable.userId, userId)))
    .returning();
  if (!deleted.length) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.json({ success: true });
});

export default router;
