-- Enforce missing foreign key constraints on existing columns and drop redundant
-- non-unique indexes that duplicate existing UNIQUE indexes. No data is deleted.

-- Drop redundant non-unique indexes (UNIQUE *_key indexes remain in place)
DROP INDEX IF EXISTS "refresh_tokens_tokenHash_idx";
DROP INDEX IF EXISTS "workspaces_slug_idx";
DROP INDEX IF EXISTS "workspace_invitations_token_idx";

-- Add missing foreign key constraints
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace WHERE n.nspname = current_schema() AND c.conname = 'recordings_hostId_fkey') THEN
        ALTER TABLE "recordings" ADD CONSTRAINT "recordings_hostId_fkey"
            FOREIGN KEY ("hostId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace WHERE n.nspname = current_schema() AND c.conname = 'recordings_workspaceId_fkey') THEN
        ALTER TABLE "recordings" ADD CONSTRAINT "recordings_workspaceId_fkey"
            FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace WHERE n.nspname = current_schema() AND c.conname = 'conversations_workspaceId_fkey') THEN
        ALTER TABLE "conversations" ADD CONSTRAINT "conversations_workspaceId_fkey"
            FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
