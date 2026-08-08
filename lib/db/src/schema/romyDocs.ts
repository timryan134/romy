import { pgTable, serial, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const romyDocsTable = pgTable("romy_docs", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 50 }).notNull().unique(), // e.g. "tim", "mikenzie", "household"
  title: varchar("title", { length: 100 }).notNull(),
  content: text("content").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertRomyDocSchema = createInsertSchema(romyDocsTable).omit({
  id: true,
  updatedAt: true,
});

export type RomyDoc = typeof romyDocsTable.$inferSelect;
export type InsertRomyDoc = z.infer<typeof insertRomyDocSchema>;
