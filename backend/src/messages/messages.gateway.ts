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
import { WsRateLimiter, RateLimitRule } from "../meetings/ws-rate-limiter";

interface AuthenticatedSocket extends Socket {
  userId?: string;
  displayName?: string;
  authPromise?: Promise<boolean>;
}

export type MessagesWsErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "VALIDATION_ERROR"
  | "RATE_LIMITED"
  | "NOT_FOUND"
  | "INTERNAL_ERROR";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EVENT_RATE_LIMITS: Record<string, RateLimitRule> = {
  join: { limit: 30, windowMs: 60_000 },
  typing: { limit: 20, windowMs: 10_000 },
  read: { limit: 30, windowMs: 10_000 },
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

export function userRoom(userId: string): string {
  return `user:${userId}`;
}

export function conversationRoom(conversationId: string): string {
  return `conversation:${conversationId}`;
}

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
  namespace: "/messages",
})
export class MessagesGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private rateLimiter = new WsRateLimiter();
  private onlineSockets = new Map<string, Set<string>>();

  constructor(
    private jwtService: JwtService,
    private prisma: PrismaService,
  ) {}

  isUserOnline(userId: string): boolean {
    const sockets = this.onlineSockets.get(userId);
    return Boolean(sockets && sockets.size > 0);
  }

  getOnlineUserIds(): string[] {
    return Array.from(this.onlineSockets.keys());
  }

  private emitError(
    client: AuthenticatedSocket,
    code: MessagesWsErrorCode,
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

  private async verifyActiveUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        accountStatus: true,
      },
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

  private async verifyMembership(conversationId: string, userId: string) {
    if (!UUID_REGEX.test(conversationId)) {
      return { ok: false as const, code: "VALIDATION_ERROR" as MessagesWsErrorCode, reason: "Invalid conversation ID" };
    }
    const participant = await this.prisma.conversationParticipant.findFirst({
      where: {
        conversationId,
        userId,
        leftAt: null,
      },
    });
    if (!participant) {
      return {
        ok: false as const,
        code: "FORBIDDEN" as MessagesWsErrorCode,
        reason: "You do not have access to this conversation",
      };
    }
    return { ok: true as const, participant };
  }

  async handleConnection(client: AuthenticatedSocket) {
    const authTask = (async (): Promise<boolean> => {
      try {
        const cookies = parseCookieHeader(client.handshake.headers?.cookie);
        const token =
          cookies.access_token ||
          (typeof client.handshake.auth?.token === "string"
            ? client.handshake.auth.token
            : undefined);

        if (!token) {
          this.emitError(client, "UNAUTHORIZED", "Authentication required");
          client.disconnect(true);
          return false;
        }

        const payload = await this.jwtService.verifyAsync(token);
        const userId = payload?.sub;
        if (!userId || typeof userId !== "string") {
          this.emitError(client, "UNAUTHORIZED", "Invalid token");
          client.disconnect(true);
          return false;
        }

        const user = await this.verifyActiveUser(userId);
        if (!user) {
          this.emitError(client, "UNAUTHORIZED", "Account is not active");
          client.disconnect(true);
          return false;
        }

        if (client.connected === false) {
          return false;
        }

        client.userId = user.id;
        client.displayName = `${user.firstName} ${user.lastName}`.trim();
        await client.join(userRoom(user.id));

        const existing = this.onlineSockets.get(user.id);
        const wasOffline = !existing || existing.size === 0;
        if (!existing) {
          this.onlineSockets.set(user.id, new Set([client.id]));
        } else {
          existing.add(client.id);
        }

        if (wasOffline && typeof this.server?.emit === "function") {
          this.server.emit("presence:updated", {
            userId: user.id,
            isOnline: true,
            timestamp: new Date().toISOString(),
          });
        }
        client.emit("auth:ready", { userId: user.id });
        return true;
      } catch {
        this.emitError(client, "UNAUTHORIZED", "Invalid or expired token");
        client.disconnect(true);
        return false;
      }
    })();

    client.authPromise = authTask;
    await authTask;
  }

  handleDisconnect(client: AuthenticatedSocket) {
    this.rateLimiter.clearPrefix(`${client.id}:`);
    if (!client.userId) return;
    const sockets = this.onlineSockets.get(client.userId);
    if (!sockets) return;
    sockets.delete(client.id);
    if (sockets.size === 0) {
      this.onlineSockets.delete(client.userId);
      if (typeof this.server?.emit === "function") {
        this.server.emit("presence:updated", {
          userId: client.userId,
          isOnline: false,
          timestamp: new Date().toISOString(),
        });
      }
    }
  }

  // ==================== ROOM SUBSCRIPTIONS ====================

  @SubscribeMessage("conversation:join")
  async handleJoinConversation(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { conversationId?: string },
  ) {
    if (!client.userId) {
      this.emitError(client, "UNAUTHORIZED", "Not authenticated", "conversation:join");
      return;
    }
    if (!this.checkRateLimit(client, "join", "conversation:join")) {
      return;
    }

    const conversationId =
      typeof data?.conversationId === "string" ? data.conversationId : "";
    const access = await this.verifyMembership(conversationId, client.userId);
    if (!access.ok) {
      this.emitError(client, access.code, access.reason, "conversation:join");
      return;
    }

    await client.join(conversationRoom(conversationId));
    client.emit("conversation:joined", { conversationId });
  }

  @SubscribeMessage("conversation:leave")
  async handleLeaveConversation(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { conversationId?: string },
  ) {
    const conversationId =
      typeof data?.conversationId === "string" ? data.conversationId : "";
    if (!UUID_REGEX.test(conversationId)) return;
    await client.leave(conversationRoom(conversationId));
  }

  // ==================== TYPING INDICATORS (EPHEMERAL) ====================

  @SubscribeMessage("message:typing")
  async handleTyping(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { conversationId?: string; isTyping?: boolean },
  ) {
    if (!client.userId) return;
    if (!this.checkRateLimit(client, "typing", "message:typing")) return;

    const conversationId =
      typeof data?.conversationId === "string" ? data.conversationId : "";
    if (typeof data?.isTyping !== "boolean") return;

    const access = await this.verifyMembership(conversationId, client.userId);
    if (!access.ok) {
      this.emitError(client, access.code, access.reason, "message:typing");
      return;
    }

    client.to(conversationRoom(conversationId)).emit("message:typing", {
      conversationId,
      userId: client.userId,
      displayName: client.displayName || "Someone",
      isTyping: data.isTyping,
      timestamp: new Date().toISOString(),
    });
  }

  // ==================== READ RECEIPTS ====================

  @SubscribeMessage("message:read")
  async handleMarkRead(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { conversationId?: string },
  ) {
    if (!client.userId) return;
    if (!this.checkRateLimit(client, "read", "message:read")) return;

    const conversationId =
      typeof data?.conversationId === "string" ? data.conversationId : "";
    const access = await this.verifyMembership(conversationId, client.userId);
    if (!access.ok) {
      this.emitError(client, access.code, access.reason, "message:read");
      return;
    }

    const lastReadAt = new Date();
    await this.prisma.conversationParticipant.update({
      where: { id: access.participant.id },
      data: { lastReadAt },
    });

    this.emitReadReceipt(conversationId, client.userId, lastReadAt.toISOString());
  }

  // ==================== SERVER BROADCAST HELPERS ====================

  emitNewMessage(
    conversationId: string,
    participantUserIds: string[],
    message: Record<string, any>,
    clientTempId?: string,
  ) {
    const payload = {
      ...message,
      ...(clientTempId ? { clientTempId } : {}),
    };

    // Deliver to active conversation room
    this.server?.to(conversationRoom(conversationId)).emit("message:new", payload);

    // Notify every active participant's personal room for live sidebar & unread updates
    for (const uid of participantUserIds) {
      this.server?.to(userRoom(uid)).emit("conversation:updated", {
        conversationId,
        lastMessage: message,
        lastMessageAt: message.createdAt,
        senderId: message.senderId,
      });
    }
  }

  emitMessageDeleted(
    conversationId: string,
    messageId: string,
    deletedBy: string,
  ) {
    this.server?.to(conversationRoom(conversationId)).emit("message:deleted", {
      conversationId,
      messageId,
      deletedBy,
      deletedAt: new Date().toISOString(),
    });
  }

  emitReadReceipt(conversationId: string, userId: string, lastReadAt: string) {
    const payload = { conversationId, userId, lastReadAt };
    this.server?.to(conversationRoom(conversationId)).emit("message:read", payload);
    // Sync unread badge across user's own open tabs
    this.server?.to(userRoom(userId)).emit("message:read", payload);
  }

  emitConversationCreated(participantUserIds: string[], conversation: Record<string, any>) {
    for (const uid of participantUserIds) {
      this.server?.to(userRoom(uid)).emit("conversation:created", conversation);
    }
  }

  // ==================== PHASE 2: NEW EMIT METHODS ====================

  emitMessage(message: Record<string, any>) {
    if (!this.server || !message.conversationId) return;
    this.server.to(conversationRoom(message.conversationId)).emit("message:new", message);
  }

  emitMessageEdited(message: Record<string, any>) {
    if (!this.server || !message.conversationId) return;
    this.server.to(conversationRoom(message.conversationId)).emit("message:edited", message);
  }

  emitReactionAdded(
    conversationId: string,
    messageId: string,
    reaction: Record<string, any>,
  ) {
    if (!this.server) return;
    this.server.to(conversationRoom(conversationId)).emit("message:reaction:added", {
      conversationId,
      messageId,
      reaction,
    });
  }

  emitReactionRemoved(
    conversationId: string,
    messageId: string,
    userId: string,
    emoji: string,
  ) {
    if (!this.server) return;
    this.server.to(conversationRoom(conversationId)).emit("message:reaction:removed", {
      conversationId,
      messageId,
      userId,
      emoji,
    });
  }

  emitConversationUpdated(conversationId: string) {
    if (!this.server) return;
    this.server.to(conversationRoom(conversationId)).emit("conversation:updated", {
      conversationId,
      timestamp: new Date().toISOString(),
    });
  }
}
