import { integer, pgTable, serial, text, timestamp, unique, varchar } from "drizzle-orm/pg-core";

export const romySettingsTable = pgTable("romy_settings", {
  id: serial("id").primaryKey(),
  householdId: integer("household_id").notNull(),
  key: varchar("key", { length: 100 }).notNull(),
  value: text("value").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique("romy_settings_household_key_unique").on(t.householdId, t.key),
]);

export type RomySetting = typeof romySettingsTable.$inferSelect;
