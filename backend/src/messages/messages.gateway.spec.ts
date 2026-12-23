import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { AccountStatus } from "@prisma/client";
import { MessagesGateway, conversationRoom, userRoom } from "./messages.gateway";
import { MessagesService } from "./messages.service";
import { AttachmentStorageService } from "./attachment-storage.service";
import { validateAttachmentUpload } from "./attachment-validator";

const CONV_ID = "11111111-1111-4111-8111-111111111111";
const MSG_ID = "22222222-2222-4222-8222-222222222222";
const ALICE_ID = "33333333-3333-4333-8333-333333333333";
const BOB_ID = "44444444-4444-4444-8444-444444444444";
const CAROL_ID = "55555555-5555-4555-8555-555555555555";
const OUTSIDER_ID = "66666666-6666-4666-8666-666666666666";

function createMockSocket(id: string, cookie?: string) {
  const joined = new Set<string>();
  const roomEmits: Array<{ room: string; event: string; payload: any }> = [];
  const sock: any = {
    id,
    handshake: { headers: cookie ? { cookie } : {}, auth: {} },
    emit: jest.fn(),
    disconnect: jest.fn(),
    join: jest.fn(async (room: string) => {
      joined.add(room);
    }),
    leave: jest.fn(async (room: string) => {
      joined.delete(room);
    }),
    to: jest.fn((room: string) => ({
      emit: (event: string, payload: any) => {
        roomEmits.push({ room, event, payload });
      },
    })),
    _joined: joined,
    _roomEmits: roomEmits,
  };
  return sock;
}

