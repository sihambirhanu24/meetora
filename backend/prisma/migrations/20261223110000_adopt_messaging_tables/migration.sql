-- Adopt messaging tables created by legacy standalone SQL scripts.
-- This migration is additive and idempotent: existing rows, tables, indexes,
-- and foreign keys are preserved; clean databases receive the Prisma schema.

CREATE TABLE IF NOT EXISTS "message_reactions" (
    "id" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "emoji" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "message_reactions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "pinned_messages" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "pinnedById" TEXT NOT NULL,
    "pinnedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "pinned_messages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "message_attachments" (
    "id" TEXT NOT NULL,
    "message_id" TEXT NOT NULL,
    "storage_key" VARCHAR(500) NOT NULL,
    "file_name" VARCHAR(255) NOT NULL,
    "file_size" INTEGER NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "kind" VARCHAR(20) NOT NULL CHECK ("kind" IN ('image', 'video', 'audio', 'document')),
    "width" INTEGER,
    "height" INTEGER,
    "duration" INTEGER,
    "thumbnail_key" VARCHAR(500),
    "uploaded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "message_attachments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "fk_message_attachments_message"
        FOREIGN KEY ("message_id") REFERENCES "messages"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "message_reactions_messageId_userId_emoji_key"
    ON "message_reactions"("messageId", "userId", "emoji");
CREATE INDEX IF NOT EXISTS "message_reactions_messageId_idx"
    ON "message_reactions"("messageId");
CREATE INDEX IF NOT EXISTS "message_reactions_userId_idx"
    ON "message_reactions"("userId");

CREATE UNIQUE INDEX IF NOT EXISTS "pinned_messages_conversationId_messageId_key"
    ON "pinned_messages"("conversationId", "messageId");
CREATE INDEX IF NOT EXISTS "pinned_messages_conversationId_idx"
    ON "pinned_messages"("conversationId");
CREATE INDEX IF NOT EXISTS "pinned_messages_messageId_idx"
    ON "pinned_messages"("messageId");

CREATE INDEX IF NOT EXISTS "idx_message_attachments_message_id"
    ON "message_attachments"("message_id");
CREATE INDEX IF NOT EXISTS "idx_message_attachments_kind"
    ON "message_attachments"("kind");
CREATE INDEX IF NOT EXISTS "idx_message_attachments_uploaded_at"
    ON "message_attachments"("uploaded_at" DESC);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = to_regclass(format('%I.%I', current_schema(), 'message_reactions'))
          AND conname = 'message_reactions_messageId_fkey'
    ) THEN
        ALTER TABLE "message_reactions"
            ADD CONSTRAINT "message_reactions_messageId_fkey"
            FOREIGN KEY ("messageId") REFERENCES "messages"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = to_regclass(format('%I.%I', current_schema(), 'message_reactions'))
          AND conname = 'message_reactions_userId_fkey'
    ) THEN
        ALTER TABLE "message_reactions"
            ADD CONSTRAINT "message_reactions_userId_fkey"
            FOREIGN KEY ("userId") REFERENCES "users"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = to_regclass(format('%I.%I', current_schema(), 'pinned_messages'))
          AND conname = 'pinned_messages_conversationId_fkey'
    ) THEN
        ALTER TABLE "pinned_messages"
            ADD CONSTRAINT "pinned_messages_conversationId_fkey"
            FOREIGN KEY ("conversationId") REFERENCES "conversations"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = to_regclass(format('%I.%I', current_schema(), 'pinned_messages'))
          AND conname = 'pinned_messages_messageId_fkey'
    ) THEN
        ALTER TABLE "pinned_messages"
            ADD CONSTRAINT "pinned_messages_messageId_fkey"
            FOREIGN KEY ("messageId") REFERENCES "messages"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = to_regclass(format('%I.%I', current_schema(), 'pinned_messages'))
          AND conname = 'pinned_messages_pinnedById_fkey'
    ) THEN
        ALTER TABLE "pinned_messages"
            ADD CONSTRAINT "pinned_messages_pinnedById_fkey"
            FOREIGN KEY ("pinnedById") REFERENCES "users"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = to_regclass(format('%I.%I', current_schema(), 'message_attachments'))
          AND conname = 'fk_message_attachments_message'
    ) THEN
        ALTER TABLE "message_attachments"
            ADD CONSTRAINT "fk_message_attachments_message"
            FOREIGN KEY ("message_id") REFERENCES "messages"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
