-- Additive LiveKit Egress, S3-compatible object storage, and retention fields for recordings
ALTER TABLE "recordings" ADD COLUMN IF NOT EXISTS "egressId" TEXT;
ALTER TABLE "recordings" ADD COLUMN IF NOT EXISTS "storageBucket" TEXT;
ALTER TABLE "recordings" ADD COLUMN IF NOT EXISTS "storageKey" TEXT;
ALTER TABLE "recordings" ADD COLUMN IF NOT EXISTS "errorMessage" TEXT;
ALTER TABLE "recordings" ADD COLUMN IF NOT EXISTS "startedAt" TIMESTAMP(3);
ALTER TABLE "recordings" ADD COLUMN IF NOT EXISTS "endedAt" TIMESTAMP(3);
ALTER TABLE "recordings" ADD COLUMN IF NOT EXISTS "expiresAt" TIMESTAMP(3);
ALTER TABLE "recordings" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "recordings_egressId_key" ON "recordings"("egressId");
CREATE INDEX IF NOT EXISTS "recordings_expiresAt_idx" ON "recordings"("expiresAt");
