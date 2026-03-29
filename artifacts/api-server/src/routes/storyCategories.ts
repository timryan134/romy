import { Router, type IRouter } from "express";
import { db, storyCategoriesTable, storiesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

router.get("/story-categories", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const categories = await db.select().from(storyCategoriesTable).where(eq(storyCategoriesTable.userId, userId));
  res.json({ categories });
});

router.post("/story-categories", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id, name, createdAt } = req.body;
  const [category] = await db.insert(storyCategoriesTable).values({ id, userId, name, createdAt }).returning();
  res.status(201).json(category);
});

router.put("/story-categories/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id } = req.params;
  const { name } = req.body;
  const [category] = await db
    .update(storyCategoriesTable)
    .set({ name })
    .where(and(eq(storyCategoriesTable.id, id), eq(storyCategoriesTable.userId, userId)))
    .returning();
  if (!category) { res.status(404).json({ error: "Not found" }); return; }
  res.json(category);
});

router.delete("/story-categories/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id } = req.params;
  await db
    .update(storiesTable)
    .set({ categoryId: null })
    .where(and(eq(storiesTable.userId, userId), eq(storiesTable.categoryId, id)));
  const deleted = await db
    .delete(storyCategoriesTable)
    .where(and(eq(storyCategoriesTable.id, id), eq(storyCategoriesTable.userId, userId)))
    .returning();
  if (!deleted.length) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ success: true });
});

export default router;
