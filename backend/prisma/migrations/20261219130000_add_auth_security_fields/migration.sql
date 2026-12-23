-- Additive, non-destructive auth security fields (Decisions D5 & D8).
-- Existing users keep their existing passwordHash and ACTIVE accountStatus untouched.

-- Make passwordHash nullable for new Google-only registrations (D8)
ALTER TABLE "users" ALTER COLUMN "passwordHash" DROP NOT NULL;

-- Add explicit Google linking, password change tracking, and non-blocking lockout fields
ALTER TABLE "users"
    ADD COLUMN IF NOT EXISTS "googleId" TEXT,
    ADD COLUMN IF NOT EXISTS "googleEmail" TEXT,
    ADD COLUMN IF NOT EXISTS "googleLinkedAt" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "passwordChangedAt" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "lockedUntil" TIMESTAMP(3);

-- Enforce unique Google provider identifier (D8)
CREATE UNIQUE INDEX IF NOT EXISTS "users_googleId_key" ON "users"("googleId");

-- Default new registrations to UNVERIFIED (soft email verification gating, D5)
-- Does NOT modify existing user rows.
ALTER TABLE "users" ALTER COLUMN "accountStatus" SET DEFAULT 'UNVERIFIED'::"AccountStatus";
