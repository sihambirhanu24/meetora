import {
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from "@nestjs/common";
import { AccountStatus } from "@prisma/client";
import { WorkspacesService } from "../workspaces/workspaces.service";
import { MeetingsService } from "../meetings/meetings.service";
import { MeetingsGateway } from "../meetings/meetings.gateway";
import { MessagesService } from "../messages/messages.service";
import { NotificationsService } from "../notifications/notifications.service";
import { hashToken } from "../auth/utils/token.util";

describe("Authorization & Business Logic Security", () => {
  // ─────────────────────────────────────────────
  // Workspaces RBAC, Cross-Workspace & Invitations
  // ─────────────────────────────────────────────
  describe("WorkspacesService", () => {
    const makeService = () => {
      const prisma: any = {
        workspace: {
          findUnique: jest.fn(),
          create: jest.fn(),
          update: jest.fn(),
          delete: jest.fn(),
        },
        workspaceMember: {
          findUnique: jest.fn(),
          findFirst: jest.fn(),
          create: jest.fn(),
          update: jest.fn(),
          delete: jest.fn(),
        },
        workspaceInvitation: {
          findFirst: jest.fn(),
          findUnique: jest.fn(),
          create: jest.fn(),
          update: jest.fn(),
          updateMany: jest.fn(),
        },
        user: {
          findUnique: jest.fn(),
        },
        $transaction: jest.fn((cb: any) => cb(prisma)),
      };
      const email: any = { sendWorkspaceInvitation: jest.fn() };
      return { service: new WorkspacesService(prisma, email), prisma, email };
    };

    it("blocks non-member from viewing workspace", async () => {
      const { service, prisma } = makeService();
      prisma.workspace.findUnique.mockResolvedValue({
        id: "ws-1",
        members: [],
        _count: { members: 1, invitations: 0 },
      });
      prisma.workspaceMember.findUnique.mockResolvedValue(null);

      await expect(service.findOne("ws-1", "outsider")).rejects.toThrow(
        ForbiddenException,
      );
    });

    it("blocks admin from inviting another admin", async () => {
      const { service, prisma } = makeService();
      prisma.workspaceMember.findUnique.mockResolvedValue({
        id: "m1",
        role: "admin",
      });

      await expect(
        service.inviteMember("ws-1", "admin-user", {
          email: "new@example.com",
          role: "admin",
        } as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it("stores hashed invitation token and omits raw token from API response", async () => {
      const { service, prisma, email } = makeService();
      prisma.workspaceMember.findUnique.mockResolvedValue({
        id: "m-owner",
        role: "owner",
      });
      prisma.workspace.findUnique.mockResolvedValue({ name: "Core Team" });
      prisma.user.findUnique
        .mockResolvedValueOnce({ firstName: "Owner", lastName: "One" })
        .mockResolvedValueOnce(null);
      prisma.workspaceInvitation.findFirst.mockResolvedValue(null);
      prisma.workspaceInvitation.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: "inv-1", status: "pending", ...data }),
      );

      const res = await service.inviteMember("ws-1", "owner-id", {
        email: "INVITEE@Example.com",
        role: "member",
      } as any);

      expect(res).not.toHaveProperty("token");
      const rawEmailed = email.sendWorkspaceInvitation.mock.calls[0][1].token;
      const storedHash =
        prisma.workspaceInvitation.create.mock.calls[0][0].data.token;
      expect(storedHash).toBe(hashToken(rawEmailed));
      expect(storedHash).not.toBe(rawEmailed);
      expect(prisma.workspaceInvitation.create.mock.calls[0][0].data.email).toBe(
        "invitee@example.com",
      );
    });

    it("blocks admin from demoting or removing another admin", async () => {
      const { service, prisma } = makeService();
      prisma.workspaceMember.findUnique
        .mockResolvedValueOnce({ id: "req", role: "admin" }) // checkPermission
        .mockResolvedValueOnce({
          id: "target-admin",
          workspaceId: "ws-1",
          role: "admin",
        });

      await expect(
        service.updateMemberRole("ws-1", "target-admin", "admin-1", {
          role: "member",
        } as any),
      ).rejects.toThrow(ForbiddenException);

      prisma.workspaceMember.findUnique
        .mockResolvedValueOnce({ id: "req", role: "admin" })
        .mockResolvedValueOnce({
          id: "target-admin",
          workspaceId: "ws-1",
          role: "admin",
        });

      await expect(
        service.removeMember("ws-1", "target-admin", "admin-1"),
      ).rejects.toThrow(ForbiddenException);
    });

    it("prevents cross-workspace member removal (IDOR)", async () => {
      const { service, prisma } = makeService();
      prisma.workspaceMember.findUnique
        .mockResolvedValueOnce({ id: "req", role: "owner" })
        .mockResolvedValueOnce({
          id: "victim",
          workspaceId: "ws-OTHER",
          role: "member",
        });

      await expect(
        service.removeMember("ws-1", "victim", "owner-1"),
      ).rejects.toThrow(NotFoundException);
    });

    it("blocks responding to an invitation belonging to another email", async () => {
      const { service, prisma } = makeService();
      prisma.user.findUnique.mockResolvedValue({ email: "attacker@evil.test" });
      prisma.workspaceInvitation.findUnique.mockResolvedValue({
        id: "inv-1",
        email: "victim@company.test",
        status: "pending",
        expiresAt: new Date(Date.now() + 60_000),
      });

      await expect(
        service.respondToInvitation("inv-1", "attacker", {
          status: "accepted",
        } as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it("prevents double-accept race via conditional updateMany", async () => {
      const { service, prisma } = makeService();
      prisma.user.findUnique.mockResolvedValue({ email: "user@company.test" });
      prisma.workspaceInvitation.findUnique.mockResolvedValue({
        id: "inv-1",
        workspaceId: "ws-1",
        email: "USER@company.test",
        role: "member",
        status: "pending",
        expiresAt: new Date(Date.now() + 60_000),
      });
      prisma.workspaceInvitation.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.respondToInvitation("inv-1", "u1", {
          status: "accepted",
        } as any),
      ).rejects.toThrow(ConflictException);
    });
  });

  // ─────────────────────────────────────────────
  // Meetings Host/Participant Permissions & Personal Room IDOR
  // ─────────────────────────────────────────────
  describe("MeetingsService", () => {
    const makeService = () => {
      const prisma: any = {
        meeting: {
          findUnique: jest.fn(),
          findFirst: jest.fn(),
          create: jest.fn(),
          update: jest.fn(),
        },
        meetingParticipant: {
          findFirst: jest.fn(),
          create: jest.fn(),
          createMany: jest.fn(),
          update: jest.fn(),
        },
        user: {
          findUnique: jest.fn(),
          findFirst: jest.fn(),
        },
      };
      const email: any = { sendMeetingInvitation: jest.fn() };
      const notif: any = {};
      const config: any = {
        get: jest.fn((key: string, def?: any) => {
          const map: Record<string, string> = {
            LIVEKIT_API_KEY: "test-key",
            LIVEKIT_API_SECRET: "test-secret-must-be-long-enough-123456",
            LIVEKIT_URL: "wss://livekit.test",
            FRONTEND_URL: "http://localhost:3002",
          };
          return map[key] ?? def;
        }),
      };
      return {
        service: new MeetingsService(prisma, email, notif, config),
        prisma,
      };
    };

    it("blocks non-participant from viewing private meeting", async () => {
      const { service, prisma } = makeService();
      prisma.meeting.findUnique.mockResolvedValue({
        id: "m1",
        hostId: "host-1",
        participants: [{ userId: "p1" }],
      });

      await expect(service.findOne("m1", "intruder")).rejects.toThrow(
        ForbiddenException,
      );
    });

    it("blocks participant from updating or cancelling host meeting", async () => {
      const { service, prisma } = makeService();
      prisma.meeting.findUnique.mockResolvedValue({
        id: "m1",
        hostId: "host-1",
        status: "scheduled",
        startTime: new Date("2026-12-20T10:00:00Z"),
        endTime: new Date("2026-12-20T11:00:00Z"),
        participants: [{ userId: "p1", status: "accepted" }],
      });

      await expect(
        service.update("m1", "p1", { title: "Hijacked" }),
      ).rejects.toThrow(ForbiddenException);

      await expect(service.cancel("m1", "p1")).rejects.toThrow(
        ForbiddenException,
      );
    });

    it("blocks single-sided update that inverts endTime <= startTime", async () => {
      const { service, prisma } = makeService();
      prisma.meeting.findUnique.mockResolvedValue({
        id: "m1",
        hostId: "host-1",
        status: "scheduled",
        startTime: new Date("2026-12-20T10:00:00Z"),
        endTime: new Date("2026-12-20T11:00:00Z"),
        participants: [],
      });

      await expect(
        service.update("m1", "host-1", {
          endTime: "2026-12-20T09:00:00Z",
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it("blocks non-owner from starting someone else's personal room (IDOR fix)", async () => {
      const { service, prisma } = makeService();
      prisma.user.findFirst.mockResolvedValue({
        id: "abcdef12-0000-0000-0000-000000000000",
        firstName: "Victim",
        lastName: "User",
        accountStatus: AccountStatus.ACTIVE,
      });
      prisma.meeting.findFirst.mockResolvedValue(null);

      await expect(
        service.joinPersonalRoom("personal-victim-abcdef", "attacker-id"),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.meeting.create).not.toHaveBeenCalled();
    });

    it("blocks declined participant and cancelled meeting from getting LiveKit token", async () => {
      const { service, prisma } = makeService();
      prisma.meeting.findUnique.mockResolvedValueOnce({
        id: "m1",
        hostId: "host-1",
        status: "cancelled",
        participants: [{ userId: "p1", status: "accepted" }],
      });
      await expect(service.getLivekitToken("m1", "p1")).rejects.toThrow(
        BadRequestException,
      );

      prisma.meeting.findUnique.mockResolvedValueOnce({
        id: "m1",
        hostId: "host-1",
        status: "scheduled",
        participants: [{ userId: "p1", status: "declined" }],
      });
      await expect(service.getLivekitToken("m1", "p1")).rejects.toThrow(
        ForbiddenException,
      );
    });

    it("issues LiveKit token with user.id identity and host-only roomAdmin", async () => {
      const { service, prisma } = makeService();
      const baseMeeting = {
        id: "m1",
        hostId: "host-uuid",
        status: "in_progress",
        participants: [{ userId: "part-uuid", status: "accepted" }],
      };

      prisma.meeting.findUnique.mockResolvedValue(baseMeeting);
      prisma.user.findUnique
        .mockResolvedValueOnce({
          id: "host-uuid",
          firstName: "Host",
          lastName: "User",
        })
        .mockResolvedValueOnce({
          id: "part-uuid",
          firstName: "Part",
          lastName: "User",
        });

      const hostRes = await service.getLivekitToken("m1", "host-uuid");
      const partRes = await service.getLivekitToken("m1", "part-uuid");

      const decode = (jwt: string) =>
        JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString("utf8"));

      const hostClaims = decode(hostRes.token);
      const partClaims = decode(partRes.token);

      expect(hostClaims.sub).toBe("host-uuid");
      expect(hostClaims.video.roomAdmin).toBe(true);
      expect(partClaims.sub).toBe("part-uuid");
      expect(partClaims.video.roomAdmin).toBe(false);
    });
  });

  // ─────────────────────────────────────────────
  // MeetingsGateway Auth & Event Authorization
  // ─────────────────────────────────────────────
  describe("MeetingsGateway", () => {
    const makeGateway = () => {
      const jwt: any = { verifyAsync: jest.fn() };
      const prisma: any = {
        user: { findUnique: jest.fn() },
        meeting: { findUnique: jest.fn() },
        meetingParticipant: { upsert: jest.fn(), findMany: jest.fn(), updateMany: jest.fn() },
        meetingMessage: { create: jest.fn() },
        meetingReaction: { create: jest.fn() },
      };
      const gateway = new MeetingsGateway(jwt, prisma);
      gateway.server = { to: jest.fn().mockReturnValue({ emit: jest.fn() }) } as any;
      return { gateway, jwt, prisma };
    };

    it("disconnects unauthenticated socket handshake (no cookie/token)", async () => {
      const { gateway } = makeGateway();
      const client: any = {
        handshake: { headers: {}, auth: {} },
        emit: jest.fn(),
        disconnect: jest.fn(),
      };
      await gateway.handleConnection(client);
      expect(client.emit).toHaveBeenCalledWith(
        "error",
        expect.objectContaining({ code: "UNAUTHORIZED" }),
      );
      expect(client.disconnect).toHaveBeenCalledWith(true);
    });

    it("authenticates socket handshake from HttpOnly access_token cookie and blocks suspended user", async () => {
      const { gateway, jwt, prisma } = makeGateway();
      jwt.verifyAsync.mockResolvedValue({ sub: "u1" });
      prisma.user.findUnique.mockResolvedValue({
        id: "u1",
        accountStatus: AccountStatus.SUSPENDED,
      });
      const client: any = {
        handshake: { headers: { cookie: "access_token=jwt123" }, auth: {} },
        emit: jest.fn(),
        disconnect: jest.fn(),
      };
      await gateway.handleConnection(client);
      expect(client.emit).toHaveBeenCalledWith(
        "error",
        expect.objectContaining({ code: "UNAUTHORIZED" }),
      );
      expect(client.disconnect).toHaveBeenCalledWith(true);
      expect(client.userId).toBeUndefined();
    });

    it("rejects non-allowlisted emoji and non-member join-meeting", async () => {
      const { gateway, prisma } = makeGateway();
      const client: any = {
        id: "sock-1",
        userId: "u1",
        meetingId: "11111111-1111-4111-8111-111111111111",
        emit: jest.fn(),
        join: jest.fn(),
        leave: jest.fn(),
        to: jest.fn().mockReturnValue({ emit: jest.fn() }),
      };

      await gateway.handleSendReaction(client, { emoji: "<script>" });
      expect(client.emit).toHaveBeenCalledWith("error", {
        code: "VALIDATION_ERROR",
        event: "meeting:reaction:send",
        message: "Unsupported reaction emoji",
      });

      prisma.meeting.findUnique.mockResolvedValue({
        id: "11111111-1111-4111-8111-111111111111",
        hostId: "other-host",
        status: "in_progress",
        participants: [],
      });
      await gateway.handleJoinMeeting(client, {
        meetingId: "11111111-1111-4111-8111-111111111111",
      });
      expect(client.join).not.toHaveBeenCalled();
    });
  });

  // ─────────────────────────────────────────────
  // Messages Cross-Workspace & IDOR Protections
  // ─────────────────────────────────────────────
  describe("MessagesService", () => {
    const makeService = () => {
      const prisma: any = {
        user: { count: jest.fn() },
        workspaceMember: { findFirst: jest.fn(), count: jest.fn() },
        conversation: {
          findUnique: jest.fn(),
          findMany: jest.fn(),
          create: jest.fn(),
        },
        conversationParticipant: { findFirst: jest.fn(), upsert: jest.fn() },
        message: { findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn(), update: jest.fn() },
      };
      return { service: new MessagesService(prisma), prisma };
    };

    it("blocks creating a channel with non-workspace participants", async () => {
      const { service, prisma } = makeService();
      prisma.user.count.mockResolvedValue(1);
      prisma.workspaceMember.findFirst.mockResolvedValue({ id: "m1" }); // creator is member
      prisma.workspaceMember.count.mockResolvedValue(0); // target user is NOT member

      await expect(
        service.createConversation("creator", {
          type: "channel",
          workspaceId: "ws-1",
          name: "general",
          participantIds: ["outsider"],
        } as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it("blocks non-participant from reading conversation", async () => {
      const { service, prisma } = makeService();
      prisma.conversation.findUnique.mockResolvedValue({
        id: "c1",
        participants: [{ userId: "other-user" }],
      });

      await expect(service.getConversation("intruder", "c1")).rejects.toThrow(
        ForbiddenException,
      );
    });

    it("blocks cross-conversation pagination cursor (IDOR)", async () => {
      const { service, prisma } = makeService();
      prisma.conversation.findUnique.mockResolvedValue({
        id: "c1",
        participants: [{ userId: "u1" }],
      });
      prisma.message.findUnique.mockResolvedValue({
        id: "msg-other",
        conversationId: "c-OTHER",
        createdAt: new Date(),
      });

      await expect(
        service.getMessages("u1", "c1", 50, "msg-other"),
      ).rejects.toThrow(BadRequestException);
    });

    it("blocks deleting another user's message", async () => {
      const { service, prisma } = makeService();
      prisma.message.findUnique.mockResolvedValue({
        id: "msg-1",
        senderId: "author",
        conversationId: "c1",
      });

      await expect(service.deleteMessage("attacker", "msg-1")).rejects.toThrow(
        ForbiddenException,
      );
    });

    it("blocks admin from altering another user's mute/pin/read settings", async () => {
      const { service, prisma } = makeService();
      prisma.conversation.findUnique.mockResolvedValue({
        id: "c1",
        type: "channel",
        createdById: "owner",
        participants: [{ userId: "admin", role: "admin" }],
      });

      await expect(
        service.updateParticipant("admin", "c1", "other-user", {
          isMuted: true,
        } as any),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─────────────────────────────────────────────
  // Notifications Ownership
  // ─────────────────────────────────────────────
  describe("NotificationsService", () => {
    it("throws NotFoundException when deleting another user's notification", async () => {
      const prisma: any = {
        notification: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
      };
      const service = new NotificationsService(prisma);

      await expect(service.remove("attacker", "notif-victim")).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
