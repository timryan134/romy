-- Add owner profile fields to the households table.
-- All statements are idempotent (ADD COLUMN IF NOT EXISTS).

ALTER TABLE households ADD COLUMN IF NOT EXISTS owner_first_name  varchar(100);
ALTER TABLE households ADD COLUMN IF NOT EXISTS owner_last_name   varchar(100);
ALTER TABLE households ADD COLUMN IF NOT EXISTS owner_phone       varchar(30);
ALTER TABLE households ADD COLUMN IF NOT EXISTS owner_phone_verified boolean NOT NULL DEFAULT false;
ALTER TABLE households ADD COLUMN IF NOT EXISTS owner_address     text;
ALTER TABLE households ADD COLUMN IF NOT EXISTS owner_birthday    varchar(20);
ALTER TABLE households ADD COLUMN IF NOT EXISTS owner_sex         varchar(10);
ALTER TABLE households ADD COLUMN IF NOT EXISTS profile_complete  boolean NOT NULL DEFAULT false;
