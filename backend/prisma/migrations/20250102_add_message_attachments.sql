-- ==================== PHASE 4: MESSAGE ATTACHMENTS ====================
-- Migration: Add message_attachments table for file uploads
-- Created: 2026-01-02

-- Create message_attachments table
CREATE TABLE IF NOT EXISTS message_attachments (
  id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL,
  storage_key VARCHAR(500) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_size INTEGER NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  kind VARCHAR(20) NOT NULL CHECK (kind IN ('image', 'video', 'audio', 'document')),
  width INTEGER,
  height INTEGER,
  duration INTEGER,
  thumbnail_key VARCHAR(500),
  uploaded_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  
  CONSTRAINT fk_message_attachments_message
    FOREIGN KEY (message_id) 
    REFERENCES messages(id) 
    ON UPDATE CASCADE
    ON DELETE CASCADE
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_message_attachments_message_id 
  ON message_attachments(message_id);

CREATE INDEX IF NOT EXISTS idx_message_attachments_kind 
  ON message_attachments(kind);

CREATE INDEX IF NOT EXISTS idx_message_attachments_uploaded_at 
  ON message_attachments(uploaded_at DESC);

-- Add comment for documentation
COMMENT ON TABLE message_attachments IS 'Phase 4: Stores metadata for file attachments in messages (images, videos, audio, documents). Actual files stored via AttachmentStorageService.';
COMMENT ON COLUMN message_attachments.storage_key IS 'Internal storage identifier - never exposed to clients directly';
COMMENT ON COLUMN message_attachments.file_name IS 'Sanitized original filename for display';
COMMENT ON COLUMN message_attachments.kind IS 'Attachment type: image, video, audio, or document';
COMMENT ON COLUMN message_attachments.width IS 'Width in pixels for images/videos';
COMMENT ON COLUMN message_attachments.height IS 'Height in pixels for images/videos';
COMMENT ON COLUMN message_attachments.duration IS 'Duration in seconds for video/audio files';
COMMENT ON COLUMN message_attachments.thumbnail_key IS 'Optional thumbnail storage key for video files';
