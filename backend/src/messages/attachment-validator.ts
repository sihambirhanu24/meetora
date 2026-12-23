import * as path from "path";

export type AttachmentKind = "image" | "video" | "audio" | "document";

export interface ValidatedAttachmentInfo {
  ext: string;
  mimeType: string;
  kind: AttachmentKind;
  safeOriginalName: string;
}

const ALLOWED_EXTENSIONS: Record<string, { mime: string; kind: AttachmentKind }> = {
  // Images (SVG intentionally excluded to prevent stored XSS)
  jpg: { mime: "image/jpeg", kind: "image" },
  jpeg: { mime: "image/jpeg", kind: "image" },
  png: { mime: "image/png", kind: "image" },
  webp: { mime: "image/webp", kind: "image" },
  gif: { mime: "image/gif", kind: "image" },
  // Videos
  mp4: { mime: "video/mp4", kind: "video" },
  webm: { mime: "video/webm", kind: "video" },
  mov: { mime: "video/quicktime", kind: "video" },
  // Audio / Voice recordings
  mp3: { mime: "audio/mpeg", kind: "audio" },
  wav: { mime: "audio/wav", kind: "audio" },
  ogg: { mime: "audio/ogg", kind: "audio" },
  m4a: { mime: "audio/mp4", kind: "audio" },
  // Documents
  pdf: { mime: "application/pdf", kind: "document" },
  doc: { mime: "application/msword", kind: "document" },
  docx: {
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    kind: "document",
  },
  xls: { mime: "application/vnd.ms-excel", kind: "document" },
  xlsx: {
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    kind: "document",
  },
  ppt: { mime: "application/vnd.ms-powerpoint", kind: "document" },
  pptx: {
    mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    kind: "document",
  },
  txt: { mime: "text/plain; charset=utf-8", kind: "document" },
  csv: { mime: "text/csv; charset=utf-8", kind: "document" },
};

const BLOCKED_EXTENSIONS = new Set([
  "svg",
  "html",
  "htm",
  "xhtml",
  "js",
  "mjs",
  "cjs",
  "ts",
  "exe",
  "dll",
  "bat",
  "cmd",
  "sh",
  "ps1",
  "php",
  "py",
]);

function startsWith(buf: Buffer, bytes: number[], offset = 0): boolean {
  if (buf.length < offset + bytes.length) return false;
  for (let i = 0; i < bytes.length; i++) {
    if (buf[offset + i] !== bytes[i]) return false;
  }
  return true;
}

function hasTextControlChars(buf: Buffer): boolean {
  const sample = buf.subarray(0, Math.min(buf.length, 4096));
  for (let i = 0; i < sample.length; i++) {
    const b = sample[i];
    // Reject null bytes / suspicious binary executables masquerading as txt/csv
    if (b === 0x00) return true;
  }
  return false;
}

function verifyMagicBytes(ext: string, buf: Buffer, declaredMime?: string): boolean {
  if (buf.length === 0) return false;

  switch (ext) {
    case "jpg":
    case "jpeg":
      return startsWith(buf, [0xff, 0xd8, 0xff]);
    case "png":
      return startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "gif":
      return (
        buf.subarray(0, 6).toString("ascii") === "GIF87a" ||
        buf.subarray(0, 6).toString("ascii") === "GIF89a"
      );
    case "webp":
      return (
        buf.subarray(0, 4).toString("ascii") === "RIFF" &&
        buf.subarray(8, 12).toString("ascii") === "WEBP"
      );
    case "pdf":
      return buf.subarray(0, 5).toString("ascii") === "%PDF-";
    case "mp4":
    case "mov":
    case "m4a":
      return buf.length >= 12 && buf.subarray(4, 8).toString("ascii") === "ftyp";
    case "webm":
      return startsWith(buf, [0x1a, 0x45, 0xdf, 0xa3]);
    case "wav":
      return (
        buf.subarray(0, 4).toString("ascii") === "RIFF" &&
        buf.subarray(8, 12).toString("ascii") === "WAVE"
      );
    case "ogg":
      return buf.subarray(0, 4).toString("ascii") === "OggS";
    case "mp3":
      return (
        buf.subarray(0, 3).toString("ascii") === "ID3" ||
        (buf.length >= 2 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)
      );
    case "docx":
    case "xlsx":
    case "pptx":
      return startsWith(buf, [0x50, 0x4b, 0x03, 0x04]); // ZIP container
    case "doc":
    case "xls":
    case "ppt":
      return startsWith(buf, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]); // OLE2
    case "txt":
    case "csv":
      if (declaredMime && /html|svg|javascript/i.test(declaredMime)) return false;
      return !hasTextControlChars(buf);
    default:
      return false;
  }
}

export function sanitizeFilename(rawName: string): string {
  const base = path.basename(rawName || "attachment");
  const cleaned = base
    .replace(/[\r\n\t/\\:*?"<>|]+/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);
  return cleaned || "attachment";
}

/**
 * Validates extension, magic bytes, and content safety strictly server-side.
 * Never trusts client-provided MIME type alone.
 */
export function validateAttachmentUpload(
  rawFilename: string,
  buffer: Buffer,
  declaredMime?: string,
): { ok: true; info: ValidatedAttachmentInfo } | { ok: false; error: string } {
  const safeOriginalName = sanitizeFilename(rawFilename);
  const rawExt = path.extname(safeOriginalName).replace(/^\./, "").toLowerCase();

  if (!rawExt || BLOCKED_EXTENSIONS.has(rawExt)) {
    return {
      ok: false,
      error: `File type ".${rawExt || "unknown"}" is not permitted for security reasons.`,
    };
  }

  const rule = ALLOWED_EXTENSIONS[rawExt];
  if (!rule) {
    return {
      ok: false,
      error: `Unsupported file extension ".${rawExt}".`,
    };
  }

  if (!verifyMagicBytes(rawExt, buffer, declaredMime)) {
    return {
      ok: false,
      error: `File content does not match the declared ".${rawExt}" format.`,
    };
  }

  // Override kind to audio when a browser sends recorded audio/webm voice messages
  const kind: AttachmentKind =
    rawExt === "webm" && declaredMime?.toLowerCase().startsWith("audio/")
      ? "audio"
      : rule.kind;
  const mimeType =
    rawExt === "webm" && kind === "audio" ? "audio/webm" : rule.mime;

  return {
    ok: true,
    info: {
      ext: rawExt,
      mimeType,
      kind,
      safeOriginalName,
    },
  };
}
