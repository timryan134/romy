import { Router, type IRouter } from "express";
import { db, ideasTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

router.get("/ideas", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const ideas = await db.select().from(ideasTable).where(eq(ideasTable.userId, userId));
  res.json({ ideas });
});

router.post("/ideas", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id, title, details, categoryId, createdAt } = req.body;
  const [idea] = await db
    .insert(ideasTable)
    .values({ id, userId, title, details: details ?? null, categoryId: categoryId ?? null, createdAt })
    .returning();
  res.status(201).json(idea);
});

router.put("/ideas/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id } = req.params;
  const { title, details, categoryId } = req.body;
  const [idea] = await db
    .update(ideasTable)
    .set({ title, details: details ?? null, categoryId: categoryId ?? null })
    .where(and(eq(ideasTable.id, id), eq(ideasTable.userId, userId)))
    .returning();
  if (!idea) { res.status(404).json({ error: "Not found" }); return; }
  res.json(idea);
});

router.patch("/ideas/:id/use", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id } = req.params;
  const { entryDate } = req.body; // "YYYY-MM-DD"
  const usedAt = entryDate ? new Date(entryDate).getTime() : Date.now();
  const [idea] = await db
    .update(ideasTable)
    .set({ usedAt })
    .where(and(eq(ideasTable.id, id), eq(ideasTable.userId, userId)))
    .returning();
  if (!idea) { res.status(404).json({ error: "Not found" }); return; }
  res.json(idea);
});

router.delete("/ideas/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id } = req.params;
  const deleted = await db
    .delete(ideasTable)
    .where(and(eq(ideasTable.id, id), eq(ideasTable.userId, userId)))
    .returning();
  if (!deleted.length) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ success: true });
});

export default router;
