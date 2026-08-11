import { Router, type IRouter, type Request, type Response } from "express";
import { db, memoriesTable, householdContactsTable } from "@workspace/db";
import { and, asc, eq, isNull } from "drizzle-orm";

const router: IRouter = Router();

// ── GET /api/memories ─────────────────────────────────────────────────────────
// ?contactId=X  → memories for that contact (must belong to household)
// (no param)    → household-level memories (contactId IS NULL)
router.get("/memories", async (req: Request, res: Response) => {
  const contactIdParam = req.query.contactId;

  if (contactIdParam !== undefined) {
    const contactId = Number(contactIdParam);
    if (isNaN(contactId)) { res.status(400).json({ error: "Invalid contactId" }); return; }

    // Verify contact belongs to this household
    const [contact] = await db.select().from(householdContactsTable)
      .where(and(eq(householdContactsTable.id, contactId), eq(householdContactsTable.householdId, req.householdId!)))
      .limit(1);
    if (!contact) { res.status(404).json({ error: "Contact not found" }); return; }

    const memories = await db.select().from(memoriesTable)
      .where(and(eq(memoriesTable.householdId, req.householdId!), eq(memoriesTable.contactId, contactId)))
      .orderBy(asc(memoriesTable.createdAt));
    res.json({ memories });
  } else {
    // Household-level memories only
    const memories = await db.select().from(memoriesTable)
      .where(and(eq(memoriesTable.householdId, req.householdId!), isNull(memoriesTable.contactId)))
      .orderBy(asc(memoriesTable.createdAt));
    res.json({ memories });
  }
});

// ── POST /api/memories ────────────────────────────────────────────────────────
router.post("/memories", async (req: Request, res: Response) => {
  const { contactId, label, content } = req.body ?? {};

  if (!content || typeof content !== "string" || !content.trim()) {
    res.status(400).json({ error: "content is required" }); return;
  }

  // If contactId is provided, verify it belongs to this household
  if (contactId != null) {
    const [contact] = await db.select().from(householdContactsTable)
      .where(and(eq(householdContactsTable.id, Number(contactId)), eq(householdContactsTable.householdId, req.householdId!)))
      .limit(1);
    if (!contact) { res.status(404).json({ error: "Contact not found" }); return; }
  }

  const [memory] = await db.insert(memoriesTable).values({
    householdId: req.householdId!,
    contactId: contactId != null ? Number(contactId) : null,
    label: label?.trim() || null,
    content: content.trim(),
  }).returning();

  res.json({ memory });
});

// ── PUT /api/memories/:id ─────────────────────────────────────────────────────
router.put("/memories/:id", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const { label, content } = req.body ?? {};
  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (label !== undefined) updates.label = label?.trim() || null;
  if (content !== undefined) {
    if (!content.trim()) { res.status(400).json({ error: "content cannot be empty" }); return; }
    updates.content = content.trim();
  }

  const [memory] = await db.update(memoriesTable)
    .set(updates)
    .where(and(eq(memoriesTable.id, id), eq(memoriesTable.householdId, req.householdId!)))
    .returning();

  if (!memory) { res.status(404).json({ error: "Memory not found" }); return; }
  res.json({ memory });
});

// ── DELETE /api/memories/:id ──────────────────────────────────────────────────
router.delete("/memories/:id", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  await db.delete(memoriesTable)
    .where(and(eq(memoriesTable.id, id), eq(memoriesTable.householdId, req.householdId!)));

  res.json({ ok: true });
});

export default router;
