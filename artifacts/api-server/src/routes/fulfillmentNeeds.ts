import { Router, type IRouter, type Request, type Response } from "express";
import { db, fulfillmentNeedsTable } from "@workspace/db";
import { and, eq, asc } from "drizzle-orm";

const router: IRouter = Router();

// GET /api/fulfillment-needs
router.get("/fulfillment-needs", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const needs = await db.select().from(fulfillmentNeedsTable)
    .where(eq(fulfillmentNeedsTable.householdId, req.householdId!))
    .orderBy(asc(fulfillmentNeedsTable.createdAt));
  res.json({ needs });
});

// POST /api/fulfillment-needs
router.post("/fulfillment-needs", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { name, frequencyCount, frequencyUnit, durationMinutes, notes } = req.body ?? {};
  if (!name?.trim()) { res.status(400).json({ error: "name is required" }); return; }
  const [need] = await db.insert(fulfillmentNeedsTable).values({
    householdId: req.householdId!,
    name: name.trim(),
    frequencyCount: frequencyCount ?? 1,
    frequencyUnit: frequencyUnit ?? "week",
    durationMinutes: durationMinutes ?? null,
    notes: notes?.trim() || null,
  }).returning();
  res.status(201).json({ need });
});

// PUT /api/fulfillment-needs/:id
router.put("/fulfillment-needs/:id", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { name, frequencyCount, frequencyUnit, durationMinutes, notes } = req.body ?? {};
  const [need] = await db.update(fulfillmentNeedsTable)
    .set({
      ...(name !== undefined && { name: name.trim() }),
      ...(frequencyCount !== undefined && { frequencyCount }),
      ...(frequencyUnit !== undefined && { frequencyUnit }),
      ...(durationMinutes !== undefined && { durationMinutes: durationMinutes || null }),
      ...(notes !== undefined && { notes: notes?.trim() || null }),
      updatedAt: new Date(),
    })
    .where(and(
      eq(fulfillmentNeedsTable.id, Number(req.params.id)),
      eq(fulfillmentNeedsTable.householdId, req.householdId!),
    ))
    .returning();
  if (!need) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ need });
});

// DELETE /api/fulfillment-needs/:id
router.delete("/fulfillment-needs/:id", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  await db.delete(fulfillmentNeedsTable).where(and(
    eq(fulfillmentNeedsTable.id, Number(req.params.id)),
    eq(fulfillmentNeedsTable.householdId, req.householdId!),
  ));
  res.json({ ok: true });
});

export default router;
