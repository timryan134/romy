import { pgTable, serial, text, timestamp, varchar } from "drizzle-orm/pg-core";

export const romySettingsTable = pgTable("romy_settings", {
  id: serial("id").primaryKey(),
  key: varchar("key", { length: 100 }).notNull().unique(),
  value: text("value").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type RomySetting = typeof romySettingsTable.$inferSelect;
