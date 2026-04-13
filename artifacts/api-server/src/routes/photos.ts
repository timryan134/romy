import { Router, type IRouter } from "express";
import { db, photosTable, photoCategoriesTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

// ── Photo Categories ──────────────────────────────────────────────────────────

router.get("/photo-categories", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const cats = await db.select().from(photoCategoriesTable)
    .where(eq(photoCategoriesTable.userId, req.user.id))
    .orderBy(photoCategoriesTable.createdAt);
  res.json({ categories: cats });
});

router.post("/photo-categories", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { id, name, createdAt } = req.body;
  const [cat] = await db.insert(photoCategoriesTable).values({
    id, userId: req.user.id, name, createdAt,
  }).returning();
  res.status(201).json(cat);
});

router.patch("/photo-categories/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { name } = req.body;
  const [updated] = await db.update(photoCategoriesTable)
    .set({ name })
    .where(and(eq(photoCategoriesTable.id, req.params.id), eq(photoCategoriesTable.userId, req.user.id)))
    .returning();
  if (!updated) { res.status(404).json({ error: "Not found" }); return; }
  res.json(updated);
});

router.delete("/photo-categories/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  await db.delete(photoCategoriesTable)
    .where(and(eq(photoCategoriesTable.id, req.params.id), eq(photoCategoriesTable.userId, req.user.id)));
  await db.update(photosTable)
    .set({ categoryId: null })
    .where(and(eq(photosTable.categoryId, req.params.id), eq(photosTable.userId, req.user.id)));
  res.json({ success: true });
});

// ── Photos ────────────────────────────────────────────────────────────────────

router.get("/photos", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const photos = await db.select().from(photosTable)
    .where(eq(photosTable.userId, req.user.id))
    .orderBy(desc(photosTable.createdAt));
  res.json({ photos });
});

router.post("/photos", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { id, objectPath, caption, categoryId, createdAt } = req.body;
  const [photo] = await db.insert(photosTable).values({
    id, userId: req.user.id, objectPath, caption: caption ?? "", categoryId: categoryId ?? null, createdAt,
  }).returning();
  res.status(201).json(photo);
});

router.patch("/photos/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { caption, categoryId } = req.body;
  const updateData: Record<string, unknown> = {};
  if (caption !== undefined) updateData.caption = caption;
  if (categoryId !== undefined) updateData.categoryId = categoryId ?? null;
  const [updated] = await db.update(photosTable)
    .set(updateData)
    .where(and(eq(photosTable.id, req.params.id), eq(photosTable.userId, req.user.id)))
    .returning();
  if (!updated) { res.status(404).json({ error: "Not found" }); return; }
  res.json(updated);
});

router.delete("/photos/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const deleted = await db.delete(photosTable)
    .where(and(eq(photosTable.id, req.params.id), eq(photosTable.userId, req.user.id)))
    .returning();
  if (!deleted.length) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ success: true });
});

export default router;
