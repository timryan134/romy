import { integer, pgTable, serial, text, timestamp, unique, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const romyDocsTable = pgTable("romy_docs", {
  id: serial("id").primaryKey(),
  householdId: integer("household_id").notNull(),
  slug: varchar("slug", { length: 50 }).notNull(), // e.g. "tim", "mikenzie", "household"
  title: varchar("title", { length: 100 }).notNull(),
  content: text("content").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique("romy_docs_household_slug_unique").on(t.householdId, t.slug),
]);

export const insertRomyDocSchema = createInsertSchema(romyDocsTable).omit({
  id: true,
  updatedAt: true,
});

export type RomyDoc = typeof romyDocsTable.$inferSelect;
export type InsertRomyDoc = z.infer<typeof insertRomyDocSchema>;
