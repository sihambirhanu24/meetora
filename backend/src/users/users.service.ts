import {
  Injectable,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
  ConflictException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as bcrypt from "bcrypt";
import { PrismaService } from "../prisma/prisma.service";
import { UpdateProfileDto } from "./dto/update-profile.dto";

const MAX_AVATAR_BYTES = 64 * 1024; // 64 KB decoded raster image (fits strictly inside 100KB JSON body cap)
const ALLOWED_AVATAR_MIMES = new Set(["image/png", "image/jpeg", "image/webp"]);

function hasValidImageMagicBytes(mime: string, buffer: Buffer): boolean {
  if (buffer.length < 12) return false;
  if (mime === "image/png") {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mime === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mime === "image/webp") {
    return (
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

@Injectable()
export class UsersService {
  constructor(
    private prisma: PrismaService,
    private configService: ConfigService,
  ) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException("User not found");
    }

    return this.sanitizeUser(user);
  }

  async updateProfile(userId: string, updateProfileDto: UpdateProfileDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException("User not found");
    }

    const allowedFields = {
      firstName: updateProfileDto.firstName?.trim(),
      lastName: updateProfileDto.lastName?.trim(),
      bio: updateProfileDto.bio?.trim(),
      jobTitle: updateProfileDto.jobTitle?.trim(),
    };

    const updateData = Object.fromEntries(
      Object.entries(allowedFields).filter(([_, value]) => value !== undefined),
    );

    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: updateData,
    });

    return this.sanitizeUser(updatedUser);
  }

  /**
   * Validates and saves a small raster avatar (PNG, JPEG, or WebP) by checking
   * data-URI MIME type, base64 integrity, decoded byte cap (64KB), and magic bytes.
   * Explicitly rejects SVG/HTML to eliminate stored XSS risks.
   */
  async updateAvatar(userId: string, dataUrl: string) {
    if (!dataUrl || typeof dataUrl !== "string") {
      throw new BadRequestException("Avatar image is required");
    }

    const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
      dataUrl.trim(),
    );
    if (!match) {
      throw new BadRequestException(
        "Only PNG, JPEG, or WebP images are allowed",
      );
    }

    const mime = match[1];
    if (!ALLOWED_AVATAR_MIMES.has(mime)) {
      throw new BadRequestException("Unsupported image format");
    }

    const buffer = Buffer.from(match[2], "base64");
    if (buffer.length === 0 || buffer.length > MAX_AVATAR_BYTES) {
      throw new BadRequestException(
        "Avatar image must be 64 KB or smaller after resizing",
      );
    }

    if (!hasValidImageMagicBytes(mime, buffer)) {
      throw new BadRequestException(
        "Image file content does not match its declared format",
      );
    }

    const canonicalDataUrl = `data:${mime};base64,${buffer.toString("base64")}`;

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { profileImage: canonicalDataUrl },
    });

    return this.sanitizeUser(updated);
  }

  async removeAvatar(userId: string) {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { profileImage: null },
    });
    return this.sanitizeUser(updated);
  }

  /**
   * Permanently deletes the caller's account after reauthentication.
   * Blocks deletion if the user owns any workspace with other members.
   */
  async deleteAccount(
    userId: string,
    payload: { currentPassword?: string; confirmation?: string },
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user) {
      throw new NotFoundException("User not found");
    }

    // Reauthentication requirement
    if (user.passwordHash) {
      if (!payload.currentPassword) {
        throw new UnauthorizedException(
          "Current password is required to delete your account",
        );
      }
      const valid = await bcrypt.compare(
        payload.currentPassword,
        user.passwordHash,
      );
      if (!valid) {
        throw new UnauthorizedException("Current password is incorrect");
      }
    } else if (payload.confirmation !== "DELETE") {
      throw new BadRequestException(
        'Type "DELETE" to confirm account deletion',
      );
    }

    // Prevent orphaning shared workspaces owned by this user
    const ownedWorkspaces = await this.prisma.workspace.findMany({
      where: { ownerId: userId },
      include: {
        _count: { select: { members: true } },
      },
    });
    const sharedOwned = ownedWorkspaces.filter((w) => w._count.members > 1);
    if (sharedOwned.length > 0) {
      throw new ConflictException(
        `Transfer ownership or delete shared workspace(s) before deleting your account: ${sharedOwned
          .map((w) => w.name)
          .join(", ")}`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.updateMany({
        where: { userId, isRevoked: false },
        data: {
          isRevoked: true,
          revokedAt: new Date(),
          revokedBy: "user",
          revokeReason: "account_deleted",
        },
      });
      await tx.user.delete({ where: { id: userId } });
    });

    return { message: "Account deleted successfully" };
  }

  async getPersonalRoom(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });

    if (!user) {
      throw new NotFoundException("User not found");
    }

    const roomId = userId.substring(0, 8);
    const frontendUrl = String(
      this.configService.get("FRONTEND_URL", "http://localhost:3002"),
    ).replace(/\/+$/, "");
    const roomUrl = `${frontendUrl}/meetings/personal-${roomId}`;

    return { roomId, roomUrl };
  }

  async getActivity(userId: string) {
    const [notifications, meetings] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      this.prisma.meeting.findMany({
        where: {
          OR: [
            { hostId: userId },
            { participants: { some: { userId } } },
          ],
        },
        orderBy: { startTime: "desc" },
        take: 5,
        select: {
          id: true,
          title: true,
          status: true,
          startTime: true,
          updatedAt: true,
        },
      }),
    ]);

    const notificationItems = notifications.map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      description: n.message,
      timestamp: n.createdAt,
      url: n.actionUrl || null,
    }));

    const meetingItems = meetings.map((m) => ({
      id: m.id,
      type: "meeting",
      title: m.title,
      description: `Meeting ${m.status}`,
      timestamp: m.updatedAt,
      url: `/meetings/${m.id}`,
    }));

    const combined = [...notificationItems, ...meetingItems].sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );

    return combined.slice(0, 15);
  }

  async getStorageStats() {
    return {
      usedBytes: 0,
      totalBytes: 1073741824,
      usedFormatted: "0 MB",
      totalFormatted: "1 GB",
      percentage: 0,
    };
  }

  private sanitizeUser(user: any) {
    const {
      passwordHash,
      passwordResetToken,
      passwordResetExpiresAt,
      emailVerificationToken,
      emailVerificationExpiresAt,
      googleId,
      lockedUntil,
      ...safeUser
    } = user;
    return {
      ...safeUser,
      hasPassword: Boolean(passwordHash),
      googleLinked: Boolean(googleId),
    };
  }
}