describe("Meetora Messaging — Multi-User Real-Time & Persistence", () => {
  const createHarness = () => {
    const serverEmits: Array<{ room: string; event: string; payload: any }> = [];
    const prisma: any = {
      user: { findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn() },
      conversation: { findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn() },
      conversationParticipant: { findFirst: jest.fn(), update: jest.fn() },
      message: { create: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(), update: jest.fn(), count: jest.fn() },
      workspaceMember: { findFirst: jest.fn(), count: jest.fn() },
    };
    const jwtService: any = {
      verifyAsync: jest.fn(),
    };

    const gateway = new MessagesGateway(jwtService, prisma);
    gateway.server = {
      to: jest.fn((room: string) => ({
        emit: (event: string, payload: any) => {
          serverEmits.push({ room, event, payload });
        },
      })),
    } as any;

    const service = new MessagesService(prisma, gateway);
    return { gateway, service, prisma, jwtService, serverEmits };
  };

  it("authenticates socket via HttpOnly cookie, joins user room, and rejects missing/expired tokens", async () => {
    const { gateway, prisma, jwtService } = createHarness();

    // Missing token
    const noTokenSock = createMockSocket("s1");
    await gateway.handleConnection(noTokenSock);
    expect(noTokenSock.emit).toHaveBeenCalledWith(
      "error",
      expect.objectContaining({ code: "UNAUTHORIZED" }),
    );
    expect(noTokenSock.disconnect).toHaveBeenCalledWith(true);

    // Expired token
    jwtService.verifyAsync.mockRejectedValueOnce(new Error("jwt expired"));
    const expiredSock = createMockSocket("s2", "access_token=expired");
    await gateway.handleConnection(expiredSock);
    expect(expiredSock.disconnect).toHaveBeenCalledWith(true);

    // Valid token -> joins personal room
    jwtService.verifyAsync.mockResolvedValueOnce({ sub: ALICE_ID });
    prisma.user.findUnique.mockResolvedValueOnce({
      id: ALICE_ID,
      firstName: "Alice",
      lastName: "One",
      accountStatus: AccountStatus.ACTIVE,
    });
    const aliceSock = createMockSocket("s3", "access_token=valid-jwt");
    await gateway.handleConnection(aliceSock);
    expect(aliceSock.userId).toBe(ALICE_ID);
    expect(aliceSock._joined.has(userRoom(ALICE_ID))).toBe(true);
    expect(aliceSock.disconnect).not.toHaveBeenCalled();
  });

  it("blocks unauthorized users from joining rooms, typing, or marking messages read", async () => {
    const { gateway, prisma } = createHarness();
    const outsiderSock = createMockSocket("s-out");
    outsiderSock.userId = OUTSIDER_ID;
    outsiderSock.displayName = "Outsider";

    prisma.conversationParticipant.findFirst.mockResolvedValue(null);

    await gateway.handleJoinConversation(outsiderSock, { conversationId: CONV_ID });
    expect(outsiderSock._joined.has(conversationRoom(CONV_ID))).toBe(false);
    expect(outsiderSock.emit).toHaveBeenCalledWith(
      "error",
      expect.objectContaining({ code: "FORBIDDEN", event: "conversation:join" }),
    );

    await gateway.handleTyping(outsiderSock, { conversationId: CONV_ID, isTyping: true });
    expect(outsiderSock._roomEmits).toHaveLength(0);

    await gateway.handleMarkRead(outsiderSock, { conversationId: CONV_ID });
    expect(prisma.conversationParticipant.update).not.toHaveBeenCalled();
  });

  it("delivers two-user direct messages and group messages (3 users) with clientTempId echo & unread fanout", async () => {
    const { service, prisma, serverEmits } = createHarness();
    const createdAt = new Date("2026-12-19T18:00:00.000Z");

    prisma.conversation.findUnique.mockResolvedValue({
      id: CONV_ID,
      type: "group",
      participants: [
        { userId: ALICE_ID, leftAt: null },
        { userId: BOB_ID, leftAt: null },
        { userId: CAROL_ID, leftAt: null },
      ],
    });
    prisma.message.create.mockResolvedValue({
      id: MSG_ID,
      conversationId: CONV_ID,
      senderId: ALICE_ID,
      content: "Hello team!",
      type: "text",
      createdAt,
      sender: { id: ALICE_ID, firstName: "Alice", lastName: "One" },
    });
    prisma.conversation.update.mockResolvedValue({});

    const saved = await service.sendMessage(ALICE_ID, CONV_ID, {
      content: "  Hello team!  ",
      clientTempId: "temp-123",
    });

    expect(saved.content).toBe("Hello team!");
    expect(prisma.message.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ content: "Hello team!" }),
      }),
    );

    // Delivered to conversation room WITH clientTempId for optimistic dedup
    const convEvent = serverEmits.find(
      (e) => e.room === conversationRoom(CONV_ID) && e.event === "message:new",
    );
    expect(convEvent).toBeDefined();
    expect(convEvent?.payload.clientTempId).toBe("temp-123");

    // Unread/preview update fanned out to ALL 3 participants' personal rooms
    for (const uid of [ALICE_ID, BOB_ID, CAROL_ID]) {
      expect(
        serverEmits.some(
          (e) => e.room === userRoom(uid) && e.event === "conversation:updated",
        ),
      ).toBe(true);
    }
  });

  it("broadcasts typing indicators only to peers and enforces typing rate limits", async () => {
    const { gateway, prisma } = createHarness();
    const aliceSock = createMockSocket("s-alice");
    aliceSock.userId = ALICE_ID;
    aliceSock.displayName = "Alice One";

    prisma.conversationParticipant.findFirst.mockResolvedValue({
      id: "cp-1",
      conversationId: CONV_ID,
      userId: ALICE_ID,
      leftAt: null,
    });

    await gateway.handleTyping(aliceSock, { conversationId: CONV_ID, isTyping: true });
    expect(aliceSock._roomEmits).toEqual([
      expect.objectContaining({
        room: conversationRoom(CONV_ID),
        event: "message:typing",
        payload: expect.objectContaining({ userId: ALICE_ID, isTyping: true }),
      }),
    ]);

    // Exhaust 20/10s typing limit
    for (let i = 0; i < 22; i++) {
      await gateway.handleTyping(aliceSock, { conversationId: CONV_ID, isTyping: true });
    }
    expect(aliceSock.emit).toHaveBeenCalledWith(
      "error",
      expect.objectContaining({ code: "RATE_LIMITED", event: "message:typing" }),
    );
  });

  it("persists read receipts and broadcasts message:read to room and user tabs", async () => {
    const { service, prisma, serverEmits } = createHarness();
    prisma.conversation.findUnique.mockResolvedValue({
      id: CONV_ID,
      participants: [{ userId: BOB_ID, leftAt: null }],
    });
    prisma.conversationParticipant.findFirst.mockResolvedValue({
      id: "cp-bob",
      conversationId: CONV_ID,
      userId: BOB_ID,
    });
    prisma.conversationParticipant.update.mockResolvedValue({});

    const res = await service.markAsRead(BOB_ID, CONV_ID);
    expect(res.conversationId).toBe(CONV_ID);
    expect(res.userId).toBe(BOB_ID);
    expect(typeof res.lastReadAt).toBe("string");

    expect(
      serverEmits.some(
        (e) => e.room === conversationRoom(CONV_ID) && e.event === "message:read",
      ),
    ).toBe(true);
    expect(
      serverEmits.some(
        (e) => e.room === userRoom(BOB_ID) && e.event === "message:read",
      ),
    ).toBe(true);
  });

  it("allows only message sender to delete and broadcasts message:deleted", async () => {
    const { service, prisma, serverEmits } = createHarness();
    prisma.message.findUnique.mockResolvedValue({
      id: MSG_ID,
      conversationId: CONV_ID,
      senderId: ALICE_ID,
      conversation: { id: CONV_ID },
    });
    prisma.conversation.findUnique.mockResolvedValue({
      id: CONV_ID,
      participants: [
        { userId: ALICE_ID, leftAt: null },
        { userId: BOB_ID, leftAt: null },
      ],
    });
    prisma.message.update.mockResolvedValue({});

    await expect(service.deleteMessage(BOB_ID, MSG_ID)).rejects.toThrow(
      ForbiddenException,
    );

    const res = await service.deleteMessage(ALICE_ID, MSG_ID);
    expect(res.messageId).toBe(MSG_ID);
    expect(
      serverEmits.some(
        (e) =>
          e.room === conversationRoom(CONV_ID) &&
          e.event === "message:deleted" &&
          e.payload.messageId === MSG_ID,
      ),
    ).toBe(true);
  });

  it("supports REST ?after= reconnection catch-up and rejects invalid cursors", async () => {
    const { service, prisma } = createHarness();
    prisma.conversation.findUnique.mockResolvedValue({
      id: CONV_ID,
      participants: [{ userId: ALICE_ID, leftAt: null }],
    });
    prisma.message.findMany.mockResolvedValue([]);

    await service.getMessages(
      ALICE_ID,
      CONV_ID,
      50,
      undefined,
      "2026-12-19T18:00:00.000Z",
    );
    expect(prisma.message.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          conversationId: CONV_ID,
          isDeleted: false,
          createdAt: { gt: new Date("2026-12-19T18:00:00.000Z") },
        }),
        orderBy: { createdAt: "asc" },
      }),
    );

    await expect(
      service.getMessages(ALICE_ID, CONV_ID, 50, undefined, "invalid-date"),
    ).rejects.toThrow(BadRequestException);
  });

  it("tracks multi-tab online presence accurately across connect and disconnect", async () => {
    const { gateway, prisma, jwtService } = createHarness();
    gateway.server.emit = jest.fn();

    jwtService.verifyAsync.mockResolvedValue({ sub: ALICE_ID });
    prisma.user.findUnique.mockResolvedValue({
      id: ALICE_ID,
      firstName: "Alice",
      lastName: "One",
      accountStatus: AccountStatus.ACTIVE,
    });

    const tab1 = createMockSocket("tab-1", "access_token=ok");
    const tab2 = createMockSocket("tab-2", "access_token=ok");

    await gateway.handleConnection(tab1);
    expect(gateway.isUserOnline(ALICE_ID)).toBe(true);
    await gateway.handleConnection(tab2);
    expect(gateway.isUserOnline(ALICE_ID)).toBe(true);

    // Closing one tab must NOT mark Alice offline
    gateway.handleDisconnect(tab1);
    expect(gateway.isUserOnline(ALICE_ID)).toBe(true);

    // Closing last tab marks Alice offline
    gateway.handleDisconnect(tab2);
    expect(gateway.isUserOnline(ALICE_ID)).toBe(false);
  });

  it("discovers registered users with privacy-safe email masking and teammate enrichment", async () => {
    const { service, prisma, gateway } = createHarness();
    (prisma as any).workspaceMember.findMany = jest.fn().mockResolvedValue([
      { workspaceId: "ws-1", workspace: { id: "ws-1", name: "Core Team" } },
    ]);
    (prisma as any).workspaceInvitation = {
      findMany: jest.fn().mockResolvedValue([
        {
          id: "inv-1",
          email: "carol@example.com",
          workspaceId: "ws-1",
          inviterId: ALICE_ID,
          workspace: { name: "Core Team" },
        },
      ]),
    };
    prisma.conversation.findMany.mockResolvedValue([
      {
        id: CONV_ID,
        participants: [{ userId: ALICE_ID }, { userId: BOB_ID }],
      },
    ]);
    prisma.user.findUnique.mockResolvedValue({ email: "alice@example.com" });
    prisma.user.findMany.mockResolvedValue([
      {
        id: BOB_ID,
        firstName: "Bob",
        lastName: "Mate",
        email: "bob@example.com",
        jobTitle: "Engineer",
        profileImage: null,
        emailVerified: true,
        workspaceMemberships: [{ workspaceId: "ws-1" }],
      },
      {
        id: CAROL_ID,
        firstName: "Carol",
        lastName: "Peer",
        email: "carol@example.com",
        jobTitle: "Designer",
        profileImage: null,
        emailVerified: false,
        workspaceMemberships: [],
      },
    ]);
    jest.spyOn(gateway, "isUserOnline").mockImplementation((id) => id === BOB_ID);

    const results = await service.searchContacts(ALICE_ID, "", "all");
    expect(results).toHaveLength(2);
    const bob = results.find((u) => u.id === BOB_ID)!;
    const carol = results.find((u) => u.id === CAROL_ID)!;

    // Mutual teammate: full email, mutual workspace, existing DM, online
    expect(bob.relationship).toBe("teammate");
    expect(bob.email).toBe("bob@example.com");
    expect(bob.emailMasked).toBe(false);
    expect(bob.isOnline).toBe(true);
    expect(bob.mutualWorkspaces).toEqual([{ id: "ws-1", name: "Core Team" }]);
    expect(bob.existingDirectConversationId).toBe(CONV_ID);

    // Discoverable user (not yet in shared workspace): masked email, pending invite detected
    expect(carol.relationship).toBe("discoverable");
    expect(carol.emailMasked).toBe(true);
    expect(carol.email).not.toBe("carol@example.com");
    expect(carol.email).toContain("***@example.com");
    expect(carol.pendingInvitation).toEqual({
      id: "inv-1",
      workspaceId: "ws-1",
      workspaceName: "Core Team",
      direction: "sent",
    });
  });

  it("blocks cross-workspace group chat creation when participants are not members", async () => {
    const { service, prisma } = createHarness();
    prisma.user.count.mockResolvedValue(2);
    prisma.workspaceMember.findFirst.mockResolvedValue({ id: "wm-1" });
    prisma.workspaceMember.count.mockResolvedValue(1); // Only 1 of 2 participants belongs

    await expect(
      service.createConversation(ALICE_ID, {
        type: "group",
        workspaceId: "ws-1",
        name: "Secret Group",
        participantIds: [BOB_ID, OUTSIDER_ID],
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it("enforces active membership (leftAt: null) and rejects deleted messages on edit/react/forward", async () => {
    const { service, prisma } = createHarness();

    // editMessage filters leftAt: null and rejects deleted message
    prisma.message.findUnique.mockResolvedValueOnce({
      id: MSG_ID,
      senderId: ALICE_ID,
      isDeleted: true,
      conversation: { participants: [{ userId: ALICE_ID }] },
    });
    await expect(
      service.editMessage(ALICE_ID, MSG_ID, { content: "updated" }),
    ).rejects.toThrow(NotFoundException);
    expect(prisma.message.findUnique).toHaveBeenLastCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          conversation: {
            include: {
              participants: { where: { userId: ALICE_ID, leftAt: null } },
            },
          },
        }),
      }),
    );

    // toggleReaction rejects deleted message and enforces leftAt: null
    prisma.message.findUnique.mockResolvedValueOnce({
      id: MSG_ID,
      conversationId: CONV_ID,
      isDeleted: true,
      conversation: { participants: [{ userId: ALICE_ID }] },
    });
    await expect(
      service.toggleReaction(ALICE_ID, MSG_ID, { emoji: "👍" }),
    ).rejects.toThrow(NotFoundException);
    expect(prisma.message.findUnique).toHaveBeenLastCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          conversation: {
            include: {
              participants: { where: { userId: ALICE_ID, leftAt: null } },
            },
          },
        }),
      }),
    );

    // forwardMessage deduplicates targetConversationIds and enforces leftAt: null
    prisma.message.findUnique.mockResolvedValueOnce({
      id: MSG_ID,
      content: "hello",
      type: "text",
      isDeleted: false,
      metadata: null,
      createdAt: new Date("2026-12-23T00:00:00Z"),
      sender: { id: BOB_ID, firstName: "Bob", lastName: "One" },
      conversation: { participants: [{ userId: ALICE_ID }] },
    });
    prisma.conversation.findMany.mockResolvedValueOnce([
      { id: CONV_ID, participants: [{ userId: ALICE_ID }] },
    ]);
    prisma.message.create.mockResolvedValueOnce({
      id: "33333333-3333-4333-8333-333333333399",
      conversationId: CONV_ID,
      content: "hello",
    });
    prisma.conversation.update.mockResolvedValueOnce({ id: CONV_ID });

    const fwd = await service.forwardMessage(ALICE_ID, MSG_ID, {
      targetConversationIds: [CONV_ID, CONV_ID],
    });
    expect(fwd.forwardedMessages).toHaveLength(1);
    expect(prisma.conversation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: { in: [CONV_ID] } }),
      }),
    );
  });

  it("validates attachment magic bytes and rejects SVG/HTML/fake-PNG uploads", () => {
    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const validRes = validateAttachmentUpload("diagram.png", validPng, "image/png");
    expect(validRes.ok).toBe(true);
    if (validRes.ok) {
      expect(validRes.info.kind).toBe("image");
      expect(validRes.info.mimeType).toBe("image/png");
    }

    const svgRes = validateAttachmentUpload(
      "xss.svg",
      Buffer.from("<svg><script>alert(1)</script></svg>"),
      "image/svg+xml",
    );
    expect(svgRes.ok).toBe(false);

    const fakePng = validateAttachmentUpload(
      "evil.png",
      Buffer.from("<html><script>alert(1)</script></html>"),
      "image/png",
    );
    expect(fakePng.ok).toBe(false);

    const prodConfig: any = {
      get: (key: string, fallback?: any) => {
        if (key === "NODE_ENV") return "production";
        if (key === "MESSAGES_STORAGE_PERSISTENT") return "false";
        return fallback;
      },
    };
    const prodStorage = new AttachmentStorageService(prodConfig);
    expect(prodStorage.isEnabled()).toBe(false);
    expect(prodStorage.getCapabilities().driver).toBe("disabled");
  });

  it("persists uploaded attachments transactionally with UUIDs and rolls back saved files on DB error", async () => {
    const { gateway, prisma } = createHarness();
    const saveBuffer = jest
      .fn()
      .mockResolvedValue({ storageKey: `${CONV_ID}/test.png`, sizeBytes: 12 });
    const del = jest.fn().mockResolvedValue(undefined);
    const exists = jest.fn().mockResolvedValue(false);
    const storage: any = {
      assertEnabled: jest.fn(),
      saveBuffer,
      delete: del,
      exists,
      openReadStream: jest.fn(),
    };
    const service = new MessagesService(prisma, gateway, storage);

    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const file: any = {
      originalname: "shot.png",
      buffer: validPng,
      mimetype: "image/png",
    };

    prisma.conversationParticipant.findFirst.mockResolvedValue({ id: "cp-1" });
    prisma.$transaction = jest.fn(async (fn: any) =>
      fn({
        message: {
          create: jest.fn().mockResolvedValue({
            id: MSG_ID,
            conversationId: CONV_ID,
            content: "shot.png",
            type: "image",
          }),
        },
        messageAttachment: {
          createMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
        conversation: {
          update: jest.fn().mockResolvedValue({ id: CONV_ID }),
        },
      }),
    );

    const res = await service.uploadAttachments(ALICE_ID, CONV_ID, [file]);
    expect(res.attachments).toHaveLength(1);
    expect(res.attachments[0].id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(res.message.id).toBe(MSG_ID);

    // Simulate DB failure -> saved file must be cleaned up
    prisma.$transaction = jest.fn().mockRejectedValueOnce(new Error("db down"));
    await expect(
      service.uploadAttachments(ALICE_ID, CONV_ID, [file]),
    ).rejects.toThrow("db down");
    expect(del).toHaveBeenCalledWith(`${CONV_ID}/test.png`);

    // downloadAttachment rejects deleted message & missing file
    prisma.messageAttachment = { findUnique: jest.fn() };
    prisma.messageAttachment.findUnique.mockResolvedValueOnce({
      id: MSG_ID,
      storageKey: `${CONV_ID}/test.png`,
      message: {
        isDeleted: true,
        conversation: { participants: [{ userId: ALICE_ID }] },
      },
    });
    await expect(service.downloadAttachment(ALICE_ID, MSG_ID)).rejects.toThrow(
      NotFoundException,
    );

    prisma.messageAttachment.findUnique.mockResolvedValueOnce({
      id: MSG_ID,
      storageKey: `${CONV_ID}/missing.png`,
      fileName: "missing.png",
      mimeType: "image/png",
      kind: "image",
      message: {
        isDeleted: false,
        conversation: { participants: [{ userId: ALICE_ID }] },
      },
    });
    exists.mockResolvedValueOnce(false);
    await expect(service.downloadAttachment(ALICE_ID, MSG_ID)).rejects.toThrow(
      NotFoundException,
    );
  });
});
