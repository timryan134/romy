import { Router, type IRouter } from "express";
import { db, experienceCategoriesTable, experiencesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

router.get("/experience-categories", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const categories = await db.select().from(experienceCategoriesTable).where(eq(experienceCategoriesTable.userId, userId));
  res.json({ categories });
});

router.post("/experience-categories", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id, name, createdAt } = req.body;
  const [cat] = await db.insert(experienceCategoriesTable).values({ id, userId, name, createdAt }).returning();
  res.status(201).json(cat);
});

router.put("/experience-categories/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id } = req.params;
  const { name } = req.body;
  const [cat] = await db.update(experienceCategoriesTable).set({ name })
    .where(and(eq(experienceCategoriesTable.id, id), eq(experienceCategoriesTable.userId, userId)))
    .returning();
  if (!cat) { res.status(404).json({ error: "Not found" }); return; }
  res.json(cat);
});

router.delete("/experience-categories/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id } = req.params;
  await db.update(experiencesTable).set({ categoryId: null })
    .where(and(eq(experiencesTable.categoryId, id), eq(experiencesTable.userId, userId)));
  const deleted = await db.delete(experienceCategoriesTable)
    .where(and(eq(experienceCategoriesTable.id, id), eq(experienceCategoriesTable.userId, userId)))
    .returning();
  if (!deleted.length) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ success: true });
});

export default router;
