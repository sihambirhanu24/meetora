-- Add AccountStatus enum (safely migrating legacy TEXT values without data loss)
-- and create refresh_tokens + login_attempts tables. Idempotent and schema-safe.

-- CreateEnum: AccountStatus
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE n.nspname = current_schema()
          AND t.typname = 'AccountStatus'
    ) THEN
        CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'UNVERIFIED', 'DISABLED', 'SUSPENDED');
    END IF;
END $$;

-- AlterColumn: users.accountStatus (TEXT -> AccountStatus enum, preserving all existing rows)
DO $$
DECLARE
    col_data_type text;
    col_udt_name text;
BEGIN
    SELECT data_type, udt_name
      INTO col_data_type, col_udt_name
      FROM information_schema.columns
     WHERE table_schema = current_schema()
       AND table_name = 'users'
       AND column_name = 'accountStatus';

    IF col_udt_name IS DISTINCT FROM 'AccountStatus' THEN
        -- Normalize known legacy string values before casting
        UPDATE "users"
           SET "accountStatus" = CASE lower(trim("accountStatus"))
               WHEN 'active' THEN 'ACTIVE'
               WHEN 'unverified' THEN 'UNVERIFIED'
               WHEN 'disabled' THEN 'DISABLED'
               WHEN 'deleted' THEN 'DISABLED'
               WHEN 'suspended' THEN 'SUSPENDED'
               ELSE "accountStatus"
           END;

        ALTER TABLE "users" ALTER COLUMN "accountStatus" DROP DEFAULT;
        ALTER TABLE "users"
            ALTER COLUMN "accountStatus" TYPE "AccountStatus"
            USING "accountStatus"::text::"AccountStatus";
        ALTER TABLE "users"
            ALTER COLUMN "accountStatus" SET DEFAULT 'ACTIVE'::"AccountStatus";
    END IF;
END $$;

-- CreateTable: refresh_tokens
CREATE TABLE IF NOT EXISTS "refresh_tokens" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "family" TEXT NOT NULL,
    "deviceInfo" TEXT,
    "ipAddress" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "isRevoked" BOOLEAN NOT NULL DEFAULT false,
    "revokedAt" TIMESTAMP(3),
    "revokedBy" TEXT,
    "revokeReason" TEXT,
    "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable: login_attempts
CREATE TABLE IF NOT EXISTS "login_attempts" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "email" TEXT NOT NULL,
    "ipAddress" TEXT NOT NULL,
    "userAgent" TEXT,
    "success" BOOLEAN NOT NULL DEFAULT false,
    "failureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "refresh_tokens_tokenHash_key" ON "refresh_tokens"("tokenHash");
CREATE INDEX IF NOT EXISTS "refresh_tokens_userId_idx" ON "refresh_tokens"("userId");
CREATE INDEX IF NOT EXISTS "refresh_tokens_family_idx" ON "refresh_tokens"("family");
CREATE INDEX IF NOT EXISTS "refresh_tokens_expiresAt_idx" ON "refresh_tokens"("expiresAt");
CREATE INDEX IF NOT EXISTS "refresh_tokens_isRevoked_idx" ON "refresh_tokens"("isRevoked");

CREATE INDEX IF NOT EXISTS "login_attempts_userId_idx" ON "login_attempts"("userId");
CREATE INDEX IF NOT EXISTS "login_attempts_email_idx" ON "login_attempts"("email");
CREATE INDEX IF NOT EXISTS "login_attempts_ipAddress_idx" ON "login_attempts"("ipAddress");
CREATE INDEX IF NOT EXISTS "login_attempts_createdAt_idx" ON "login_attempts"("createdAt");
CREATE INDEX IF NOT EXISTS "login_attempts_success_idx" ON "login_attempts"("success");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace WHERE n.nspname = current_schema() AND c.conname = 'refresh_tokens_userId_fkey') THEN
        ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace WHERE n.nspname = current_schema() AND c.conname = 'login_attempts_userId_fkey') THEN
        ALTER TABLE "login_attempts" ADD CONSTRAINT "login_attempts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
