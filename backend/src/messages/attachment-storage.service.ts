import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as fs from "fs";
import * as path from "path";
import * as crypto from "crypto";

export interface StoredAttachmentMeta {
  storageKey: string;
  sizeBytes: number;
}

export interface StorageCapabilities {
  attachmentsEnabled: boolean;
  driver: "local" | "disabled";
  maxFileSizeBytes: number;
  maxAttachmentsPerMessage: number;
  reason?: string;
}

export const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_ATTACHMENTS_PER_MESSAGE = 5;

/**
 * Isolated storage-provider abstraction for message attachments.
 * - Uses a private local filesystem directory (outside any public static path) in dev/test.
 * - Refuses to rely silently on ephemeral production filesystems (e.g. Render):
 *   disabled in NODE_ENV=production unless MESSAGES_STORAGE_PERSISTENT=true is explicitly set.
 * - Zero paid storage subscriptions required.
 */
@Injectable()
export class AttachmentStorageService {
  private readonly logger = new Logger(AttachmentStorageService.name);
  private readonly rootDir: string;
  private readonly enabled: boolean;
  private readonly disabledReason?: string;

  constructor(private readonly configService: ConfigService) {
    const nodeEnv = String(
      this.configService.get("NODE_ENV", "development"),
    ).toLowerCase();
    const isProduction = nodeEnv === "production";
    const explicitPersistent =
      String(
        this.configService.get("MESSAGES_STORAGE_PERSISTENT", "false"),
      ).toLowerCase() === "true";

    const configuredDir = String(
      this.configService.get(
        "MESSAGES_LOCAL_STORAGE_DIR",
        path.join(process.cwd(), "storage", "message-attachments"),
      ),
    ).trim();

    this.rootDir = path.resolve(configuredDir);

    if (isProduction && !explicitPersistent) {
      this.enabled = false;
      this.disabledReason =
        "File attachments are disabled in production until persistent storage is configured (set MESSAGES_STORAGE_PERSISTENT=true on a persistent volume).";
    } else {
      this.enabled = true;
      try {
        fs.mkdirSync(this.rootDir, { recursive: true, mode: 0o700 });
      } catch (err) {
        this.enabled = false;
        this.disabledReason = "Local attachment storage directory is not writable.";
        this.logger.warn(`Failed to initialize attachment dir: ${(err as Error).message}`);
      }
    }
  }

  getCapabilities(): StorageCapabilities {
    return {
      attachmentsEnabled: this.enabled,
      driver: this.enabled ? "local" : "disabled",
      maxFileSizeBytes: MAX_ATTACHMENT_BYTES,
      maxAttachmentsPerMessage: MAX_ATTACHMENTS_PER_MESSAGE,
      ...(this.disabledReason ? { reason: this.disabledReason } : {}),
    };
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  assertEnabled(): void {
    if (!this.enabled) {
      throw new ServiceUnavailableException(
        this.disabledReason || "Attachment storage is currently unavailable",
      );
    }
  }

  /**
   * Resolves a storageKey strictly inside rootDir (prevents path traversal).
   */
  private resolveSafePath(storageKey: string): string {
    const safeKey = storageKey.replace(/[^a-zA-Z0-9._/-]/g, "");
    const resolved = path.resolve(this.rootDir, safeKey);
    const relative = path.relative(this.rootDir, resolved);
    if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
      throw new Error("Invalid attachment storage key");
    }
    return resolved;
  }

  async saveBuffer(
    conversationId: string,
    ext: string,
    buffer: Buffer,
  ): Promise<StoredAttachmentMeta> {
    this.assertEnabled();
    const safeConv = conversationId.replace(/[^a-zA-Z0-9_-]/g, "");
    const safeExt = ext.replace(/[^a-z0-9]/gi, "").toLowerCase() || "bin";
    const fileName = `${crypto.randomUUID()}.${safeExt}`;
    const storageKey = `${safeConv}/${fileName}`;
    const targetPath = this.resolveSafePath(storageKey);

    await fs.promises.mkdir(path.dirname(targetPath), {
      recursive: true,
      mode: 0o700,
    });
    await fs.promises.writeFile(targetPath, buffer, { mode: 0o600 });

    return {
      storageKey,
      sizeBytes: buffer.length,
    };
  }

  async exists(storageKey: string): Promise<boolean> {
    if (!this.enabled || !storageKey) return false;
    try {
      const targetPath = this.resolveSafePath(storageKey);
      const stat = await fs.promises.stat(targetPath);
      return stat.isFile();
    } catch {
      return false;
    }
  }

  openReadStream(storageKey: string): fs.ReadStream {
    this.assertEnabled();
    const targetPath = this.resolveSafePath(storageKey);
    return fs.createReadStream(targetPath);
  }

  async delete(storageKey: string): Promise<void> {
    if (!this.enabled || !storageKey) return;
    try {
      const targetPath = this.resolveSafePath(storageKey);
      await fs.promises.unlink(targetPath);
    } catch {
      // Ignore ENOENT on already-removed files
    }
  }
}
