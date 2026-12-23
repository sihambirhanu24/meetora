import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from "@nestjs/websockets";
import { Server, Socket } from "socket.io";
import { JwtService } from "@nestjs/jwt";
import { AccountStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { WsRateLimiter, RateLimitRule } from "./ws-rate-limiter";

interface AuthenticatedSocket extends Socket {
  userId?: string;
  meetingId?: string;
  authPromise?: Promise<boolean>;
  joinPromise?: Promise<void>;
}

export type WsErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "VALIDATION_ERROR"
  | "RATE_LIMITED"
  | "NOT_FOUND"
  | "INTERNAL_ERROR";

const ALLOWED_EMOJIS = new Set(["👍", "👏", "❤️", "😂", "🎉", "😮", "🔥"]);
const MAX_CHAT_MESSAGE_LEN = 2000;
const MAX_CLIENT_TEMP_ID_LEN = 64;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EVENT_RATE_LIMITS: Record<string, RateLimitRule> = {
  join: { limit: 10, windowMs: 60_000 },
  message: { limit: 20, windowMs: 10_000 },
  reaction: { limit: 10, windowMs: 5_000 },
  status: { limit: 30, windowMs: 10_000 },
  screenShare: { limit: 10, windowMs: 10_000 },
};

function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export interface MeetingRoomPermissions {
  allowScreenShare: boolean;
  allowChat: boolean;
  allowUnmute: boolean;
}

const DEFAULT_ROOM_PERMISSIONS: MeetingRoomPermissions = {
  allowScreenShare: true,
  allowChat: true,
  allowUnmute: true,
};

@WebSocketGateway({
  cors: {
    origin: (origin, callback) => {
      const isProd = process.env.NODE_ENV === "production";
      const frontendUrl = process.env.FRONTEND_URL?.replace(/\/+$/, "");
      const allowed = (
        isProd
          ? [frontendUrl]
          : [frontendUrl, "http://localhost:3002", "http://localhost:3000"]
      ).filter((o): o is string => Boolean(o));

      if (!origin || allowed.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Forbidden origin"));
      }
    },
    credentials: true,
  },
  namespace: "/meetings",
})
export class MeetingsGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  // meetingId -> (userId -> Set<socketId>) for accurate multi-tab/reconnect presence
  private activeMeetings: Map<string, Map<string, Set<string>>> = new Map();
  private meetingPermissions: Map<string, MeetingRoomPermissions> = new Map();
  private rateLimiter = new WsRateLimiter();

  getPermissions(meetingId: string): MeetingRoomPermissions {
    return (
      this.meetingPermissions.get(meetingId) ?? { ...DEFAULT_ROOM_PERMISSIONS }
    );
  }

  updatePermissions(
    meetingId: string,
    patch: Partial<MeetingRoomPermissions>,
    updatedBy: string,
  ): MeetingRoomPermissions {
    const current = this.getPermissions(meetingId);
    const next: MeetingRoomPermissions = {
      allowScreenShare:
        typeof patch.allowScreenShare === "boolean"
          ? patch.allowScreenShare
          : current.allowScreenShare,
      allowChat:
        typeof patch.allowChat === "boolean"
          ? patch.allowChat
          : current.allowChat,
      allowUnmute:
        typeof patch.allowUnmute === "boolean"
          ? patch.allowUnmute
          : current.allowUnmute,
    };
    this.meetingPermissions.set(meetingId, next);
    this.server?.to(meetingId).emit("meeting:permissions:updated", {
      meetingId,
      permissions: next,
      updatedBy,
      timestamp: new Date().toISOString(),
    });
    return next;
  }

  emitMeetingEnded(meetingId: string, endedBy: string) {
    const endedAt = new Date().toISOString();
    this.server?.to(meetingId).emit("meeting:ended", {
      meetingId,
      endedBy,
      endedAt,
    });
    this.activeMeetings.delete(meetingId);
    this.meetingPermissions.delete(meetingId);
    // Cleanly detach sockets from the ended room
    this.server?.in(meetingId).socketsLeave(meetingId);
  }

  emitForceMute(meetingId: string, targetUserId: string, hostId: string) {
    const timestamp = new Date().toISOString();
    this.server?.to(meetingId).emit("meeting:host-mute", {
      meetingId,
      userId: targetUserId,
      mutedBy: hostId,
      timestamp,
    });
    const statusPayload = {
      meetingId,
      userId: targetUserId,
      isMuted: true,
      timestamp,
    };
    this.server?.to(meetingId).emit("meeting:status:updated", statusPayload);
    this.server?.to(meetingId).emit("status-updated", statusPayload);
  }

  emitParticipantRemoved(
    meetingId: string,
    targetUserId: string,
    hostId: string,
  ) {
    const timestamp = new Date().toISOString();
    this.server?.to(meetingId).emit("meeting:participant-removed", {
      meetingId,
      userId: targetUserId,
      removedBy: hostId,
      timestamp,
    });
    const leftPayload = {
      userId: targetUserId,
      leftAt: timestamp,
      timestamp,
    };
    this.server?.to(meetingId).emit("meeting:user-left", leftPayload);
    this.server?.to(meetingId).emit("participant-left", leftPayload);

    const room = this.activeMeetings.get(meetingId);
    if (room) {
      room.delete(targetUserId);
      if (room.size === 0) this.activeMeetings.delete(meetingId);
    }
  }

  constructor(
    private jwtService: JwtService,
    private prisma: PrismaService,
  ) {}

  private emitError(
    client: AuthenticatedSocket,
    code: WsErrorCode,
    message: string,
    event?: string,
  ) {
    client.emit("error", { code, message, event });
  }

  private checkRateLimit(
    client: AuthenticatedSocket,
    bucket: keyof typeof EVENT_RATE_LIMITS,
    eventName: string,
  ): boolean {
    const rule = EVENT_RATE_LIMITS[bucket];
    const key = `${client.id}:${bucket}`;
    const allowed = this.rateLimiter.consume(key, rule);
    if (!allowed) {
      this.emitError(
        client,
        "RATE_LIMITED",
        "Too many requests. Please slow down.",
        eventName,
      );
    }
    return allowed;
  }

  private async verifyUserActive(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, accountStatus: true },
    });

    if (
      !user ||
      (user.accountStatus !== AccountStatus.ACTIVE &&
        user.accountStatus !== AccountStatus.UNVERIFIED)
    ) {
      return null;
    }

    return user;
  }

  private async verifyMeetingAccess(meetingId: string, userId: string) {
    const user = await this.verifyUserActive(userId);
    if (!user) {
      return {
        ok: false as const,
        code: "UNAUTHORIZED" as WsErrorCode,
        reason: "Account is not active",
      };
    }

    const meeting = await this.prisma.meeting.findUnique({
      where: { id: meetingId },
      include: {
        participants: {
          where: { userId },
        },
      },
    });

    if (!meeting) {
      return {
        ok: false as const,
        code: "NOT_FOUND" as WsErrorCode,
        reason: "Meeting not found",
      };
    }

    if (meeting.status === "cancelled" || meeting.status === "completed") {
      return {
        ok: false as const,
        code: "FORBIDDEN" as WsErrorCode,
        reason: `Meeting is ${meeting.status}`,
      };
    }

    const isHost = meeting.hostId === userId;
    const participant = meeting.participants[0];

    if (!isHost && (!participant || participant.status === "declined")) {
      return {
        ok: false as const,
        code: "FORBIDDEN" as WsErrorCode,
        reason: "You do not have access to this meeting",
      };
    }

    return { ok: true as const, meeting, isHost, participant };
  }

  /**
   * Adds socket to presence map. Returns true ONLY when user transitions 0 -> 1 sockets
   * (prevents duplicate join events across multiple tabs/reconnects).
   */
  private addSocketPresence(
    meetingId: string,
    userId: string,
    socketId: string,
  ): boolean {
    if (!this.activeMeetings.has(meetingId)) {
      this.activeMeetings.set(meetingId, new Map());
    }
    const users = this.activeMeetings.get(meetingId)!;
    const wasAbsent = !users.has(userId) || users.get(userId)!.size === 0;
    if (!users.has(userId)) {
      users.set(userId, new Set());
    }
    users.get(userId)!.add(socketId);
    return wasAbsent;
  }

  /**
   * Removes socket from presence map. Returns true ONLY when user transitions 1 -> 0 sockets
   * (prevents false leftAt/participant-left when another tab is still open).
   */
  private removeSocketPresence(
    meetingId: string,
    userId: string,
    socketId: string,
  ): boolean {
    const users = this.activeMeetings.get(meetingId);
    if (!users) return false;
    const sockets = users.get(userId);
    if (!sockets) return false;

    sockets.delete(socketId);
    if (sockets.size === 0) {
      users.delete(userId);
      if (users.size === 0) {
        this.activeMeetings.delete(meetingId);
      }
      return true;
    }
    return false;
  }

  getActiveUserCount(meetingId: string): number {
    return this.activeMeetings.get(meetingId)?.size ?? 0;
  }

  // ==================== CONNECTION LIFECYCLE ====================

  async handleConnection(client: AuthenticatedSocket) {
    const authTask = (async (): Promise<boolean> => {
      try {
        const cookies = parseCookieHeader(client.handshake.headers?.cookie);
        const token =
          cookies.access_token ||
          client.handshake.auth?.token ||
          client.handshake.headers?.authorization?.split(" ")[1];

        if (!token) {
          this.emitError(client, "UNAUTHORIZED", "Authentication required");
          client.disconnect(true);
          return false;
        }

        const payload = await this.jwtService.verifyAsync(token);
        if (!payload?.sub || typeof payload.sub !== "string") {
          this.emitError(client, "UNAUTHORIZED", "Invalid token payload");
          client.disconnect(true);
          return false;
        }

        const user = await this.verifyUserActive(payload.sub);
        if (!user) {
          this.emitError(client, "UNAUTHORIZED", "Account is not active");
          client.disconnect(true);
          return false;
        }

        if (client.connected === false) {
          return false;
        }

        client.userId = user.id;
        client.emit("auth:ready", { userId: user.id });
        return true;
      } catch {
        // Signal client so it can attempt POST /api/auth/refresh and reconnect (D3)
        this.emitError(client, "UNAUTHORIZED", "Invalid or expired token");
        client.disconnect(true);
        return false;
      }
    })();

    client.authPromise = authTask;
    await authTask;
  }

  /**
   * Ensures in-flight handleConnection authentication completes before handling events.
   * Eliminates the race where Socket.IO fires client `connect` before async DB auth finishes.
   */
  private async ensureAuthenticated(client: AuthenticatedSocket): Promise<boolean> {
    if (client.userId) return true;
    if (client.authPromise) {
      await client.authPromise;
    }
    return Boolean(client.userId);
  }

  private async ensureInMeeting(client: AuthenticatedSocket): Promise<boolean> {
    const authed = await this.ensureAuthenticated(client);
    if (!authed) return false;
    if (client.joinPromise) {
      await client.joinPromise;
    }
    return Boolean(client.userId && client.meetingId);
  }

  async handleDisconnect(client: AuthenticatedSocket) {
    this.rateLimiter.clearPrefix(`${client.id}:`);

    if (!client.meetingId || !client.userId) return;

    const meetingId = client.meetingId;
    const userId = client.userId;
    client.leave(meetingId);
    client.meetingId = undefined;

    const userFullyLeft = this.removeSocketPresence(
      meetingId,
      userId,
      client.id,
    );

    if (userFullyLeft) {
      const leftAt = new Date().toISOString();
      await this.prisma.meetingParticipant.updateMany({
        where: { meetingId, userId },
        data: { leftAt: new Date(leftAt) },
      });

      const payload = { userId, leftAt, timestamp: leftAt };
      client.to(meetingId).emit("meeting:user-left", payload);
      client.to(meetingId).emit("participant-left", payload);
    }
  }

  // ==================== ROOM JOIN / LEAVE (CANONICAL + LEGACY ALIASES) ====================

  @SubscribeMessage("meeting:join")
  @SubscribeMessage("join-meeting")
  async handleJoinMeeting(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody()
    data: { meetingId?: string; isMuted?: boolean; isCameraOff?: boolean },
  ) {
    const authed = await this.ensureAuthenticated(client);
    if (!authed || !client.userId) {
      this.emitError(client, "UNAUTHORIZED", "Unauthorized", "meeting:join");
      return;
    }

    if (!this.checkRateLimit(client, "join", "meeting:join")) {
      return;
    }

    const meetingId = data?.meetingId;
    if (!meetingId || typeof meetingId !== "string" || !UUID_REGEX.test(meetingId)) {
      this.emitError(
        client,
        "VALIDATION_ERROR",
        "Invalid meeting ID",
        "meeting:join",
      );
      return;
    }

    const isMuted = typeof data.isMuted === "boolean" ? data.isMuted : true;
    const isCameraOff =
      typeof data.isCameraOff === "boolean" ? data.isCameraOff : true;

    let releaseJoin!: () => void;
    client.joinPromise = new Promise<void>((resolve) => {
      releaseJoin = resolve;
    });

    try {
      const access = await this.verifyMeetingAccess(meetingId, client.userId);
      if (!access.ok) {
        this.emitError(client, access.code, access.reason, "meeting:join");
        return;
      }

      // Cleanly leave previous room if switching
      if (client.meetingId && client.meetingId !== meetingId) {
        const prevMeetingId = client.meetingId;
        client.leave(prevMeetingId);
        const fullyLeftPrev = this.removeSocketPresence(
          prevMeetingId,
          client.userId,
          client.id,
        );
        if (fullyLeftPrev) {
          const leftAt = new Date().toISOString();
          await this.prisma.meetingParticipant.updateMany({
            where: { meetingId: prevMeetingId, userId: client.userId },
            data: { leftAt: new Date(leftAt) },
          });
          client
            .to(prevMeetingId)
            .emit("meeting:user-left", { userId: client.userId, leftAt });
          client
            .to(prevMeetingId)
            .emit("participant-left", { userId: client.userId, timestamp: leftAt });
        }
      }

      client.join(meetingId);
      client.meetingId = meetingId;

      const isFirstSocketForUser = this.addSocketPresence(
        meetingId,
        client.userId,
        client.id,
      );

      const now = new Date();
      const participant = await this.prisma.meetingParticipant.upsert({
        where: {
          meetingId_userId: {
            meetingId,
            userId: client.userId,
          },
        },
        update: {
          isMuted,
          isCameraOff,
          joinedAt: now,
          leftAt: null,
        },
        create: {
          meetingId,
          userId: client.userId,
          status: "accepted",
          isMuted,
          isCameraOff,
          joinedAt: now,
        },
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              profileImage: true,
            },
          },
        },
      });

      if (isFirstSocketForUser) {
        const displayName =
          `${participant.user.firstName} ${participant.user.lastName}`.trim();
        const joinPayload = {
          userId: participant.user.id,
          displayName,
          profileImage: participant.user.profileImage,
          role: access.isHost ? "host" : participant.role,
          joinedAt: now.toISOString(),
          user: participant.user,
          isMuted: participant.isMuted,
          isCameraOff: participant.isCameraOff,
          isHandRaised: participant.isHandRaised,
          timestamp: now.toISOString(),
        };
        client.to(meetingId).emit("meeting:user-joined", joinPayload);
        client.to(meetingId).emit("participant-joined", joinPayload);
      }

      const allParticipants = await this.prisma.meetingParticipant.findMany({
        where: { meetingId },
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              profileImage: true,
            },
          },
        },
      });

      const activeUserIds = this.activeMeetings.get(meetingId);
      client.emit("meeting-state", {
        meetingId,
        hostId: access.meeting.hostId,
        permissions: this.getPermissions(meetingId),
        participants: allParticipants.map((p) => ({
          user: p.user,
          role: p.userId === access.meeting.hostId ? "host" : p.role,
          isOnline: Boolean(activeUserIds?.has(p.userId)),
          isHandRaised: p.isHandRaised,
          isMuted: p.isMuted,
          isCameraOff: p.isCameraOff,
        })),
        activeParticipantCount: this.getActiveUserCount(meetingId),
      });
    } catch {
      this.emitError(
        client,
        "INTERNAL_ERROR",
        "Failed to join meeting",
        "meeting:join",
      );
    } finally {
      releaseJoin();
    }
  }

  @SubscribeMessage("meeting:leave")
  @SubscribeMessage("leave-meeting")
  async handleLeaveMeeting(@ConnectedSocket() client: AuthenticatedSocket) {
    if (!client.meetingId || !client.userId) return;

    const meetingId = client.meetingId;
    const userId = client.userId;
    client.leave(meetingId);
    client.meetingId = undefined;

    const userFullyLeft = this.removeSocketPresence(
      meetingId,
      userId,
      client.id,
    );

    if (userFullyLeft) {
      const leftAt = new Date().toISOString();
      await this.prisma.meetingParticipant.updateMany({
        where: { meetingId, userId },
        data: { leftAt: new Date(leftAt) },
      });

      const payload = { userId, leftAt, timestamp: leftAt };
      client.to(meetingId).emit("meeting:user-left", payload);
      client.to(meetingId).emit("participant-left", payload);
    }
  }

  // ==================== MESSAGES (REAL-TIME DELIVERY + DB PERSISTENCE) ====================

  @SubscribeMessage("meeting:message:send")
  @SubscribeMessage("send-message")
  async handleSendMessage(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody()
    data: { meetingId?: string; clientTempId?: string; message?: string },
  ) {
    if (!(await this.ensureInMeeting(client)) || !client.userId || !client.meetingId) {
      this.emitError(
        client,
        "UNAUTHORIZED",
        "Not in a meeting",
        "meeting:message:send",
      );
      return;
    }

    // Reject cross-meeting spoofed target IDs
    if (data?.meetingId && data.meetingId !== client.meetingId) {
      this.emitError(
        client,
        "FORBIDDEN",
        "Cannot send messages to another meeting",
        "meeting:message:send",
      );
      return;
    }

    if (!this.checkRateLimit(client, "message", "meeting:message:send")) {
      return;
    }

    const message =
      typeof data?.message === "string" ? data.message.trim() : "";
    if (!message || message.length > MAX_CHAT_MESSAGE_LEN) {
      this.emitError(
        client,
        "VALIDATION_ERROR",
        `Message must be between 1 and ${MAX_CHAT_MESSAGE_LEN} characters`,
        "meeting:message:send",
      );
      return;
    }

    const clientTempId =
      typeof data?.clientTempId === "string" &&
      data.clientTempId.length <= MAX_CLIENT_TEMP_ID_LEN
        ? data.clientTempId
        : undefined;

    try {
      const access = await this.verifyMeetingAccess(
        client.meetingId,
        client.userId,
      );
      if (!access.ok) {
        this.emitError(
          client,
          access.code,
          access.reason,
          "meeting:message:send",
        );
        return;
      }

      if (!access.isHost && !this.getPermissions(client.meetingId).allowChat) {
        this.emitError(
          client,
          "FORBIDDEN",
          "Chat has been disabled by the host",
          "meeting:message:send",
        );
        return;
      }

      const messageRecord = await this.prisma.meetingMessage.create({
        data: {
          meetingId: client.meetingId,
          userId: client.userId,
          message,
        },
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              profileImage: true,
            },
          },
        },
      });

      const createdAt = messageRecord.createdAt.toISOString();
      const userName =
        `${messageRecord.user.firstName} ${messageRecord.user.lastName}`.trim();

      const payload = {
        id: messageRecord.id,
        meetingId: client.meetingId,
        userId: messageRecord.userId,
        sender: messageRecord.user,
        userName,
        message: messageRecord.message,
        createdAt,
        timestamp: createdAt,
        ...(clientTempId ? { clientTempId } : {}),
      };

      this.server.to(client.meetingId).emit("meeting:message:new", payload);
      this.server.to(client.meetingId).emit("message-received", payload);
    } catch {
      this.emitError(
        client,
        "INTERNAL_ERROR",
        "Failed to send message",
        "meeting:message:send",
      );
    }
  }

  // ==================== REACTIONS ====================

  @SubscribeMessage("meeting:reaction:send")
  @SubscribeMessage("send-reaction")
  async handleSendReaction(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { meetingId?: string; emoji?: string },
  ) {
    if (!(await this.ensureInMeeting(client)) || !client.userId || !client.meetingId) {
      this.emitError(
        client,
        "UNAUTHORIZED",
        "Not in a meeting",
        "meeting:reaction:send",
      );
      return;
    }

    if (data?.meetingId && data.meetingId !== client.meetingId) {
      this.emitError(
        client,
        "FORBIDDEN",
        "Cannot send reactions to another meeting",
        "meeting:reaction:send",
      );
      return;
    }

    if (!this.checkRateLimit(client, "reaction", "meeting:reaction:send")) {
      return;
    }

    const emoji = typeof data?.emoji === "string" ? data.emoji : "";
    if (!ALLOWED_EMOJIS.has(emoji)) {
      this.emitError(
        client,
        "VALIDATION_ERROR",
        "Unsupported reaction emoji",
        "meeting:reaction:send",
      );
      return;
    }

    try {
      const access = await this.verifyMeetingAccess(
        client.meetingId,
        client.userId,
      );
      if (!access.ok) {
        this.emitError(
          client,
          access.code,
          access.reason,
          "meeting:reaction:send",
        );
        return;
      }

      const reaction = await this.prisma.meetingReaction.create({
        data: {
          meetingId: client.meetingId,
          userId: client.userId,
          emoji,
        },
      });

      const user = await this.prisma.user.findUnique({
        where: { id: client.userId },
        select: { id: true, firstName: true, lastName: true },
      });
      if (!user) return;

      const displayName = `${user.firstName} ${user.lastName}`.trim();
      const createdAt = reaction.createdAt
        ? reaction.createdAt.toISOString()
        : new Date().toISOString();

      const payload = {
        id: reaction.id,
        meetingId: client.meetingId,
        emoji,
        userId: client.userId,
        displayName,
        userName: displayName,
        createdAt,
        timestamp: Date.now(),
      };

      this.server.to(client.meetingId).emit("meeting:reaction:new", payload);
      this.server.to(client.meetingId).emit("reaction-received", payload);
    } catch {
      this.emitError(
        client,
        "INTERNAL_ERROR",
        "Failed to send reaction",
        "meeting:reaction:send",
      );
    }
  }

  // ==================== PARTICIPANT STATUS ====================

  @SubscribeMessage("meeting:status:update")
  @SubscribeMessage("update-status")
  async handleUpdateStatus(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody()
    data: {
      meetingId?: string;
      isHandRaised?: boolean;
      isMuted?: boolean;
      isCameraOff?: boolean;
    },
  ) {
    if (!(await this.ensureInMeeting(client)) || !client.userId || !client.meetingId) {
      this.emitError(
        client,
        "UNAUTHORIZED",
        "Not in a meeting",
        "meeting:status:update",
      );
      return;
    }

    if (data?.meetingId && data.meetingId !== client.meetingId) {
      this.emitError(
        client,
        "FORBIDDEN",
        "Cannot update status in another meeting",
        "meeting:status:update",
      );
      return;
    }

    if (!this.checkRateLimit(client, "status", "meeting:status:update")) {
      return;
    }

    const safePatch: {
      isHandRaised?: boolean;
      isMuted?: boolean;
      isCameraOff?: boolean;
    } = {};
    if (typeof data?.isHandRaised === "boolean") {
      safePatch.isHandRaised = data.isHandRaised;
    }
    if (typeof data?.isMuted === "boolean") {
      safePatch.isMuted = data.isMuted;
    }
    if (typeof data?.isCameraOff === "boolean") {
      safePatch.isCameraOff = data.isCameraOff;
    }

    if (Object.keys(safePatch).length === 0) {
      this.emitError(
        client,
        "VALIDATION_ERROR",
        "No valid status fields provided",
        "meeting:status:update",
      );
      return;
    }

    try {
      const access = await this.verifyMeetingAccess(
        client.meetingId,
        client.userId,
      );
      if (!access.ok) {
        this.emitError(
          client,
          access.code,
          access.reason,
          "meeting:status:update",
        );
        return;
      }

      await this.prisma.meetingParticipant.updateMany({
        where: {
          meetingId: client.meetingId,
          userId: client.userId,
        },
        data: safePatch,
      });

      const payload = {
        meetingId: client.meetingId,
        userId: client.userId,
        ...safePatch,
        timestamp: new Date().toISOString(),
      };

      this.server.to(client.meetingId).emit("meeting:status:updated", payload);
      this.server.to(client.meetingId).emit("status-updated", payload);
    } catch {
      this.emitError(
        client,
        "INTERNAL_ERROR",
        "Failed to update status",
        "meeting:status:update",
      );
    }
  }

  // ==================== SCREEN SHARE SIGNALS ====================

  @SubscribeMessage("screen-share-started")
  async handleScreenShareStarted(@ConnectedSocket() client: AuthenticatedSocket) {
    if (!(await this.ensureInMeeting(client)) || !client.userId || !client.meetingId) return;
    if (!this.checkRateLimit(client, "screenShare", "screen-share-started")) {
      return;
    }

    const access = await this.verifyMeetingAccess(
      client.meetingId,
      client.userId,
    );
    if (!access.ok) return;

    if (
      !access.isHost &&
      !this.getPermissions(client.meetingId).allowScreenShare
    ) {
      this.emitError(
        client,
        "FORBIDDEN",
        "Screen sharing has been disabled by the host",
        "screen-share-started",
      );
      return;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: client.userId },
      select: { firstName: true, lastName: true },
    });
    if (!user) return;

    client.to(client.meetingId).emit("screen-share-started", {
      userId: client.userId,
      userName: `${user.firstName} ${user.lastName}`.trim(),
      timestamp: new Date().toISOString(),
    });
  }

  @SubscribeMessage("screen-share-stopped")
  async handleScreenShareStopped(@ConnectedSocket() client: AuthenticatedSocket) {
    if (!(await this.ensureInMeeting(client)) || !client.userId || !client.meetingId) return;
    if (!this.checkRateLimit(client, "screenShare", "screen-share-stopped")) {
      return;
    }

    const access = await this.verifyMeetingAccess(
      client.meetingId,
      client.userId,
    );
    if (!access.ok) return;

    client.to(client.meetingId).emit("screen-share-stopped", {
      userId: client.userId,
      timestamp: new Date().toISOString(),
    });
  }
}
