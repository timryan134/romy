import { Router, type IRouter } from "express";
import { db, linkCategoriesTable, linksTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

router.get("/link-categories", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const categories = await db.select().from(linkCategoriesTable).where(eq(linkCategoriesTable.userId, userId));
  res.json({ categories });
});

router.post("/link-categories", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id, name, createdAt } = req.body;
  const [cat] = await db.insert(linkCategoriesTable).values({ id, userId, name, createdAt }).returning();
  res.status(201).json(cat);
});

router.put("/link-categories/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id } = req.params;
  const { name } = req.body;
  const [cat] = await db
    .update(linkCategoriesTable)
    .set({ name })
    .where(and(eq(linkCategoriesTable.id, id), eq(linkCategoriesTable.userId, userId)))
    .returning();
  if (!cat) { res.status(404).json({ error: "Not found" }); return; }
  res.json(cat);
});

router.delete("/link-categories/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id } = req.params;
  await db.update(linksTable).set({ categoryId: null }).where(and(eq(linksTable.categoryId, id), eq(linksTable.userId, userId)));
  const deleted = await db.delete(linkCategoriesTable).where(and(eq(linkCategoriesTable.id, id), eq(linkCategoriesTable.userId, userId))).returning();
  if (!deleted.length) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ success: true });
});

export default router;
