/**
 * Shopping list routes
 *
 * GET    /api/shopping/stores          — list all stores for this household
 * POST   /api/shopping/stores          — create a store
 * DELETE /api/shopping/stores/:id      — delete a store
 *
 * GET    /api/shopping/items           — list all items for this household
 * POST   /api/shopping/items           — create an item
 * PATCH  /api/shopping/items/:id       — update (in_cart, name, store, notes, quantity)
 * DELETE /api/shopping/items/:id       — delete an item
 *
 * POST   /api/shopping/items/:id/cart  — toggle in_cart
 */
import { Router, type IRouter, type Request, type Response } from "express";
import { db, shoppingStoresTable, shoppingItemsTable } from "@workspace/db";
import { eq, and, asc } from "drizzle-orm";

const router: IRouter = Router();

const auth = (req: Request, res: Response): boolean => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return false; }
  return true;
};

function param(v: string | string[]): number {
  const s = Array.isArray(v) ? v[0] : v;
  return parseInt(s ?? "0", 10);
}

// ── Stores ────────────────────────────────────────────────────────────────────

router.get("/shopping/stores", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const stores = await db.select().from(shoppingStoresTable)
    .where(eq(shoppingStoresTable.householdId, req.householdId!))
    .orderBy(asc(shoppingStoresTable.name));
  res.json({ stores });
});

router.post("/shopping/stores", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const { name } = req.body ?? {};
  if (!name?.trim()) { res.status(400).json({ error: "name required" }); return; }

  // Upsert by name (case-insensitive — if store exists, return it)
  const existing = await db.select().from(shoppingStoresTable)
    .where(eq(shoppingStoresTable.householdId, req.householdId!));
  const found = existing.find(s => s.name.toLowerCase() === (name as string).trim().toLowerCase());
  if (found) { res.json({ store: found }); return; }

  const [store] = await db.insert(shoppingStoresTable)
    .values({ householdId: req.householdId!, name: (name as string).trim() })
    .returning();
  res.json({ store });
});

router.delete("/shopping/stores/:id", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const id = param(req.params.id);
  await db.delete(shoppingStoresTable)
    .where(and(eq(shoppingStoresTable.id, id), eq(shoppingStoresTable.householdId, req.householdId!)));
  res.json({ ok: true });
});

// ── Items ─────────────────────────────────────────────────────────────────────

router.get("/shopping/items", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const items = await db.select().from(shoppingItemsTable)
    .where(eq(shoppingItemsTable.householdId, req.householdId!))
    .orderBy(asc(shoppingItemsTable.name));
  res.json({ items });
});

router.post("/shopping/items", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const { name, storeId, notes, quantity, inCart } = req.body ?? {};
  if (!name?.trim()) { res.status(400).json({ error: "name required" }); return; }
  const [item] = await db.insert(shoppingItemsTable)
    .values({
      householdId: req.householdId!,
      name: (name as string).trim(),
      storeId: storeId ?? null,
      notes: notes ?? null,
      quantity: quantity ?? null,
      inCart: inCart ?? false,
    })
    .returning();
  res.json({ item });
});

router.patch("/shopping/items/:id", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const id = param(req.params.id);
  const { name, storeId, notes, quantity, inCart } = req.body ?? {};
  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (name !== undefined) updates.name = (name as string).trim();
  if (storeId !== undefined) updates.storeId = storeId;
  if (notes !== undefined) updates.notes = notes;
  if (quantity !== undefined) updates.quantity = quantity;
  if (inCart !== undefined) updates.inCart = inCart;

  const [item] = await db.update(shoppingItemsTable)
    .set(updates)
    .where(and(eq(shoppingItemsTable.id, id), eq(shoppingItemsTable.householdId, req.householdId!)))
    .returning();
  if (!item) { res.status(404).json({ error: "Item not found" }); return; }
  res.json({ item });
});

router.delete("/shopping/items/:id", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const id = param(req.params.id);
  await db.delete(shoppingItemsTable)
    .where(and(eq(shoppingItemsTable.id, id), eq(shoppingItemsTable.householdId, req.householdId!)));
  res.json({ ok: true });
});

// Toggle in_cart status
router.post("/shopping/items/:id/cart", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const id = param(req.params.id);
  const [current] = await db.select().from(shoppingItemsTable)
    .where(and(eq(shoppingItemsTable.id, id), eq(shoppingItemsTable.householdId, req.householdId!)))
    .limit(1);
  if (!current) { res.status(404).json({ error: "Item not found" }); return; }
  const [item] = await db.update(shoppingItemsTable)
    .set({ inCart: !current.inCart, updatedAt: new Date() })
    .where(eq(shoppingItemsTable.id, id))
    .returning();
  res.json({ item });
});

export default router;
