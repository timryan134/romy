-- Additive migration: Household CRM tables
-- Assumes all pre-existing tables are already present (created via drizzle-kit push).
-- Drops the old Romy memory tables that were removed from the schema,
-- then creates the four new CRM tables with explicit FK constraints and cascade deletes.

-- NOTE: The old Romy memory tables (romy_memories, romy_people, romy_commitments,
-- romy_routines, romy_memory_audit) are no longer used but are intentionally left
-- in place by this migration to avoid irreversible data loss. They may be dropped
-- manually after confirming with the product owner that the data is no longer needed:
--   DROP TABLE IF EXISTS romy_memory_audit, romy_memories, romy_commitments,
--                         romy_routines, romy_people;

-- ── Household Contacts ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "household_contacts" (
  "id" serial PRIMARY KEY NOT NULL,
  "name" varchar(100) NOT NULL,
  "phone" varchar(30),
  "email" varchar(200),
  "address" text,
  "birthday" varchar(20),
  "relationship" varchar(100),
  "notes" text,
  "avatar_color" varchar(20) NOT NULL DEFAULT '#7c3aed',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

-- ── Contact Todos ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "contact_todos" (
  "id" serial PRIMARY KEY NOT NULL,
  "contact_id" integer NOT NULL REFERENCES "household_contacts"("id") ON DELETE CASCADE,
  "title" text NOT NULL,
  "done" boolean NOT NULL DEFAULT false,
  "priority" varchar(10) NOT NULL DEFAULT 'normal',
  "due_date" varchar(20),
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

-- ── Contact Projects ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "contact_projects" (
  "id" serial PRIMARY KEY NOT NULL,
  "contact_id" integer NOT NULL REFERENCES "household_contacts"("id") ON DELETE CASCADE,
  "name" varchar(200) NOT NULL,
  "description" text,
  "status" varchar(20) NOT NULL DEFAULT 'todo',
  "due_date" varchar(20),
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

-- ── Contact Goals ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "contact_goals" (
  "id" serial PRIMARY KEY NOT NULL,
  "contact_id" integer NOT NULL REFERENCES "household_contacts"("id") ON DELETE CASCADE,
  "title" varchar(200) NOT NULL,
  "description" text,
  "target_date" varchar(20),
  "status" varchar(20) NOT NULL DEFAULT 'active',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

-- ── Contact Schedule Items ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "contact_schedule_items" (
  "id" serial PRIMARY KEY NOT NULL,
  "contact_id" integer NOT NULL REFERENCES "household_contacts"("id") ON DELETE CASCADE,
  "title" varchar(200) NOT NULL,
  "day_of_week" integer NOT NULL,
  "start_time" varchar(10),
  "end_time" varchar(10),
  "color" varchar(20) NOT NULL DEFAULT '#7c3aed',
  "recurring" boolean NOT NULL DEFAULT true,
  "week_of" varchar(20),
  "notes" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
