import {
  Injectable,
  NotFoundException,
  Optional,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import {
  CreateNotificationDto,
  NotificationType,
} from "./dto/create-notification.dto";
import { UpdateNotificationPreferencesDto } from "./dto/update-notification-preferences.dto";
import { NotificationsGateway } from "./notifications.gateway";

export const DEFAULT_NOTIFICATION_PREFERENCES = {
  meetingInvitations: true,
  meetingReminders: true,
  meetingUpdates: true,
  workspaceInvitations: true,
  memberActivity: true,
  securityAlerts: true,
  inAppEnabled: true,
  emailEnabled: true,
  reminderMinutesBefore: 15,
};

const REMINDER_SCAN_INTERVAL_MS = 5 * 60 * 1000;

@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  private reminderTimer: NodeJS.Timeout | null = null;

  constructor(
    private prisma: PrismaService,
    @Optional() private notificationsGateway?: NotificationsGateway,
  ) {}

  onModuleInit() {
    if (process.env.NODE_ENV === "test") return;
    // Scan every 5 minutes for upcoming meeting reminders (.unref so process exits cleanly)
    this.reminderTimer = setInterval(() => {
      this.processUpcomingReminders().catch((err) =>
        this.logger.warn(`Reminder scan failed: ${err?.name || "Error"}`),
      );
    }, REMINDER_SCAN_INTERVAL_MS);
    this.reminderTimer.unref?.();
  }

  onModuleDestroy() {
    if (this.reminderTimer) {
      clearInterval(this.reminderTimer);
      this.reminderTimer = null;
    }
  }

  // ==================== PREFERENCES ====================

  async getPreferences(userId: string) {
    const existing = await this.prisma.notificationPreference.findUnique({
      where: { userId },
    });
    if (!existing) {
      return {
        userId,
        ...DEFAULT_NOTIFICATION_PREFERENCES,
      };
    }
    return {
      ...existing,
      // Always enforce security alerts enabled
      securityAlerts: true,
    };
  }

  async updatePreferences(
    userId: string,
    dto: UpdateNotificationPreferencesDto,
  ) {
    const data: Record<string, any> = {};
    if (typeof dto.meetingInvitations === "boolean") {
      data.meetingInvitations = dto.meetingInvitations;
    }
    if (typeof dto.meetingReminders === "boolean") {
      data.meetingReminders = dto.meetingReminders;
    }
    if (typeof dto.meetingUpdates === "boolean") {
      data.meetingUpdates = dto.meetingUpdates;
    }
    if (typeof dto.workspaceInvitations === "boolean") {
      data.workspaceInvitations = dto.workspaceInvitations;
    }
    if (typeof dto.memberActivity === "boolean") {
      data.memberActivity = dto.memberActivity;
    }
    if (typeof dto.inAppEnabled === "boolean") {
      data.inAppEnabled = dto.inAppEnabled;
    }
    if (typeof dto.emailEnabled === "boolean") {
      data.emailEnabled = dto.emailEnabled;
    }
    if (typeof dto.reminderMinutesBefore === "number") {
      data.reminderMinutesBefore = dto.reminderMinutesBefore;
    }
    // Always enforce securityAlerts = true server-side
    data.securityAlerts = true;

    const updated = await this.prisma.notificationPreference.upsert({
      where: { userId },
      update: data,
      create: {
        userId,
        ...DEFAULT_NOTIFICATION_PREFERENCES,
        ...data,
      },
    });

    return { ...updated, securityAlerts: true };
  }

  private async shouldDeliverInApp(
    userId: string,
    type: NotificationType | string,
  ): Promise<boolean> {
    // Security alerts are mandatory and can NEVER be suppressed
    if (type === NotificationType.SECURITY_ALERT) {
      return true;
    }

    const prefs = await this.getPreferences(userId);
    if (!prefs.inAppEnabled) return false;

    switch (type) {
      case NotificationType.MEETING_INVITATION:
        return prefs.meetingInvitations;
      case NotificationType.MEETING_REMINDER:
      case NotificationType.MEETING_STARTING:
        return prefs.meetingReminders;
      case NotificationType.MEETING_CANCELLED:
        return prefs.meetingUpdates;
      case NotificationType.WORKSPACE_INVITATION:
        return prefs.workspaceInvitations;
      case NotificationType.WORKSPACE_MEMBER_JOINED:
        return prefs.memberActivity;
      default:
        return true;
    }
  }

  // ==================== CRUD + REAL-TIME ====================

  async create(createNotificationDto: CreateNotificationDto) {
    const deliver = await this.shouldDeliverInApp(
      createNotificationDto.userId,
      createNotificationDto.type,
    );
    if (!deliver) {
      return null;
    }

    const created = await this.prisma.notification.create({
      data: createNotificationDto,
    });

    const unreadCount = await this.getUnreadCount(createNotificationDto.userId);
    this.notificationsGateway?.emitNewNotification(
      createNotificationDto.userId,
      created,
      unreadCount,
    );

    return created;
  }

  async findAll(userId: string, unreadOnly = false, type?: string) {
    const where: any = { userId };

    if (unreadOnly) {
      where.isRead = false;
    }
    if (type) {
      where.type = type;
    }

    return this.prisma.notification.findMany({
      where,
      orderBy: {
        createdAt: "desc",
      },
      take: 100,
    });
  }

  async getUnreadCount(userId: string) {
    return this.prisma.notification.count({
      where: {
        userId,
        isRead: false,
      },
    });
  }

  async markAsRead(userId: string, notificationIds: string[]) {
    const result = await this.prisma.notification.updateMany({
      where: {
        id: { in: notificationIds },
        userId,
      },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    const unreadCount = await this.getUnreadCount(userId);
    this.notificationsGateway?.emitNotificationRead(
      userId,
      notificationIds,
      unreadCount,
    );

    return result;
  }

  async markAllAsRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: {
        userId,
        isRead: false,
      },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    this.notificationsGateway?.emitNotificationRead(userId, "all", 0);
    return result;
  }

  async remove(userId: string, notificationId: string) {
    const result = await this.prisma.notification.deleteMany({
      where: {
        id: notificationId,
        userId,
      },
    });

    if (result.count === 0) {
      throw new NotFoundException("Notification not found");
    }

    const unreadCount = await this.getUnreadCount(userId);
    this.notificationsGateway?.emitNotificationDeleted(
      userId,
      notificationId,
      unreadCount,
    );

    return result;
  }

  async deleteAllRead(userId: string) {
    const result = await this.prisma.notification.deleteMany({
      where: {
        userId,
        isRead: true,
      },
    });

    const unreadCount = await this.getUnreadCount(userId);
    this.notificationsGateway?.emitNotificationDeleted(
      userId,
      "read:all",
      unreadCount,
    );

    return result;
  }

  // ==================== PRODUCER HELPERS ====================

  async createMeetingInvitation(
    userId: string,
    meetingTitle: string,
    meetingId: string,
    hostName: string,
  ) {
    return this.create({
      userId,
      type: NotificationType.MEETING_INVITATION,
      title: "Meeting Invitation",
      message: `${hostName} invited you to "${meetingTitle}"`,
      relatedEntityType: "meeting",
      relatedEntityId: meetingId,
      actionUrl: `/meetings/${meetingId}`,
      metadata: {
        meetingId,
        meetingTitle,
        hostName,
      },
    });
  }

  async createMeetingCancelled(
    userId: string,
    meetingTitle: string,
    meetingId: string,
    hostName: string,
  ) {
    return this.create({
      userId,
      type: NotificationType.MEETING_CANCELLED,
      title: "Meeting Cancelled",
      message: `${hostName} cancelled "${meetingTitle}"`,
      relatedEntityType: "meeting",
      relatedEntityId: meetingId,
      actionUrl: "/meetings",
      metadata: {
        meetingId,
        meetingTitle,
        hostName,
      },
    });
  }

  async createWorkspaceInvitation(
    userId: string,
    workspaceName: string,
    workspaceId: string,
    inviterName: string,
  ) {
    return this.create({
      userId,
      type: NotificationType.WORKSPACE_INVITATION,
      title: "Workspace Invitation",
      message: `${inviterName} invited you to join "${workspaceName}"`,
      relatedEntityType: "workspace",
      relatedEntityId: workspaceId,
      actionUrl: "/workspaces",
      metadata: {
        workspaceId,
        workspaceName,
        inviterName,
      },
    });
  }

  async createMemberJoined(
    userId: string,
    workspaceName: string,
    workspaceId: string,
    memberName: string,
  ) {
    return this.create({
      userId,
      type: NotificationType.WORKSPACE_MEMBER_JOINED,
      title: "New Workspace Member",
      message: `${memberName} joined "${workspaceName}"`,
      relatedEntityType: "workspace",
      relatedEntityId: workspaceId,
      actionUrl: `/workspaces/${workspaceId}`,
      metadata: {
        workspaceId,
        workspaceName,
        memberName,
      },
    });
  }

  async createSecurityAlert(
    userId: string,
    title: string,
    message: string,
    actionUrl = "/settings?tab=security",
  ) {
    return this.create({
      userId,
      type: NotificationType.SECURITY_ALERT,
      title,
      message,
      relatedEntityType: "security",
      actionUrl,
      metadata: {
        occurredAt: new Date().toISOString(),
      },
    });
  }

  async createMeetingReminder(
    userId: string,
    meetingTitle: string,
    meetingId: string,
    startTime: Date,
  ) {
    // Deduplicate: do not emit duplicate reminder for the same meeting + user
    const existing = await this.prisma.notification.findFirst({
      where: {
        userId,
        type: NotificationType.MEETING_REMINDER,
        relatedEntityId: meetingId,
      },
    });
    if (existing) return existing;

    const minutesUntil = Math.max(
      1,
      Math.round((startTime.getTime() - Date.now()) / 1000 / 60),
    );

    return this.create({
      userId,
      type: NotificationType.MEETING_REMINDER,
      title: "Meeting Starting Soon",
      message: `"${meetingTitle}" starts in ${minutesUntil} minute${minutesUntil === 1 ? "" : "s"}`,
      relatedEntityType: "meeting",
      relatedEntityId: meetingId,
      actionUrl: `/meetings/${meetingId}`,
      metadata: {
        meetingId,
        meetingTitle,
        startTime: startTime.toISOString(),
      },
    });
  }

  /**
   * Scans scheduled meetings starting within the next 60 minutes and creates
   * deduplicated upcoming reminders respecting each user's reminderMinutesBefore.
   */
  async processUpcomingReminders(now = new Date()) {
    const horizon = new Date(now.getTime() + 60 * 60 * 1000);
    const meetings = await this.prisma.meeting.findMany({
      where: {
        status: "scheduled",
        startTime: {
          gt: now,
          lte: horizon,
        },
      },
      include: {
        participants: {
          where: { status: { in: ["accepted", "invited", "tentative"] } },
          select: { userId: true },
        },
      },
    });

    let sentCount = 0;
    for (const meeting of meetings) {
      const minutesUntil = (meeting.startTime.getTime() - now.getTime()) / 60_000;
      const recipientIds = new Set<string>([
        meeting.hostId,
        ...meeting.participants.map((p) => p.userId),
      ]);

      for (const recipientId of recipientIds) {
        const prefs = await this.getPreferences(recipientId);
        if (!prefs.inAppEnabled || !prefs.meetingReminders) continue;
        if (minutesUntil <= prefs.reminderMinutesBefore) {
          const created = await this.createMeetingReminder(
            recipientId,
            meeting.title,
            meeting.id,
            meeting.startTime,
          );
          if (created) sentCount += 1;
        }
      }
    }
    return sentCount;
  }
}
