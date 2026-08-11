import { Router } from "express";
import { db, choresTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router = Router();

// ── Helpers ───────────────────────────────────────────────────────────────────

function computeNextDue(intervalType: string, intervalDays: number | null, from: Date = new Date()): Date {
  const d = new Date(from);
  switch (intervalType) {
    case "daily":   d.setDate(d.getDate() + 1); break;
    case "weekly":  d.setDate(d.getDate() + 7); break;
    case "monthly": d.setMonth(d.getMonth() + 1); break;
    case "yearly":  d.setFullYear(d.getFullYear() + 1); break;
    case "custom":  d.setDate(d.getDate() + (intervalDays ?? 1)); break;
  }
  return d;
}

const VALID_INTERVAL_TYPES = ["daily", "weekly", "monthly", "yearly", "custom"];

// ── GET /api/chores ───────────────────────────────────────────────────────────

router.get("/chores", async (req, res) => {
  const rows = await db
    .select()
    .from(choresTable)
    .where(eq(choresTable.householdId, req.householdId!));

  // Sort: overdue first, then by next_due_at ascending, nulls last
  rows.sort((a, b) => {
    const aTime = a.nextDueAt?.getTime() ?? Infinity;
    const bTime = b.nextDueAt?.getTime() ?? Infinity;
    return aTime - bTime;
  });

  res.json({ chores: rows });
});

// ── POST /api/chores ──────────────────────────────────────────────────────────

router.post("/chores", async (req, res) => {
  const { title, notes, intervalType, intervalDays, tags } = req.body ?? {};

  if (!title?.trim()) { res.status(400).json({ error: "title required" }); return; }
  if (!VALID_INTERVAL_TYPES.includes(intervalType)) {
    res.status(400).json({ error: `intervalType must be one of ${VALID_INTERVAL_TYPES.join(", ")}` });
    return;
  }
  if (intervalType === "custom" && (!intervalDays || intervalDays < 1)) {
    res.status(400).json({ error: "intervalDays required for custom interval" });
    return;
  }

  // Start as due now so it surfaces immediately
  const nextDueAt = new Date();

  const tagsStr = Array.isArray(tags) ? tags.join(",") : (tags?.trim() || null);

  const [row] = await db.insert(choresTable).values({
    householdId:  req.householdId!,
    title:        title.trim(),
    notes:        notes?.trim() || null,
    intervalType,
    intervalDays: intervalType === "custom" ? Number(intervalDays) : null,
    nextDueAt,
    tags:         tagsStr,
  }).returning();

  res.status(201).json({ chore: row });
});

// ── PATCH /api/chores/:id ─────────────────────────────────────────────────────

router.patch("/chores/:id", async (req, res) => {
  const id = Number(req.params.id);
  const { title, notes, intervalType, intervalDays, tags } = req.body ?? {};

  const updates: Partial<typeof choresTable.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (title !== undefined)        updates.title = title.trim();
  if (notes !== undefined)        updates.notes = notes?.trim() || null;
  if (tags  !== undefined)        updates.tags  = Array.isArray(tags) ? tags.join(",") : (tags?.trim() || null);
  if (intervalType !== undefined) {
    if (!VALID_INTERVAL_TYPES.includes(intervalType)) {
      res.status(400).json({ error: "invalid intervalType" }); return;
    }
    updates.intervalType = intervalType;
    updates.intervalDays = intervalType === "custom" ? Number(intervalDays) : null;
  }

  const [row] = await db
    .update(choresTable)
    .set(updates)
    .where(and(eq(choresTable.id, id), eq(choresTable.householdId, req.householdId!)))
    .returning();

  if (!row) { res.status(404).json({ error: "not found" }); return; }
  res.json({ chore: row });
});

// ── POST /api/chores/:id/done ─────────────────────────────────────────────────

router.post("/chores/:id/done", async (req, res) => {
  const id = Number(req.params.id);

  const [existing] = await db
    .select()
    .from(choresTable)
    .where(and(eq(choresTable.id, id), eq(choresTable.householdId, req.householdId!)))
    .limit(1);

  if (!existing) { res.status(404).json({ error: "not found" }); return; }

  const now = new Date();
  const nextDueAt = computeNextDue(existing.intervalType, existing.intervalDays, now);

  const [row] = await db
    .update(choresTable)
    .set({ lastDoneAt: now, nextDueAt, updatedAt: now })
    .where(eq(choresTable.id, id))
    .returning();

  res.json({ chore: row });
});

// ── DELETE /api/chores/:id ────────────────────────────────────────────────────

router.delete("/chores/:id", async (req, res) => {
  const id = Number(req.params.id);

  await db
    .delete(choresTable)
    .where(and(eq(choresTable.id, id), eq(choresTable.householdId, req.householdId!)));

  res.json({ success: true });
});

export default router;
