import { pgTable, serial, text, varchar, boolean, integer, timestamp } from "drizzle-orm/pg-core";

// ── Contact Tasks ──────────────────────────────────────────────────────────────
// One-off to-dos (have a dueDate) or chores (repeat weekly on a dayOfWeek).
export const contactTasksTable = pgTable("contact_tasks", {
  id: serial("id").primaryKey(),
  contactId: integer("contact_id").notNull(),
  title: varchar("title", { length: 300 }).notNull(),
  location: text("location"),
  completed: boolean("completed").notNull().default(false),
  isChore: boolean("is_chore").notNull().default(false),
  dayOfWeek: integer("day_of_week"), // 1=Mon…7=Sun — used when isChore=true
  dueDate: varchar("due_date", { length: 20 }), // YYYY-MM-DD — used when isChore=false
  priority: varchar("priority", { length: 10 }), // 'low' | 'medium' | 'high'
  notes: text("notes"),
  // comma-separated report tag slugs
  tags: varchar("tags", { length: 500 }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type ContactTask = typeof contactTasksTable.$inferSelect;
export type InsertContactTask = typeof contactTasksTable.$inferInsert;

// ── Contact Events ─────────────────────────────────────────────────────────────
// Things you need to attend. One-off (eventDate) or repeating (dayOfWeek).
export const contactEventsTable = pgTable("contact_events", {
  id: serial("id").primaryKey(),
  contactId: integer("contact_id").notNull(),
  title: varchar("title", { length: 300 }).notNull(),
  location: text("location"),
  startTime: varchar("start_time", { length: 10 }), // HH:MM 24h
  endTime: varchar("end_time", { length: 10 }),
  isRepeating: boolean("is_repeating").notNull().default(false),
  dayOfWeek: integer("day_of_week"), // 1=Mon…7=Sun — used when isRepeating=true
  eventDate: varchar("event_date", { length: 20 }), // YYYY-MM-DD — used when isRepeating=false
  notes: text("notes"),
  // comma-separated report tag slugs
  tags: varchar("tags", { length: 500 }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type ContactEvent = typeof contactEventsTable.$inferSelect;
export type InsertContactEvent = typeof contactEventsTable.$inferInsert;
