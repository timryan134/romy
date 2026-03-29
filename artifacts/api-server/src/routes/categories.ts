import { Router, type IRouter } from "express";
import { db, categoriesTable, ideasTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

router.get("/categories", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const categories = await db.select().from(categoriesTable).where(eq(categoriesTable.userId, userId));
  res.json({ categories });
});

router.post("/categories", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id, name, createdAt } = req.body;
  const [category] = await db.insert(categoriesTable).values({ id, userId, name, createdAt }).returning();
  res.status(201).json(category);
});

router.put("/categories/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id } = req.params;
  const { name } = req.body;
  const [category] = await db
    .update(categoriesTable)
    .set({ name })
    .where(and(eq(categoriesTable.id, id), eq(categoriesTable.userId, userId)))
    .returning();
  if (!category) { res.status(404).json({ error: "Not found" }); return; }
  res.json(category);
});

router.delete("/categories/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id } = req.params;
  // Uncategorize all ideas in this category
  await db
    .update(ideasTable)
    .set({ categoryId: null })
    .where(and(eq(ideasTable.userId, userId), eq(ideasTable.categoryId, id)));
  const deleted = await db
    .delete(categoriesTable)
    .where(and(eq(categoriesTable.id, id), eq(categoriesTable.userId, userId)))
    .returning();
  if (!deleted.length) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ success: true });
});

export default router;
