import { Router, type IRouter } from "express";
import { db, hotThoughtsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

router.get("/hot-thoughts", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const thoughts = await db.select().from(hotThoughtsTable).where(eq(hotThoughtsTable.userId, req.user.id));
  res.json({ thoughts });
});

router.post("/hot-thoughts", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { id, text, videoPath, sortOrder, createdAt } = req.body;
  const [thought] = await db.insert(hotThoughtsTable).values({
    id, userId: req.user.id, text, videoPath: videoPath ?? null, sortOrder: sortOrder ?? 0, createdAt,
  }).returning();
  res.status(201).json(thought);
});

router.put("/hot-thoughts/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { text, videoPath } = req.body;
  const [thought] = await db.update(hotThoughtsTable)
    .set({ text, videoPath: videoPath ?? null })
    .where(and(eq(hotThoughtsTable.id, req.params.id), eq(hotThoughtsTable.userId, req.user.id)))
    .returning();
  if (!thought) { res.status(404).json({ error: "Not found" }); return; }
  res.json(thought);
});

router.delete("/hot-thoughts/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const deleted = await db.delete(hotThoughtsTable)
    .where(and(eq(hotThoughtsTable.id, req.params.id), eq(hotThoughtsTable.userId, req.user.id)))
    .returning();
  if (!deleted.length) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ success: true });
});

export default router;
