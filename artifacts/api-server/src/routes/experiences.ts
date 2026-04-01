import { Router, type IRouter } from "express";
import { db, experiencesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

router.get("/experiences", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const experiences = await db.select().from(experiencesTable).where(eq(experiencesTable.userId, userId));
  res.json({ experiences });
});

router.post("/experiences", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id, title, description, rating, categoryId, onTable, sortOrder, createdAt } = req.body;
  const [exp] = await db.insert(experiencesTable).values({
    id, userId, title,
    description: description ?? null,
    rating: rating ?? null,
    categoryId: categoryId ?? null,
    onTable: onTable ?? 1,
    sortOrder: sortOrder ?? 0,
    createdAt,
  }).returning();
  res.status(201).json(exp);
});

router.put("/experiences/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id } = req.params;
  const { title, description, rating, categoryId, onTable } = req.body;
  const [exp] = await db.update(experiencesTable)
    .set({ title, description: description ?? null, rating: rating ?? null, categoryId: categoryId ?? null, onTable, updatedAt: Date.now() })
    .where(and(eq(experiencesTable.id, id), eq(experiencesTable.userId, userId)))
    .returning();
  if (!exp) { res.status(404).json({ error: "Not found" }); return; }
  res.json(exp);
});

router.patch("/experiences/:id/table", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id } = req.params;
  const { onTable } = req.body;
  const [exp] = await db.update(experiencesTable)
    .set({ onTable, updatedAt: Date.now() })
    .where(and(eq(experiencesTable.id, id), eq(experiencesTable.userId, userId)))
    .returning();
  if (!exp) { res.status(404).json({ error: "Not found" }); return; }
  res.json(exp);
});

router.patch("/experiences/reorder", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { ids } = req.body as { ids: string[] };
  await Promise.all(ids.map((id, index) =>
    db.update(experiencesTable)
      .set({ sortOrder: index })
      .where(and(eq(experiencesTable.id, id), eq(experiencesTable.userId, userId)))
  ));
  res.json({ success: true });
});

router.delete("/experiences/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id } = req.params;
  const deleted = await db.delete(experiencesTable)
    .where(and(eq(experiencesTable.id, id), eq(experiencesTable.userId, userId)))
    .returning();
  if (!deleted.length) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ success: true });
});

export default router;
