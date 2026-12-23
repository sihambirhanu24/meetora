import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from "@nestjs/websockets";
import { Server, Socket } from "socket.io";
import { JwtService } from "@nestjs/jwt";
import { AccountStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

interface AuthenticatedSocket extends Socket {
  userId?: string;
}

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

export function notificationUserRoom(userId: string): string {
  return `user:${userId}`;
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
  namespace: "/notifications",
})
export class NotificationsGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  constructor(
    private jwtService: JwtService,
    private prisma: PrismaService,
  ) {}

  async handleConnection(client: AuthenticatedSocket) {
    try {
      const cookies = parseCookieHeader(client.handshake.headers?.cookie);
      const token =
        cookies.access_token ||
        (typeof client.handshake.auth?.token === "string"
          ? client.handshake.auth.token
          : undefined);

      if (!token) {
        client.emit("error", {
          code: "UNAUTHORIZED",
          message: "Authentication required",
        });
        client.disconnect(true);
        return;
      }

      const payload = await this.jwtService.verifyAsync(token);
      const userId = payload?.sub;
      if (!userId || typeof userId !== "string") {
        client.disconnect(true);
        return;
      }

      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, accountStatus: true },
      });

      if (
        !user ||
        (user.accountStatus !== AccountStatus.ACTIVE &&
          user.accountStatus !== AccountStatus.UNVERIFIED)
      ) {
        client.disconnect(true);
        return;
      }

      client.userId = user.id;
      await client.join(notificationUserRoom(user.id));
    } catch {
      client.emit("error", {
        code: "UNAUTHORIZED",
        message: "Invalid or expired token",
      });
      client.disconnect(true);
    }
  }

  handleDisconnect(_client: AuthenticatedSocket) {
    // Rooms are cleaned up automatically by Socket.IO
  }

  emitNewNotification(
    userId: string,
    notification: Record<string, any>,
    unreadCount: number,
  ) {
    this.server?.to(notificationUserRoom(userId)).emit("notification:new", {
      notification,
      unreadCount,
    });
    this.emitUnreadCount(userId, unreadCount);
  }

  emitUnreadCount(userId: string, count: number) {
    this.server
      ?.to(notificationUserRoom(userId))
      .emit("notification:unread-count", { count });
  }

  emitNotificationRead(
    userId: string,
    notificationIds: string[] | "all",
    unreadCount: number,
  ) {
    this.server?.to(notificationUserRoom(userId)).emit("notification:read", {
      notificationIds,
      unreadCount,
    });
    this.emitUnreadCount(userId, unreadCount);
  }

  emitNotificationDeleted(
    userId: string,
    notificationId: string | "read:all",
    unreadCount: number,
  ) {
    this.server?.to(notificationUserRoom(userId)).emit("notification:deleted", {
      notificationId,
      unreadCount,
    });
    this.emitUnreadCount(userId, unreadCount);
  }
}
