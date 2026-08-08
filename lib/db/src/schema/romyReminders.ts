import { boolean, integer, pgTable, serial, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const romyRemindersTable = pgTable("romy_reminders", {
  id: serial("id").primaryKey(),
  owner: varchar("owner", { length: 20 }).notNull(), // "tim" | "mikenzie"
  description: text("description").notNull(),
  frequency: varchar("frequency", { length: 20 }).notNull(), // "daily" | "weekly" | "monthly"
  // 0=Sunday, 1=Monday, … 6=Saturday  (null for daily)
  dayOfWeek: integer("day_of_week"),
  // 0=1st of month etc. (only for monthly)
  dayOfMonth: integer("day_of_month"),
  // How many days before the event to send the reminder (default 1 = night before)
  daysBefore: integer("days_before").notNull().default(1),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertRomyReminderSchema = createInsertSchema(romyRemindersTable).omit({
  id: true,
  createdAt: true,
});

export type RomyReminder = typeof romyRemindersTable.$inferSelect;
export type InsertRomyReminder = z.infer<typeof insertRomyReminderSchema>;
