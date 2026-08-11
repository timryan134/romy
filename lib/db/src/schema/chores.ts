import { pgTable, serial, integer, varchar, text, timestamp } from "drizzle-orm/pg-core";

// ── Chores ────────────────────────────────────────────────────────────────────
// Household-level repeating responsibilities (distinct from one-time Tasks).
// interval_type drives how next_due_at is computed after marking done:
//   daily   → +1 day
//   weekly  → +7 days
//   monthly → same day next month
//   yearly  → same day next year
//   custom  → +interval_days days
export const choresTable = pgTable("chores", {
  id:           serial("id").primaryKey(),
  householdId:  integer("household_id").notNull(),
  title:        varchar("title", { length: 300 }).notNull(),
  notes:        text("notes"),
  // 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom'
  intervalType: varchar("interval_type", { length: 20 }).notNull(),
  intervalDays: integer("interval_days"),          // only used when intervalType = 'custom'
  lastDoneAt:   timestamp("last_done_at", { withTimezone: true }),
  nextDueAt:    timestamp("next_due_at",  { withTimezone: true }),
  // comma-separated report tag slugs, e.g. "wife-check-in,boat-tasks"
  tags:         varchar("tags", { length: 500 }),
  createdAt:    timestamp("created_at",   { withTimezone: true }).defaultNow().notNull(),
  updatedAt:    timestamp("updated_at",   { withTimezone: true }).defaultNow().notNull(),
});

export type Chore = typeof choresTable.$inferSelect;
export type InsertChore = typeof choresTable.$inferInsert;
