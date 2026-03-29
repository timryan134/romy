import { Router, type IRouter } from "express";
import { db, storiesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

router.get("/stories", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const stories = await db.select().from(storiesTable).where(eq(storiesTable.userId, userId));
  res.json({ stories });
});

router.post("/stories", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id, title, description, body, categoryId, createdAt } = req.body;
  const [story] = await db
    .insert(storiesTable)
    .values({ id, userId, title, description: description ?? null, body, categoryId: categoryId ?? null, createdAt })
    .returning();
  res.status(201).json(story);
});

router.put("/stories/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id } = req.params;
  const { title, description, body, categoryId } = req.body;
  const updatedAt = Date.now();
  const [story] = await db
    .update(storiesTable)
    .set({ title, description: description ?? null, body, categoryId: categoryId ?? null, updatedAt })
    .where(and(eq(storiesTable.id, id), eq(storiesTable.userId, userId)))
    .returning();
  if (!story) { res.status(404).json({ error: "Not found" }); return; }
  res.json(story);
});

router.delete("/stories/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id } = req.params;
  const deleted = await db
    .delete(storiesTable)
    .where(and(eq(storiesTable.id, id), eq(storiesTable.userId, userId)))
    .returning();
  if (!deleted.length) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ success: true });
});

export default router;
