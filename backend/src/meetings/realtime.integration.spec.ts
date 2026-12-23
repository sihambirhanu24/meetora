import {
  BadRequestException,
  ForbiddenException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { AccountStatus } from "@prisma/client";
import { TokenVerifier } from "livekit-server-sdk";
import { MeetingsGateway } from "./meetings.gateway";
import { MeetingsService } from "./meetings.service";
import { WsRateLimiter } from "./ws-rate-limiter";

const MEETING_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_MEETING_ID = "22222222-2222-4222-8222-222222222222";
const LK_API_KEY = "APImeetoratestkey";
const LK_API_SECRET = "super-long-livekit-test-secret-key-9876543210";

function makeMockSocket(overrides: Record<string, any> = {}) {
  const emitted: Array<{ event: string; payload: any }> = [];
  const roomEmitted: Array<{ room: string; event: string; payload: any }> = [];
  const joinedRooms = new Set<string>();

  const socket: any = {
    id: overrides.id ?? "sock-1",
    userId: overrides.userId,
    meetingId: overrides.meetingId,
    handshake: overrides.handshake ?? { headers: {}, auth: {} },
    emit: jest.fn((event: string, payload: any) => {
      emitted.push({ event, payload });
    }),
    join: jest.fn((room: string) => joinedRooms.add(room)),
    leave: jest.fn((room: string) => joinedRooms.delete(room)),
    disconnect: jest.fn(),
    to: jest.fn((room: string) => ({
      emit: (event: string, payload: any) => {
        roomEmitted.push({ room, event, payload });
      },
    })),
    _emitted: emitted,
    _roomEmitted: roomEmitted,
    _joinedRooms: joinedRooms,
  };
  return socket;
}

describe("Real-Time Infrastructure Integration", () => {
  // ─────────────────────────────────────────────
  // PART A — Socket.IO MeetingsGateway
  // ─────────────────────────────────────────────
  describe("PART A — Socket.IO MeetingsGateway & Rate Limiter", () => {
    const setupGateway = () => {
      const serverEmitted: Array<{ room: string; event: string; payload: any }> =
        [];
      const jwtService: any = { verifyAsync: jest.fn() };
      const prisma: any = {
        user: { findUnique: jest.fn() },
        meeting: { findUnique: jest.fn() },
        meetingParticipant: {
          upsert: jest.fn(),
          findMany: jest.fn(),
          updateMany: jest.fn(),
        },
        meetingMessage: { create: jest.fn() },
        meetingReaction: { create: jest.fn() },
      };

      const gateway = new MeetingsGateway(jwtService, prisma);
      gateway.server = {
        to: jest.fn((room: string) => ({
          emit: (event: string, payload: any) => {
            serverEmitted.push({ room, event, payload });
          },
        })),
      } as any;

      return { gateway, jwtService, prisma, serverEmitted };
    };

    it("authenticates from HttpOnly access_token cookie and emits UNAUTHORIZED on expired token", async () => {
      const { gateway, jwtService, prisma } = setupGateway();

      // Valid cookie
      jwtService.verifyAsync.mockResolvedValueOnce({ sub: "user-1" });
      prisma.user.findUnique.mockResolvedValueOnce({
        id: "user-1",
        accountStatus: AccountStatus.ACTIVE,
      });
      const goodSock = makeMockSocket({
        handshake: {
          headers: { cookie: "other=1; access_token=valid.jwt.token" },
          auth: {},
        },
      });
      await gateway.handleConnection(goodSock);
      expect(goodSock.userId).toBe("user-1");
      expect(goodSock.disconnect).not.toHaveBeenCalled();

      // Expired / invalid token -> emits structured error so client refreshes & reconnects
      jwtService.verifyAsync.mockRejectedValueOnce(new Error("jwt expired"));
      const expiredSock = makeMockSocket({
        id: "sock-exp",
        handshake: {
          headers: { cookie: "access_token=expired.jwt" },
          auth: {},
        },
      });
      await gateway.handleConnection(expiredSock);
      expect(expiredSock.emit).toHaveBeenCalledWith(
        "error",
        expect.objectContaining({ code: "UNAUTHORIZED" }),
      );
      expect(expiredSock.disconnect).toHaveBeenCalledWith(true);
    });

    it("prevents unauthorized room subscription (non-member and cancelled meeting)", async () => {
      const { gateway, prisma } = setupGateway();

      prisma.user.findUnique.mockResolvedValue({
        id: "intruder",
        accountStatus: AccountStatus.ACTIVE,
      });
      prisma.meeting.findUnique.mockResolvedValueOnce({
        id: MEETING_ID,
        hostId: "host-1",
        status: "in_progress",
        participants: [],
      });

      const sock = makeMockSocket({ userId: "intruder" });
      await gateway.handleJoinMeeting(sock, { meetingId: MEETING_ID });
      expect(sock.join).not.toHaveBeenCalled();
      expect(sock.emit).toHaveBeenCalledWith(
        "error",
        expect.objectContaining({ code: "FORBIDDEN" }),
      );

      prisma.meeting.findUnique.mockResolvedValueOnce({
        id: MEETING_ID,
        hostId: "intruder",
        status: "cancelled",
        participants: [],
      });
      await gateway.handleJoinMeeting(sock, { meetingId: MEETING_ID });
      expect(sock.join).not.toHaveBeenCalled();
      expect(sock.emit).toHaveBeenCalledWith(
        "error",
        expect.objectContaining({ code: "FORBIDDEN" }),
      );
    });

    it("handles multi-tab presence cleanly (no false leftAt until last tab disconnects)", async () => {
      const { gateway, prisma } = setupGateway();

      prisma.user.findUnique.mockResolvedValue({
        id: "u1",
        accountStatus: AccountStatus.ACTIVE,
      });
      prisma.meeting.findUnique.mockResolvedValue({
        id: MEETING_ID,
        hostId: "u1",
        status: "in_progress",
        participants: [],
      });
      prisma.meetingParticipant.upsert.mockResolvedValue({
        userId: "u1",
        role: "participant",
        isMuted: true,
        isCameraOff: true,
        isHandRaised: false,
        user: {
          id: "u1",
          firstName: "Ada",
          lastName: "Lovelace",
          profileImage: null,
        },
      });
      prisma.meetingParticipant.findMany.mockResolvedValue([]);
      prisma.meetingParticipant.updateMany.mockResolvedValue({ count: 1 });

      const tab1 = makeMockSocket({ id: "tab-1", userId: "u1" });
      const tab2 = makeMockSocket({ id: "tab-2", userId: "u1" });

      await gateway.handleJoinMeeting(tab1, { meetingId: MEETING_ID });
      expect(gateway.getActiveUserCount(MEETING_ID)).toBe(1);
      expect(
        tab1._roomEmitted.some((e: any) => e.event === "meeting:user-joined"),
      ).toBe(true);

      // Second tab joins -> still 1 unique user, NO duplicate user-joined event
      await gateway.handleJoinMeeting(tab2, { meetingId: MEETING_ID });
      expect(gateway.getActiveUserCount(MEETING_ID)).toBe(1);
      expect(
        tab2._roomEmitted.some((e: any) => e.event === "meeting:user-joined"),
      ).toBe(false);

      // First tab closes -> tab2 still online -> NO leftAt written, NO user-left broadcast
      await gateway.handleDisconnect(tab1);
      expect(gateway.getActiveUserCount(MEETING_ID)).toBe(1);
      expect(prisma.meetingParticipant.updateMany).not.toHaveBeenCalled();

      // Second tab closes -> user fully leaves -> leftAt written + meeting:user-left emitted
      await gateway.handleDisconnect(tab2);
      expect(gateway.getActiveUserCount(MEETING_ID)).toBe(0);
      expect(prisma.meetingParticipant.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { meetingId: MEETING_ID, userId: "u1" },
          data: { leftAt: expect.any(Date) },
        }),
      );
      expect(
        tab2._roomEmitted.some((e: any) => e.event === "meeting:user-left"),
      ).toBe(true);
    });

    it("delivers persisted chat messages with clientTempId echo and blocks cross-meeting spoofing", async () => {
      const { gateway, prisma, serverEmitted } = setupGateway();
      const sock = makeMockSocket({
        userId: "u1",
        meetingId: MEETING_ID,
      });

      // Cross-meeting spoof blocked
      await gateway.handleSendMessage(sock, {
        meetingId: OTHER_MEETING_ID,
        message: "hijack",
      });
      expect(prisma.meetingMessage.create).not.toHaveBeenCalled();
      expect(sock.emit).toHaveBeenCalledWith(
        "error",
        expect.objectContaining({ code: "FORBIDDEN" }),
      );

      // Authorized send persists and echoes clientTempId
      prisma.user.findUnique.mockResolvedValue({
        id: "u1",
        accountStatus: AccountStatus.ACTIVE,
      });
      prisma.meeting.findUnique.mockResolvedValue({
        id: MEETING_ID,
        hostId: "u1",
        status: "in_progress",
        participants: [],
      });
      prisma.meetingMessage.create.mockResolvedValue({
        id: "db-msg-1",
        meetingId: MEETING_ID,
        userId: "u1",
        message: "Hello team!",
        createdAt: new Date("2026-12-19T12:00:00Z"),
        user: { id: "u1", firstName: "Ada", lastName: "L", profileImage: null },
      });

      await gateway.handleSendMessage(sock, {
        meetingId: MEETING_ID,
        clientTempId: "temp-42",
        message: "  Hello team!  ",
      });

      const canonical = serverEmitted.find(
        (e) => e.event === "meeting:message:new",
      );
      expect(canonical).toBeDefined();
      expect(canonical!.room).toBe(MEETING_ID);
      expect(canonical!.payload).toMatchObject({
        id: "db-msg-1",
        clientTempId: "temp-42",
        message: "Hello team!",
      });
    });

    it("enforces per-socket sliding-window rate limiting and cleans up on disconnect", async () => {
      const { gateway, prisma } = setupGateway();
      const sock = makeMockSocket({
        id: "spammer",
        userId: "u1",
        meetingId: MEETING_ID,
      });
      prisma.user.findUnique.mockResolvedValue({
        id: "u1",
        accountStatus: AccountStatus.ACTIVE,
        firstName: "S",
        lastName: "P",
      });
      prisma.meeting.findUnique.mockResolvedValue({
        id: MEETING_ID,
        hostId: "u1",
        status: "in_progress",
        participants: [],
      });
      prisma.meetingReaction.create.mockResolvedValue({
        id: "r1",
        createdAt: new Date(),
      });

      // Reaction limit is 10 per 5s -> 11th must trigger RATE_LIMITED
      for (let i = 0; i < 11; i++) {
        await gateway.handleSendReaction(sock, { emoji: "👍" });
      }
      expect(sock.emit).toHaveBeenCalledWith(
        "error",
        expect.objectContaining({ code: "RATE_LIMITED" }),
      );

      // Direct limiter unit check for cleanup
      const limiter = new WsRateLimiter();
      limiter.consume("sock-x:msg", { limit: 1, windowMs: 1000 });
      expect(limiter.size).toBe(1);
      limiter.clearPrefix("sock-x:");
      expect(limiter.size).toBe(0);
    });
  });

  // ─────────────────────────────────────────────
  // PART B — LiveKit Token Signing, Verification & REST Catch-Up
  // ─────────────────────────────────────────────
  describe("PART B — LiveKit Tokens & REST Catch-Up", () => {
    const setupMeetingsService = (envOverrides: Record<string, string | undefined> = {}) => {
      const prisma: any = {
        meeting: { findUnique: jest.fn() },
        user: { findUnique: jest.fn() },
        meetingMessage: { findMany: jest.fn() },
      };
      const env: Record<string, string | undefined> = {
        LIVEKIT_API_KEY: LK_API_KEY,
        LIVEKIT_API_SECRET: LK_API_SECRET,
        LIVEKIT_URL: "wss://meetora.livekit.cloud",
        LIVEKIT_TOKEN_TTL: "1h",
        NODE_ENV: "production",
        ...envOverrides,
      };
      const config: any = {
        get: jest.fn((k: string, def?: any) => (k in env ? env[k] : def)),
      };
      return {
        service: new MeetingsService(prisma, {} as any, {} as any, config),
        prisma,
      };
    };

    it("signs verifiable LiveKit JWT with explicit A/V + screen-share grants, opaque user.id, and role separation", async () => {
      const { service, prisma } = setupMeetingsService();
      prisma.meeting.findUnique.mockResolvedValue({
        id: MEETING_ID,
        hostId: "host-uuid",
        status: "in_progress",
        participants: [{ userId: "part-uuid", status: "accepted" }],
      });
      prisma.user.findUnique
        .mockResolvedValueOnce({
          id: "host-uuid",
          firstName: "Host",
          lastName: "One",
          accountStatus: AccountStatus.ACTIVE,
        })
        .mockResolvedValueOnce({
          id: "part-uuid",
          firstName: "Guest",
          lastName: "Two",
          accountStatus: AccountStatus.ACTIVE,
        });

      const hostRes = await service.getLivekitToken(MEETING_ID, "host-uuid");
      const partRes = await service.getLivekitToken(MEETING_ID, "part-uuid");

      // Never expose API key/secret in response
      expect(hostRes).not.toHaveProperty("apiKey");
      expect(hostRes).not.toHaveProperty("apiSecret");
      expect(hostRes.role).toBe("host");
      expect(partRes.role).toBe("participant");
      expect(hostRes.expiresIn).toBe("1h");

      // Cryptographically verify token signature using LiveKit's real TokenVerifier
      const verifier = new TokenVerifier(LK_API_KEY, LK_API_SECRET);
      const hostClaims = await verifier.verify(hostRes.token);
      const partClaims = await verifier.verify(partRes.token);

      expect(hostClaims.sub).toBe("host-uuid");
      expect(hostClaims.video?.room).toBe(MEETING_ID);
      expect(hostClaims.video?.roomAdmin).toBe(true);
      expect(hostClaims.video?.roomCreate).toBe(true);
      expect(hostClaims.video?.canPublish).toBe(true);
      expect(hostClaims.video?.canSubscribe).toBe(true);
      expect(hostClaims.video?.canPublishData).toBe(true);
      expect(hostClaims.video?.canPublishSources).toEqual(
        expect.arrayContaining([
          "camera",
          "microphone",
          "screen_share",
          "screen_share_audio",
        ]),
      );
      const rawPayload = JSON.parse(
        Buffer.from(hostRes.token.split(".")[1], "base64url").toString("utf8"),
      );
      expect(rawPayload.exp - rawPayload.nbf).toBe(3600);

      expect(partClaims.sub).toBe("part-uuid");
      expect(partClaims.video?.roomAdmin).toBe(false);
      expect(partClaims.video?.roomCreate).toBe(false);

      // Wrong secret MUST reject signature
      const badVerifier = new TokenVerifier(LK_API_KEY, "wrong-secret-00000000000000000000000");
      await expect(badVerifier.verify(hostRes.token)).rejects.toThrow();
    });

    it("rejects unauthorized, declined, suspended users and insecure production ws:// URL", async () => {
      const { service, prisma } = setupMeetingsService();
      prisma.meeting.findUnique.mockResolvedValue({
        id: MEETING_ID,
        hostId: "host-uuid",
        status: "in_progress",
        participants: [{ userId: "part-uuid", status: "accepted" }],
      });

      // Outsider
      await expect(
        service.getLivekitToken(MEETING_ID, "outsider"),
      ).rejects.toThrow(ForbiddenException);

      // Suspended user
      prisma.user.findUnique.mockResolvedValueOnce({
        id: "part-uuid",
        firstName: "S",
        lastName: "U",
        accountStatus: AccountStatus.SUSPENDED,
      });
      await expect(
        service.getLivekitToken(MEETING_ID, "part-uuid"),
      ).rejects.toThrow(ForbiddenException);

      // Production ws:// rejected with 503
      const insecure = setupMeetingsService({
        LIVEKIT_URL: "ws://insecure.livekit.local",
        NODE_ENV: "production",
      });
      insecure.prisma.meeting.findUnique.mockResolvedValue({
        id: MEETING_ID,
        hostId: "host-uuid",
        status: "in_progress",
        participants: [],
      });
      insecure.prisma.user.findUnique.mockResolvedValue({
        id: "host-uuid",
        firstName: "H",
        lastName: "O",
        accountStatus: AccountStatus.ACTIVE,
      });
      await expect(
        insecure.service.getLivekitToken(MEETING_ID, "host-uuid"),
      ).rejects.toThrow(ServiceUnavailableException);
    });

    it("supports REST message catch-up (?after=) after Socket.IO reconnect", async () => {
      const { service, prisma } = setupMeetingsService();
      prisma.meeting.findUnique.mockResolvedValue({
        id: MEETING_ID,
        hostId: "u1",
        participants: [],
      });
      prisma.meetingMessage.findMany.mockResolvedValue([]);

      await service.getMessages(MEETING_ID, "u1", "2026-12-19T12:00:00.000Z");
      expect(prisma.meetingMessage.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            meetingId: MEETING_ID,
            createdAt: { gt: new Date("2026-12-19T12:00:00.000Z") },
          },
          take: 200,
        }),
      );

      await expect(
        service.getMessages(MEETING_ID, "u1", "not-a-date"),
      ).rejects.toThrow(BadRequestException);
    });

    it("enforces host-only endMeeting, muteParticipant, updatePermissions, and strips screen_share grant when disabled", async () => {
      const prisma: any = {
        meeting: { findUnique: jest.fn(), update: jest.fn() },
        meetingParticipant: { findFirst: jest.fn(), update: jest.fn(), delete: jest.fn() },
        user: { findUnique: jest.fn() },
        meetingMessage: { findMany: jest.fn() },
      };
      const config: any = {
        get: jest.fn((k: string, def?: any) => {
          const map: Record<string, string> = {
            LIVEKIT_API_KEY: "",
            LIVEKIT_API_SECRET: "",
            LIVEKIT_URL: "",
          };
          return k in map ? map[k] : def;
        }),
      };
      const gatewayMock: any = {
        getPermissions: jest.fn().mockReturnValue({
          allowScreenShare: false,
          allowChat: false,
          allowUnmute: false,
        }),
        updatePermissions: jest.fn().mockReturnValue({
          allowScreenShare: false,
          allowChat: true,
          allowUnmute: true,
        }),
        emitMeetingEnded: jest.fn(),
        emitForceMute: jest.fn(),
        emitParticipantRemoved: jest.fn(),
      };
      const service = new MeetingsService(
        prisma,
        {} as any,
        {} as any,
        config,
        gatewayMock,
      );

      prisma.meeting.findUnique.mockResolvedValue({
        id: MEETING_ID,
        hostId: "host-uuid",
        status: "in_progress",
        participants: [{ id: "mp-1", userId: "part-uuid", status: "accepted" }],
      });

      // Non-host blocked from all moderation actions
      await expect(service.endMeeting(MEETING_ID, "part-uuid")).rejects.toThrow(
        ForbiddenException,
      );
      await expect(
        service.muteParticipant(MEETING_ID, "part-uuid", "host-uuid"),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        service.updatePermissions(MEETING_ID, "part-uuid", {
          allowScreenShare: true,
        }),
      ).rejects.toThrow(ForbiddenException);

      // Host mute self rejected
      await expect(
        service.muteParticipant(MEETING_ID, "host-uuid", "host-uuid"),
      ).rejects.toThrow(BadRequestException);

      // Host mute participant succeeds & emits force-mute
      prisma.meetingParticipant.findFirst.mockResolvedValue({
        id: "mp-1",
        meetingId: MEETING_ID,
        userId: "part-uuid",
      });
      prisma.meetingParticipant.update.mockResolvedValue({ isMuted: true });
      const muted = await service.muteParticipant(
        MEETING_ID,
        "host-uuid",
        "part-uuid",
      );
      expect(muted.isMuted).toBe(true);
      expect(gatewayMock.emitForceMute).toHaveBeenCalledWith(
        MEETING_ID,
        "part-uuid",
        "host-uuid",
      );

      // Host updatePermissions succeeds
      const perms = await service.updatePermissions(MEETING_ID, "host-uuid", {
        allowScreenShare: false,
      });
      expect(perms.allowScreenShare).toBe(false);
      expect(gatewayMock.updatePermissions).toHaveBeenCalled();

      // Host endMeeting marks completed & broadcasts meeting:ended
      prisma.meeting.update.mockResolvedValue({
        id: MEETING_ID,
        status: "completed",
      });
      const ended = await service.endMeeting(MEETING_ID, "host-uuid");
      expect(ended.status).toBe("completed");
      expect(gatewayMock.emitMeetingEnded).toHaveBeenCalledWith(
        MEETING_ID,
        "host-uuid",
      );

      // Token minting omits screen_share for non-hosts when allowScreenShare is false
      const lkConfig: any = {
        get: jest.fn((k: string, def?: any) => {
          const map: Record<string, string> = {
            LIVEKIT_API_KEY: LK_API_KEY,
            LIVEKIT_API_SECRET: LK_API_SECRET,
            LIVEKIT_URL: "wss://meetora.livekit.cloud",
            LIVEKIT_TOKEN_TTL: "1h",
            NODE_ENV: "production",
          };
          return k in map ? map[k] : def;
        }),
      };
      const lkService = new MeetingsService(
        prisma,
        {} as any,
        {} as any,
        lkConfig,
        gatewayMock,
      );
      prisma.user.findUnique.mockResolvedValue({
        id: "part-uuid",
        firstName: "Part",
        lastName: "One",
        accountStatus: AccountStatus.ACTIVE,
      });
      const restrictedToken = await lkService.getLivekitToken(
        MEETING_ID,
        "part-uuid",
      );
      const verifier = new TokenVerifier(LK_API_KEY, LK_API_SECRET);
      const claims = await verifier.verify(restrictedToken.token);
      expect(claims.video?.canPublishSources).toEqual(["camera", "microphone"]);
    });
  });
});
