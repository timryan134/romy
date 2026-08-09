import { boolean, integer, pgTable, serial, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const romyRemindersTable = pgTable("romy_reminders", {
  id: serial("id").primaryKey(),
  householdId: integer("household_id").notNull(),
  owner: varchar("owner", { length: 200 }).notNull(),
  description: text("description").notNull(),
  frequency: varchar("frequency", { length: 20 }), // "daily" | "weekly" | "monthly" | null (one-time)
  // 0=Sunday, 1=Monday, … 6=Saturday  (null for non-weekly)
  dayOfWeek: integer("day_of_week"),
  // 0=1st of month etc. (only for monthly)
  dayOfMonth: integer("day_of_month"),
  // How many days before the event to send the reminder (0 = same day, 1 = night before)
  daysBefore: integer("days_before").notNull().default(0),
  // Time of day to send in HH:MM 24h format (e.g. "07:00", "21:00") — null = use scheduler default
  reminderTime: varchar("reminder_time", { length: 10 }),
  // Interval-based: fire every N minutes (e.g. 30 = every 30 min)
  intervalMinutes: integer("interval_minutes"),
  // One-time reminder: fires once at dueAt, then deactivates
  isOneTime: boolean("is_one_time").notNull().default(false),
  dueAt: timestamp("due_at", { withTimezone: true }),
  active: boolean("active").notNull().default(true),
  // "text" | "email" | "both"
  deliveryChannel: varchar("delivery_channel", { length: 10 }).notNull().default("text"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertRomyReminderSchema = createInsertSchema(romyRemindersTable).omit({
  id: true,
  createdAt: true,
});

export type RomyReminder = typeof romyRemindersTable.$inferSelect;
export type InsertRomyReminder = z.infer<typeof insertRomyReminderSchema>;
