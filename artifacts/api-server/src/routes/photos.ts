import { Router, type IRouter } from "express";
import { db, photosTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

router.get("/photos", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const photos = await db.select().from(photosTable)
    .where(eq(photosTable.userId, req.user.id))
    .orderBy(desc(photosTable.createdAt));
  res.json({ photos });
});

router.post("/photos", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { id, objectPath, caption, createdAt } = req.body;
  const [photo] = await db.insert(photosTable).values({
    id, userId: req.user.id, objectPath, caption: caption ?? "", createdAt,
  }).returning();
  res.status(201).json(photo);
});

router.patch("/photos/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { caption } = req.body;
  const [updated] = await db.update(photosTable)
    .set({ caption: caption ?? "" })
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
