import { boolean, integer, pgTable, serial, text, timestamp, varchar } from "drizzle-orm/pg-core";

export const fulfillmentNeedsTable = pgTable("fulfillment_needs", {
  id: serial("id").primaryKey(),
  householdId: integer("household_id").notNull(),
  name: varchar("name", { length: 200 }).notNull(),
  // How many times per unit
  frequencyCount: integer("frequency_count").notNull().default(1),
  // "day" | "week" | "month"
  frequencyUnit: varchar("frequency_unit", { length: 10 }).notNull().default("week"),
  // Optional: minimum duration per session in minutes
  durationMinutes: integer("duration_minutes"),
  notes: text("notes"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type FulfillmentNeed = typeof fulfillmentNeedsTable.$inferSelect;
export type InsertFulfillmentNeed = typeof fulfillmentNeedsTable.$inferInsert;
