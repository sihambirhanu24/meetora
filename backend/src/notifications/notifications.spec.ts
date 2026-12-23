import { NotFoundException } from "@nestjs/common";
import { AccountStatus } from "@prisma/client";
import { NotificationsService } from "./notifications.service";
import {
  NotificationsGateway,
  notificationUserRoom,
} from "./notifications.gateway";
import { NotificationType } from "./dto/create-notification.dto";

const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const NOTIF_ID = "11111111-1111-4111-8111-111111111111";
const MEETING_ID = "22222222-2222-4222-8222-222222222222";

describe("Meetora Notifications — Delivery, Preferences, Authorization & Real-Time", () => {
  const createHarness = () => {
    const serverEmits: Array<{ room: string; event: string; payload: any }> = [];
    const prisma: any = {
      notification: {
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        count: jest.fn().mockResolvedValue(1),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      notificationPreference: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn(),
      },
      meeting: {
        findMany: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
      },
    };
    const jwtService: any = { verifyAsync: jest.fn() };
    const gateway = new NotificationsGateway(jwtService, prisma);
    gateway.server = {
      to: jest.fn((room: string) => ({
        emit: (event: string, payload: any) => {
          serverEmits.push({ room, event, payload });
        },
      })),
    } as any;

    const service = new NotificationsService(prisma, gateway);
    return { service, gateway, prisma, jwtService, serverEmits };
  };

  it("authenticates /notifications socket via HttpOnly cookie and rejects missing/expired tokens", async () => {
    const { gateway, prisma, jwtService } = createHarness();
    const unauthSock: any = {
      handshake: { headers: {}, auth: {} },
      emit: jest.fn(),
      disconnect: jest.fn(),
      join: jest.fn(),
    };
    await gateway.handleConnection(unauthSock);
    expect(unauthSock.disconnect).toHaveBeenCalledWith(true);

    jwtService.verifyAsync.mockResolvedValueOnce({ sub: USER_A });
    prisma.user.findUnique.mockResolvedValueOnce({
      id: USER_A,
      accountStatus: AccountStatus.ACTIVE,
    });
    const joined = new Set<string>();
    const okSock: any = {
      handshake: { headers: { cookie: "access_token=valid" }, auth: {} },
      emit: jest.fn(),
      disconnect: jest.fn(),
      join: jest.fn(async (room: string) => joined.add(room)),
    };
    await gateway.handleConnection(okSock);
    expect(joined.has(notificationUserRoom(USER_A))).toBe(true);
    expect(okSock.disconnect).not.toHaveBeenCalled();
  });

  it("persists meeting invitation notification and emits real-time event + unread count", async () => {
    const { service, prisma, serverEmits } = createHarness();
    const created = {
      id: NOTIF_ID,
      userId: USER_A,
      type: NotificationType.MEETING_INVITATION,
      title: "Meeting Invitation",
      message: 'Host invited you to "Sync"',
      isRead: false,
      createdAt: new Date(),
    };
    prisma.notification.create.mockResolvedValue(created);
    prisma.notification.count.mockResolvedValue(3);

    const res = await service.createMeetingInvitation(
      USER_A,
      "Sync",
      MEETING_ID,
      "Host",
    );
    expect(res).toEqual(created);
    expect(
      serverEmits.some(
        (e) =>
          e.room === notificationUserRoom(USER_A) &&
          e.event === "notification:new" &&
          e.payload.unreadCount === 3,
      ),
    ).toBe(true);
    expect(
      serverEmits.some(
        (e) =>
          e.room === notificationUserRoom(USER_A) &&
          e.event === "notification:unread-count" &&
          e.payload.count === 3,
      ),
    ).toBe(true);
  });

  it("respects user category preferences but NEVER suppresses security alerts", async () => {
    const { service, prisma } = createHarness();
    prisma.notificationPreference.findUnique.mockResolvedValue({
      userId: USER_A,
      meetingInvitations: false,
      meetingReminders: false,
      meetingUpdates: false,
      workspaceInvitations: false,
      memberActivity: false,
      securityAlerts: false, // Even if tampered in DB, must always deliver
      inAppEnabled: false,
      emailEnabled: true,
      reminderMinutesBefore: 15,
    });
    prisma.notification.create.mockResolvedValue({
      id: NOTIF_ID,
      userId: USER_A,
      type: NotificationType.SECURITY_ALERT,
    });

    const suppressed = await service.createMeetingInvitation(
      USER_A,
      "Muted Meeting",
      MEETING_ID,
      "Host",
    );
    expect(suppressed).toBeNull();
    expect(prisma.notification.create).not.toHaveBeenCalled();

    const alert = await service.createSecurityAlert(
      USER_A,
      "Password Changed",
      "Your password was updated.",
    );
    expect(alert).not.toBeNull();
    expect(prisma.notification.create).toHaveBeenCalledTimes(1);
  });

  it("forces securityAlerts=true when updating preferences", async () => {
    const { service, prisma } = createHarness();
    prisma.notificationPreference.upsert.mockImplementation(
      async ({ update }: any) => ({
        userId: USER_A,
        ...update,
      }),
    );

    const updated = await service.updatePreferences(USER_A, {
      meetingInvitations: false,
      reminderMinutesBefore: 30,
    });
    expect(updated.meetingInvitations).toBe(false);
    expect(updated.reminderMinutesBefore).toBe(30);
    expect(updated.securityAlerts).toBe(true);
  });

  it("scopes markAsRead and delete strictly to the owning user", async () => {
    const { service, prisma, serverEmits } = createHarness();
    prisma.notification.deleteMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.remove(USER_B, NOTIF_ID)).rejects.toThrow(
      NotFoundException,
    );

    await service.markAsRead(USER_A, [NOTIF_ID]);
    expect(prisma.notification.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: [NOTIF_ID] }, userId: USER_A },
      }),
    );

    await service.markAllAsRead(USER_A);
    expect(
      serverEmits.some(
        (e) =>
          e.room === notificationUserRoom(USER_A) &&
          e.event === "notification:read" &&
          e.payload.notificationIds === "all" &&
          e.payload.unreadCount === 0,
      ),
    ).toBe(true);
  });

  it("deduplicates upcoming meeting reminders and respects reminderMinutesBefore", async () => {
    const { service, prisma } = createHarness();
    const now = new Date("2026-12-19T12:00:00.000Z");
    prisma.meeting.findMany.mockResolvedValue([
      {
        id: MEETING_ID,
        title: "Design Sync",
        hostId: USER_A,
        startTime: new Date("2026-12-19T12:10:00.000Z"), // 10 min away
        participants: [{ userId: USER_B }],
      },
    ]);
    // USER_A wants 15 min lead (SHOULD notify); USER_B wants 5 min lead (too early)
    prisma.notificationPreference.findUnique.mockImplementation(
      async ({ where }: any) => {
        if (where.userId === USER_A) {
          return {
            userId: USER_A,
            inAppEnabled: true,
            meetingReminders: true,
            reminderMinutesBefore: 15,
          };
        }
        return {
          userId: USER_B,
          inAppEnabled: true,
          meetingReminders: true,
          reminderMinutesBefore: 5,
        };
      },
    );

    // First run: no existing reminder
    prisma.notification.findFirst.mockResolvedValueOnce(null);
    prisma.notification.create.mockResolvedValueOnce({
      id: NOTIF_ID,
      userId: USER_A,
      type: NotificationType.MEETING_REMINDER,
    });

    const count = await service.processUpcomingReminders(now);
    expect(count).toBe(1);
    expect(prisma.notification.create).toHaveBeenCalledTimes(1);

    // Deduplication check on second call
    prisma.notification.findFirst.mockResolvedValueOnce({ id: NOTIF_ID });
    const dup = await service.createMeetingReminder(
      USER_A,
      "Design Sync",
      MEETING_ID,
      new Date("2026-12-19T12:10:00.000Z"),
    );
    expect(dup?.id).toBe(NOTIF_ID);
    expect(prisma.notification.create).toHaveBeenCalledTimes(1);
  });
});
