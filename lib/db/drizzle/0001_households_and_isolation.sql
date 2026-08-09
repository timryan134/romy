-- Households, per-household data isolation across all Romy resources.
-- All statements are idempotent (IF NOT EXISTS / ON CONFLICT DO NOTHING / DO $$).

-- ── Households ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "households" (
  "id" serial PRIMARY KEY NOT NULL,
  "owner_email" varchar(200) NOT NULL,
  "name" varchar(200) NOT NULL DEFAULT 'My Household',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "households_owner_email_unique" UNIQUE("owner_email")
);

INSERT INTO households (owner_email, name)
VALUES
  ('tim.ryan134@gmail.com', 'The Ryan Household'),
  ('kenzilorraine@gmail.com', 'My Household')
ON CONFLICT (owner_email) DO NOTHING;

-- ── household_contacts: first_name / last_name (with name preservation) ───────
ALTER TABLE household_contacts ADD COLUMN IF NOT EXISTS first_name varchar(100);
ALTER TABLE household_contacts ADD COLUMN IF NOT EXISTS last_name varchar(100);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'household_contacts' AND column_name = 'name'
  ) THEN
    UPDATE household_contacts
      SET first_name = COALESCE(NULLIF(first_name, ''), SPLIT_PART(name, ' ', 1)),
          last_name  = COALESCE(last_name,
            NULLIF(TRIM(SUBSTRING(name FROM POSITION(' ' IN name) + 1)), ''))
      WHERE first_name IS NULL OR first_name = '';
    ALTER TABLE household_contacts DROP COLUMN IF EXISTS name;
  END IF;
END;
$$;

UPDATE household_contacts SET first_name = '' WHERE first_name IS NULL;
ALTER TABLE household_contacts ALTER COLUMN first_name SET NOT NULL;

-- ── household_contacts: household_id ─────────────────────────────────────────
ALTER TABLE household_contacts ADD COLUMN IF NOT EXISTS household_id integer;
UPDATE household_contacts
  SET household_id = (SELECT id FROM households WHERE owner_email = 'tim.ryan134@gmail.com')
  WHERE household_id IS NULL;
ALTER TABLE household_contacts ALTER COLUMN household_id SET NOT NULL;

-- ── entries: household_id (nullable — legacy rows have null) ──────────────────
ALTER TABLE entries ADD COLUMN IF NOT EXISTS household_id integer;
UPDATE entries
  SET household_id = (SELECT id FROM households WHERE owner_email = 'tim.ryan134@gmail.com')
  WHERE household_id IS NULL;

-- ── romy_texts: household_id ──────────────────────────────────────────────────
ALTER TABLE romy_texts ADD COLUMN IF NOT EXISTS household_id integer;
UPDATE romy_texts
  SET household_id = (SELECT id FROM households WHERE owner_email = 'tim.ryan134@gmail.com')
  WHERE household_id IS NULL;
ALTER TABLE romy_texts ALTER COLUMN household_id SET NOT NULL;

-- Widen recipient column idempotently (only runs if current max length < 200)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'romy_texts' AND column_name = 'recipient'
      AND character_maximum_length < 200
  ) THEN
    ALTER TABLE romy_texts ALTER COLUMN recipient TYPE varchar(200);
  END IF;
END;
$$;

-- ── romy_reminders: household_id ──────────────────────────────────────────────
ALTER TABLE romy_reminders ADD COLUMN IF NOT EXISTS household_id integer;
UPDATE romy_reminders
  SET household_id = (SELECT id FROM households WHERE owner_email = 'tim.ryan134@gmail.com')
  WHERE household_id IS NULL;
ALTER TABLE romy_reminders ALTER COLUMN household_id SET NOT NULL;

-- Widen owner column idempotently
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'romy_reminders' AND column_name = 'owner'
      AND character_maximum_length < 200
  ) THEN
    ALTER TABLE romy_reminders ALTER COLUMN owner TYPE varchar(200);
  END IF;
END;
$$;

-- ── romy_docs: household_id, composite unique (household_id, slug) ────────────
ALTER TABLE romy_docs ADD COLUMN IF NOT EXISTS household_id integer;
UPDATE romy_docs
  SET household_id = (SELECT id FROM households WHERE owner_email = 'tim.ryan134@gmail.com')
  WHERE household_id IS NULL;
ALTER TABLE romy_docs ALTER COLUMN household_id SET NOT NULL;

ALTER TABLE romy_docs DROP CONSTRAINT IF EXISTS romy_docs_slug_unique;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'romy_docs_household_slug_unique'
  ) THEN
    ALTER TABLE romy_docs ADD CONSTRAINT romy_docs_household_slug_unique UNIQUE (household_id, slug);
  END IF;
END;
$$;

-- ── romy_settings: household_id, composite unique (household_id, key) ─────────
ALTER TABLE romy_settings ADD COLUMN IF NOT EXISTS household_id integer;
UPDATE romy_settings
  SET household_id = (SELECT id FROM households WHERE owner_email = 'tim.ryan134@gmail.com')
  WHERE household_id IS NULL;
ALTER TABLE romy_settings ALTER COLUMN household_id SET NOT NULL;

ALTER TABLE romy_settings DROP CONSTRAINT IF EXISTS romy_settings_key_unique;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'romy_settings_household_key_unique'
  ) THEN
    ALTER TABLE romy_settings ADD CONSTRAINT romy_settings_household_key_unique UNIQUE (household_id, key);
  END IF;
END;
$$;
