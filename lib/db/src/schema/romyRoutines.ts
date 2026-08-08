import { pgTable, serial, varchar, text, real, timestamp } from "drizzle-orm/pg-core";

/**
 * Recurring household behaviors.
 * "School pickup every weekday at 3:15"
 * "Trash day every Thursday"
 */
export const romyRoutinesTable = pgTable("romy_routines", {
  id: serial("id").primaryKey(),
  routineName: text("routine_name").notNull(),
  participants: text("participants"),       // comma-separated: "tim", "mikenzie", "bear"
  recurrence: varchar("recurrence", { length: 100 }), // "weekly:thu", "daily", "monthly:1"
  expectedTime: varchar("expected_time", { length: 10 }), // "HH:MM"
  location: varchar("location", { length: 200 }),
  active: varchar("active", { length: 10 }).notNull().default("true"),
  exceptions: text("exceptions"),          // free text for known exceptions
  confidence: real("confidence").notNull().default(0.8),
  source: varchar("source", { length: 50 }),
  // "confirmed" = explicitly told, "inferred" = Romy detected from pattern
  confirmationStatus: varchar("confirmation_status", { length: 20 }).notNull().default("inferred"),
  visibility: varchar("visibility", { length: 30 }).notNull().default("shared"),
  lastObservedAt: timestamp("last_observed_at", { withTimezone: true }),
  lastConfirmedAt: timestamp("last_confirmed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type RomyRoutine = typeof romyRoutinesTable.$inferSelect;
export type InsertRomyRoutine = typeof romyRoutinesTable.$inferInsert;
