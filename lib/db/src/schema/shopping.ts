import { pgTable, serial, text, varchar, boolean, integer, timestamp } from "drizzle-orm/pg-core";

// ── Shopping Stores ───────────────────────────────────────────────────────────
export const shoppingStoresTable = pgTable("shopping_stores", {
  id: serial("id").primaryKey(),
  householdId: integer("household_id").notNull(),
  name: varchar("name", { length: 200 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type ShoppingStore = typeof shoppingStoresTable.$inferSelect;
export type InsertShoppingStore = typeof shoppingStoresTable.$inferInsert;

// ── Shopping Items ─────────────────────────────────────────────────────────────
// Each row is a *known* item the household buys, with an optional preferred store.
// `inCart` = currently needs to be purchased (on the active shopping list).
export const shoppingItemsTable = pgTable("shopping_items", {
  id: serial("id").primaryKey(),
  householdId: integer("household_id").notNull(),
  storeId: integer("store_id"),               // FK → shopping_stores.id; null = no preferred store
  name: varchar("name", { length: 200 }).notNull(),
  notes: text("notes"),
  quantity: varchar("quantity", { length: 50 }), // e.g. "2 bottles", "1 box"
  inCart: boolean("in_cart").notNull().default(false), // true = on the active shopping list
  addedByContactId: integer("added_by_contact_id"),   // FK → household_contacts.id; who last added this to the cart
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type ShoppingItem = typeof shoppingItemsTable.$inferSelect;
export type InsertShoppingItem = typeof shoppingItemsTable.$inferInsert;
