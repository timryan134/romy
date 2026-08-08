import { pgTable, serial, varchar, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Open loops / commitments.
 * "I'll pick Bear up Thursday."
 * "We need to book the hotel."
 */
export const romyCommitmentsTable = pgTable("romy_commitments", {
  id: serial("id").primaryKey(),
  description: text("description").notNull(),
  owner: varchar("owner", { length: 50 }),         // who committed ("tim", "mikenzie", "both")
  requestedBy: varchar("requested_by", { length: 50 }),
  relatedPeople: text("related_people"),            // comma-separated names or JSON
  dueDate: varchar("due_date", { length: 30 }),     // ISO date string "2026-08-10"
  dueTime: varchar("due_time", { length: 10 }),     // "HH:MM"
  location: varchar("location", { length: 200 }),
  status: varchar("status", { length: 20 }).notNull().default("open"),
  // "open" | "completed" | "cancelled" | "missed" | "waiting" | "delegated"
  reminderStrategy: text("reminder_strategy"),      // free-text or JSON
  visibility: varchar("visibility", { length: 30 }).notNull().default("shared"),
  source: varchar("source", { length: 50 }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

export type RomyCommitment = typeof romyCommitmentsTable.$inferSelect;
export type InsertRomyCommitment = typeof romyCommitmentsTable.$inferInsert;
