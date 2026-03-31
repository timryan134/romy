import { Router, type IRouter } from "express";
import { db, linksTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

router.get("/links", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const links = await db.select().from(linksTable).where(eq(linksTable.userId, userId));
  res.json({ links });
});

router.post("/links", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id, title, url, description, body, categoryId, thumbnailPath, createdAt } = req.body;
  const [link] = await db
    .insert(linksTable)
    .values({ id, userId, title, url, description: description ?? null, body: body ?? null, categoryId: categoryId ?? null, thumbnailPath: thumbnailPath ?? null, createdAt })
    .returning();
  res.status(201).json(link);
});

router.put("/links/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id } = req.params;
  const { title, url, description, body, categoryId, thumbnailPath } = req.body;
  const updatedAt = Date.now();
  const [link] = await db
    .update(linksTable)
    .set({ title, url, description: description ?? null, body: body ?? null, categoryId: categoryId ?? null, thumbnailPath: thumbnailPath ?? null, updatedAt })
    .where(and(eq(linksTable.id, id), eq(linksTable.userId, userId)))
    .returning();
  if (!link) { res.status(404).json({ error: "Not found" }); return; }
  res.json(link);
});

router.patch("/links/:id/favorite", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id } = req.params;
  const { isFavorite } = req.body;
  const [link] = await db
    .update(linksTable)
    .set({ isFavorite: isFavorite ? 1 : 0, updatedAt: Date.now() })
    .where(and(eq(linksTable.id, id), eq(linksTable.userId, userId)))
    .returning();
  if (!link) { res.status(404).json({ error: "Not found" }); return; }
  res.json(link);
});

router.delete("/links/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id } = req.params;
  const deleted = await db
    .delete(linksTable)
    .where(and(eq(linksTable.id, id), eq(linksTable.userId, userId)))
    .returning();
  if (!deleted.length) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ success: true });
});

export default router;
