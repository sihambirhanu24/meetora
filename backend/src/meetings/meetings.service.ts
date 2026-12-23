import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ServiceUnavailableException,
  Optional,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AccountStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { EmailService } from "../email/email.service";
import { NotificationsService } from "../notifications/notifications.service";
import { CreateMeetingDto } from "./dto/create-meeting.dto";
import { UpdateMeetingDto } from "./dto/update-meeting.dto";
import { UpdateParticipantStatusDto } from "./dto/update-participant-status.dto";
import { UpdateMeetingPermissionsDto } from "./dto/update-meeting-permissions.dto";
import { MeetingsGateway } from "./meetings.gateway";
import { AccessToken, RoomServiceClient, TrackSource } from "livekit-server-sdk";
import { generateOpaqueToken } from "../auth/utils/token.util";

@Injectable()
export class MeetingsService {
  constructor(
    private prisma: PrismaService,
    private emailService: EmailService,
    private notificationsService: NotificationsService,
    private configService: ConfigService,
    @Optional() private meetingsGateway?: MeetingsGateway,
  ) {}

  private getRoomServiceClient(): RoomServiceClient | null {
    const apiKey = this.configService.get<string>("LIVEKIT_API_KEY");
    const apiSecret = this.configService.get<string>("LIVEKIT_API_SECRET");
    const livekitUrl = this.configService.get<string>("LIVEKIT_URL");
    if (!apiKey || !apiSecret || !livekitUrl) return null;

    const httpUrl = livekitUrl
      .replace(/^wss:\/\//i, "https://")
      .replace(/^ws:\/\//i, "http://");
    return new RoomServiceClient(httpUrl, apiKey, apiSecret);
  }

  private validateMeetingLink(link?: string): string {
    if (!link) {
      return `meetora.app/join/${generateOpaqueToken(8)}`;
    }
    const trimmed = link.trim();
    if (/^javascript:/i.test(trimmed) || /^data:/i.test(trimmed) || /^vbscript:/i.test(trimmed)) {
      throw new BadRequestException("Invalid meeting link protocol");
    }
    return trimmed;
  }

  async create(userId: string, createMeetingDto: CreateMeetingDto) {
    const { participantEmails, ...meetingData } = createMeetingDto;

    // Validate that endTime is after startTime
    const startTime = new Date(createMeetingDto.startTime);
    const endTime = new Date(createMeetingDto.endTime);

    if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime())) {
      throw new BadRequestException("Invalid start or end time");
    }

    if (endTime <= startTime) {
      throw new BadRequestException("End time must be after start time");
    }

    // Get host information for email
    const host = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
      },
    });
    if (!host) {
      throw new NotFoundException("Host user not found");
    }

    const meetingLink = this.validateMeetingLink(createMeetingDto.meetingLink);

    // Create meeting
    const meeting = await this.prisma.meeting.create({
      data: {
        ...meetingData,
        startTime,
        endTime,
        timezone: createMeetingDto.timezone || "UTC",
        meetingType: createMeetingDto.meetingType || "scheduled",
        hostId: userId,
        meetingLink,
      },
      include: {
        host: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            profileImage: true,
          },
        },
        participants: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                profileImage: true,
              },
            },
          },
        },
      },
    });

    // Add participants if provided (normalized, deduplicated, excluding host)
    if (participantEmails && participantEmails.length > 0) {
      const hostEmail = host.email.toLowerCase().trim();
      const normalizedEmails = Array.from(
        new Set(
          participantEmails
            .map((e) => e.toLowerCase().trim())
            .filter((e) => e && e !== hostEmail),
        ),
      );

      const users =
        normalizedEmails.length > 0
          ? await this.prisma.user.findMany({
              where: {
                email: {
                  in: normalizedEmails,
                },
              },
            })
          : [];

      if (users.length > 0) {
        // Add participants to meeting
        await this.prisma.meetingParticipant.createMany({
          data: users.map((user) => ({
            meetingId: meeting.id,
            userId: user.id,
            status: "invited",
          })),
          skipDuplicates: true,
        });

        // Send email invitations to each participant
        const hostName = `${host.firstName} ${host.lastName}`;

        for (const user of users) {
          try {
            await this.emailService.sendMeetingInvitation(user.email, {
              title: meeting.title,
              startTime: meeting.startTime,
              endTime: meeting.endTime,
              hostName,
              meetingLink: meeting.meetingLink,
              description: meeting.description,
            });
          } catch (error) {
            console.error(
              `Failed to send invitation email for meeting ${meeting.id}`,
            );
          }

          try {
            await this.notificationsService?.createMeetingInvitation(
              user.id,
              meeting.title,
              meeting.id,
              hostName,
            );
          } catch {
            // Non-blocking notification failure
          }
        }
      }
    }

    return this.findOne(meeting.id, userId);
  }

  async findAll(userId: string, query?: { status?: string; type?: string }) {
    const where: any = {
      OR: [
        { hostId: userId },
        {
          participants: {
            some: {
              userId: userId,
            },
          },
        },
      ],
    };

    if (query?.status) {
      const allowedStatuses = ["scheduled", "in_progress", "completed", "cancelled"];
      if (!allowedStatuses.includes(query.status)) {
        throw new BadRequestException("Invalid meeting status filter");
      }
      where.status = query.status;
    }

    if (query?.type) {
      const allowedTypes = ["scheduled", "instant", "recurring"];
      if (!allowedTypes.includes(query.type)) {
        throw new BadRequestException("Invalid meeting type filter");
      }
      where.meetingType = query.type;
    }

    const meetings = await this.prisma.meeting.findMany({
      where,
      include: {
        host: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            profileImage: true,
          },
        },
        participants: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                profileImage: true,
              },
            },
          },
        },
      },
      orderBy: {
        startTime: "asc",
      },
      take: 200,
    });

    return meetings;
  }

  async findUpcoming(userId: string) {
    const now = new Date();

    return this.prisma.meeting.findMany({
      where: {
        AND: [
          {
            OR: [
              { hostId: userId },
              {
                participants: {
                  some: {
                    userId: userId,
                  },
                },
              },
            ],
          },
          {
            startTime: {
              gte: now,
            },
          },
          {
            status: {
              in: ["scheduled", "in_progress"],
            },
          },
        ],
      },
      include: {
        host: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            profileImage: true,
          },
        },
        participants: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                profileImage: true,
              },
            },
          },
        },
      },
      orderBy: {
        startTime: "asc",
      },
      take: 100,
    });
  }

  async findPendingInvites(userId: string) {
    return this.prisma.meetingParticipant.findMany({
      where: {
        userId: userId,
        status: "invited",
      },
      include: {
        meeting: {
          include: {
            host: {
              select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                profileImage: true,
              },
            },
            participants: {
              include: {
                user: {
                  select: {
                    id: true,
                    email: true,
                    firstName: true,
                    lastName: true,
                    profileImage: true,
                  },
                },
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 100,
    });
  }

  async findPrevious(userId: string) {
    const now = new Date();

    return this.prisma.meeting.findMany({
      where: {
        AND: [
          {
            OR: [
              { hostId: userId },
              {
                participants: {
                  some: {
                    userId: userId,
                  },
                },
              },
            ],
          },
          {
            OR: [
              {
                endTime: {
                  lt: now,
                },
              },
              {
                status: "completed",
              },
            ],
          },
        ],
      },
      include: {
        host: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            profileImage: true,
          },
        },
        participants: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                profileImage: true,
              },
            },
          },
        },
      },
      orderBy: {
        startTime: "desc",
      },
      take: 100,
    });
  }

  async findTodayCount(userId: string) {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    return this.prisma.meeting.count({
      where: {
        AND: [
          {
            OR: [
              { hostId: userId },
              {
                participants: {
                  some: {
                    userId: userId,
                  },
                },
              },
            ],
          },
          {
            startTime: {
              gte: startOfDay,
              lte: endOfDay,
            },
          },
          {
            status: {
              in: ["scheduled", "in_progress"],
            },
          },
        ],
      },
    });
  }

  async findOne(id: string, userId: string) {
    const meeting = await this.prisma.meeting.findUnique({
      where: { id },
      include: {
        host: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            profileImage: true,
          },
        },
        participants: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                profileImage: true,
              },
            },
          },
        },
      },
    });

    if (!meeting) {
      throw new NotFoundException("Meeting not found");
    }

    // Check if user has access to this meeting
    const hasAccess =
      meeting.hostId === userId ||
      meeting.participants.some((p) => p.userId === userId);

    if (!hasAccess) {
      throw new ForbiddenException("You do not have access to this meeting");
    }

    return meeting;
  }

  async update(id: string, userId: string, updateMeetingDto: UpdateMeetingDto) {
    const meeting = await this.findOne(id, userId);

    // Only host can update meeting
    if (meeting.hostId !== userId) {
      throw new ForbiddenException("Only the host can update this meeting");
    }

    // Validate merged time range (prevents single-sided update inverting interval)
    const nextStart = updateMeetingDto.startTime
      ? new Date(updateMeetingDto.startTime)
      : meeting.startTime;
    const nextEnd = updateMeetingDto.endTime
      ? new Date(updateMeetingDto.endTime)
      : meeting.endTime;

    if (Number.isNaN(nextStart.getTime()) || Number.isNaN(nextEnd.getTime())) {
      throw new BadRequestException("Invalid start or end time");
    }

    if (nextEnd <= nextStart) {
      throw new BadRequestException("End time must be after start time");
    }

    const dataToUpdate: any = { ...updateMeetingDto };

    if (updateMeetingDto.meetingLink !== undefined) {
      dataToUpdate.meetingLink = this.validateMeetingLink(
        updateMeetingDto.meetingLink,
      );
    }

    if (updateMeetingDto.startTime) {
      dataToUpdate.startTime = nextStart;
    }

    if (updateMeetingDto.endTime) {
      dataToUpdate.endTime = nextEnd;
    }

    return this.prisma.meeting.update({
      where: { id },
      data: dataToUpdate,
      include: {
        host: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            profileImage: true,
          },
        },
        participants: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                profileImage: true,
              },
            },
          },
        },
      },
    });
  }

  async cancel(id: string, userId: string) {
    const meeting = await this.findOne(id, userId);

    // Only host can cancel meeting
    if (meeting.hostId !== userId) {
      throw new ForbiddenException("Only the host can cancel this meeting");
    }

    if (meeting.status === "cancelled" || meeting.status === "completed") {
      throw new BadRequestException(
        `Cannot cancel a meeting that is already ${meeting.status}`,
      );
    }

    const cancelled = await this.prisma.meeting.update({
      where: { id },
      data: { status: "cancelled" },
      include: {
        host: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            profileImage: true,
          },
        },
        participants: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                profileImage: true,
              },
            },
          },
        },
      },
    });

    const hostName = `${cancelled.host.firstName} ${cancelled.host.lastName}`.trim();
    for (const participant of cancelled.participants) {
      if (participant.userId === userId) continue;
      try {
        await this.notificationsService?.createMeetingCancelled(
          participant.userId,
          cancelled.title,
          cancelled.id,
          hostName,
        );
      } catch {
        // Non-blocking
      }
    }

    return cancelled;
  }

  async updateParticipantStatus(
    meetingId: string,
    userId: string,
    updateStatusDto: UpdateParticipantStatusDto,
  ) {
    // Verify participant record and meeting state
    const participant = await this.prisma.meetingParticipant.findFirst({
      where: {
        meetingId,
        userId,
      },
      include: {
        meeting: {
          select: { status: true },
        },
      },
    });

    if (!participant) {
      throw new NotFoundException("Participant not found");
    }

    if (
      participant.meeting.status === "cancelled" ||
      participant.meeting.status === "completed"
    ) {
      throw new BadRequestException(
        "Cannot update status for a cancelled or completed meeting",
      );
    }

    return this.prisma.meetingParticipant.update({
      where: { id: participant.id },
      data: { status: updateStatusDto.status },
      include: {
        meeting: {
          include: {
            host: {
              select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                profileImage: true,
              },
            },
          },
        },
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            profileImage: true,
          },
        },
      },
    });
  }

  async getMessages(meetingId: string, userId: string, after?: string) {
    // Verify user has access to meeting
    await this.findOne(meetingId, userId);

    const where: any = { meetingId };
    if (after) {
      const afterDate = new Date(after);
      if (Number.isNaN(afterDate.getTime())) {
        throw new BadRequestException("Invalid 'after' timestamp");
      }
      where.createdAt = { gt: afterDate };
    }

    return this.prisma.meetingMessage.findMany({
      where,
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
      orderBy: {
        createdAt: "asc",
      },
      take: 200,
    });
  }

  async getParticipantsStatus(meetingId: string, userId: string) {
    // Verify user has access to meeting
    await this.findOne(meetingId, userId);

    return this.prisma.meetingParticipant.findMany({
      where: { meetingId },
      select: {
        userId: true,
        isHandRaised: true,
        isMuted: true,
        isCameraOff: true,
        joinedAt: true,
        leftAt: true,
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
  }

  async joinPersonalRoom(roomId: string, userId: string) {
    if (!roomId || !roomId.startsWith("personal-")) {
      throw new BadRequestException("Invalid personal room ID");
    }

    const parts = roomId.split("-");
    if (parts.length < 3) {
      throw new BadRequestException("Invalid personal room format");
    }

    const shortUserId = parts[parts.length - 1];
    // Reject overly short or non-hex prefixes to block enumeration/IDOR
    if (!/^[a-f0-9]{6,12}$/i.test(shortUserId)) {
      throw new BadRequestException("Invalid personal room format");
    }

    const hostUser = await this.prisma.user.findFirst({
      where: {
        id: {
          startsWith: shortUserId,
        },
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        profileImage: true,
        accountStatus: true,
      },
    });

    if (!hostUser) {
      throw new NotFoundException("Personal room host not found");
    }

    if (
      hostUser.accountStatus === AccountStatus.SUSPENDED ||
      hostUser.accountStatus === AccountStatus.DISABLED
    ) {
      throw new ForbiddenException("Personal room host account is inactive");
    }

    // Check if an active instant meeting already exists for this personal room
    const existingMeeting = await this.prisma.meeting.findFirst({
      where: {
        hostId: hostUser.id,
        meetingType: "instant",
        meetingLink: {
          contains: roomId,
        },
        status: "in_progress",
      },
      include: {
        participants: {
          select: { userId: true, status: true },
        },
      },
    });

    if (existingMeeting) {
      if (userId !== hostUser.id) {
        const existingParticipant = existingMeeting.participants.find(
          (p) => p.userId === userId,
        );
        if (existingParticipant?.status === "declined") {
          throw new ForbiddenException("You have been declined from this room");
        }
        if (!existingParticipant) {
          await this.prisma.meetingParticipant.create({
            data: {
              meetingId: existingMeeting.id,
              userId,
              status: "accepted",
            },
          });
        }
      }

      return this.findOne(existingMeeting.id, userId);
    }

    // SECURITY (IDOR fix): Only the personal room OWNER may start a new meeting in their room.
    // Non-owners cannot hijack or spin up meetings owned by another user.
    if (userId !== hostUser.id) {
      throw new ForbiddenException(
        "This personal room has not been started by the host yet",
      );
    }

    const now = new Date();
    const endTime = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const frontendUrl = this.configService.get<string>(
      "FRONTEND_URL",
      "http://localhost:3002",
    );

    const meeting = await this.prisma.meeting.create({
      data: {
        title: `${hostUser.firstName}'s Personal Room`,
        description: `Personal meeting room for ${hostUser.firstName} ${hostUser.lastName}`,
        startTime: now,
        endTime,
        timezone: "UTC",
        meetingType: "instant",
        status: "in_progress",
        hostId: hostUser.id,
        meetingLink: `${frontendUrl}/meetings/${roomId}`,
      },
    });

    return this.findOne(meeting.id, userId);
  }

  async getLivekitToken(meetingId: string, userId: string) {
    // Validate user has access to this meeting (host or participant)
    const meeting = await this.findOne(meetingId, userId);

    if (meeting.status === "cancelled" || meeting.status === "completed") {
      throw new BadRequestException(
        `Cannot join a meeting that is ${meeting.status}`,
      );
    }

    const isHost = meeting.hostId === userId;
    const participantRecord = meeting.participants.find(
      (p) => p.userId === userId,
    );

    if (!isHost && participantRecord?.status === "declined") {
      throw new ForbiddenException(
        "You cannot join a meeting you have declined",
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        accountStatus: true,
      },
    });

    if (!user) {
      throw new NotFoundException("User not found");
    }

    if (
      user.accountStatus === AccountStatus.SUSPENDED ||
      user.accountStatus === AccountStatus.DISABLED
    ) {
      throw new ForbiddenException("Account is not active");
    }

    const apiKey = this.configService.get<string>("LIVEKIT_API_KEY");
    const apiSecret = this.configService.get<string>("LIVEKIT_API_SECRET");
    const livekitUrl = this.configService.get<string>("LIVEKIT_URL");
    const nodeEnv = this.configService.get<string>("NODE_ENV", "development");
    const tokenTtl = this.configService.get<string>("LIVEKIT_TOKEN_TTL", "2h");

    if (!apiKey || !apiSecret || !livekitUrl) {
      throw new ServiceUnavailableException(
        "LiveKit is not configured on this server",
      );
    }

    // Require encrypted WSS in production
    if (nodeEnv === "production" && !livekitUrl.startsWith("wss://")) {
      throw new ServiceUnavailableException(
        "LiveKit URL must use wss:// in production",
      );
    }

    const roomName = meetingId;
    // Opaque user.id identity (never email PII)
    const participantIdentity = user.id;
    const participantName = `${user.firstName} ${user.lastName}`
      .trim()
      .slice(0, 100);
    const role = isHost ? "host" : "participant";

    const at = new AccessToken(apiKey, apiSecret, {
      identity: participantIdentity,
      name: participantName || "Participant",
      ttl: tokenTtl,
      metadata: JSON.stringify({ role }),
    });

    const roomPermissions = this.meetingsGateway?.getPermissions(meetingId) ?? {
      allowScreenShare: true,
      allowChat: true,
      allowUnmute: true,
    };
    const canPublishSources: TrackSource[] =
      isHost || roomPermissions.allowScreenShare
        ? [
            TrackSource.CAMERA,
            TrackSource.MICROPHONE,
            TrackSource.SCREEN_SHARE,
            TrackSource.SCREEN_SHARE_AUDIO,
          ]
        : [TrackSource.CAMERA, TrackSource.MICROPHONE];

    at.addGrant({
      roomJoin: true,
      room: roomName,
      roomCreate: isHost,
      roomAdmin: isHost,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
      canPublishSources,
    });

    const token = await at.toJwt();

    return {
      token,
      roomName,
      livekitUrl,
      role,
      expiresIn: tokenTtl,
      permissions: roomPermissions,
    };
  }

  async generateShareLink(meetingId: string, userId: string) {
    // Verify user is host
    const meeting = await this.findOne(meetingId, userId);

    if (meeting.hostId !== userId) {
      throw new ForbiddenException(
        "Only the host can generate a share link",
      );
    }

    // Generate a secure share token
    const shareToken = generateOpaqueToken(32);
    const frontendUrl = this.configService.get<string>(
      "FRONTEND_URL",
      "http://localhost:3002",
    );

    // Store the share token in the meeting link (we'll use a metadata approach)
    const shareLink = `${frontendUrl}/meetings/join/${shareToken}`;

    // For now, we'll return the meeting ID as the token since we don't have a separate ShareToken table
    // In production, you'd want to create a MeetingShareToken table
    return {
      shareLink: `${frontendUrl}/meetings/join/${meetingId}`,
      meetingId: meeting.id,
      expiresAt: meeting.endTime,
    };
  }

  async validateShareToken(token: string) {
    // For now, we're using meetingId as the token
    // In production, you'd look up a MeetingShareToken table
    const meeting = await this.prisma.meeting.findUnique({
      where: { id: token },
      select: {
        id: true,
        title: true,
        description: true,
        startTime: true,
        endTime: true,
        status: true,
        meetingType: true,
        host: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            profileImage: true,
          },
        },
      },
    });

    if (!meeting) {
      throw new NotFoundException("Meeting not found");
    }

    if (meeting.status === "cancelled") {
      throw new BadRequestException("This meeting has been cancelled");
    }

    if (meeting.status === "completed") {
      throw new BadRequestException("This meeting has ended");
    }

    return meeting;
  }

  async addParticipants(meetingId: string, userId: string, emails: string[]) {
    // Verify user is host
    const meeting = await this.findOne(meetingId, userId);

    if (meeting.hostId !== userId) {
      throw new ForbiddenException(
        "Only the host can add participants",
      );
    }

    if (!emails || emails.length === 0) {
      throw new BadRequestException("At least one email is required");
    }

    if (emails.length > 50) {
      throw new BadRequestException("Cannot add more than 50 participants at once");
    }

    // Get host information for email
    const host = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
      },
    });

    // Normalize and deduplicate emails, excluding host
    const hostEmail = host.email.toLowerCase().trim();
    const normalizedEmails = Array.from(
      new Set(
        emails
          .map((e) => e.toLowerCase().trim())
          .filter((e) => e && e !== hostEmail),
      ),
    );

    if (normalizedEmails.length === 0) {
      throw new BadRequestException("No valid participant emails provided");
    }

    // Find users with these emails
    const users = await this.prisma.user.findMany({
      where: {
        email: {
          in: normalizedEmails,
        },
      },
    });

    if (users.length === 0) {
      throw new BadRequestException("No registered users found with provided emails");
    }

    // Add participants (skip duplicates)
    await this.prisma.meetingParticipant.createMany({
      data: users.map((user) => ({
        meetingId: meeting.id,
        userId: user.id,
        status: "invited",
      })),
      skipDuplicates: true,
    });

    // Send email invitations
    const hostName = `${host.firstName} ${host.lastName}`;

    for (const user of users) {
      try {
        await this.emailService.sendMeetingInvitation(user.email, {
          title: meeting.title,
          startTime: meeting.startTime,
          endTime: meeting.endTime,
          hostName,
          meetingLink: meeting.meetingLink,
          description: meeting.description,
        });
      } catch (error) {
        console.error(
          `Failed to send invitation email to ${user.email}`,
        );
      }

      try {
        await this.notificationsService?.createMeetingInvitation(
          user.id,
          meeting.title,
          meeting.id,
          hostName,
        );
      } catch {
        // Non-blocking
      }
    }

    // Return updated meeting
    return this.findOne(meetingId, userId);
  }

  async removeParticipant(
    meetingId: string,
    requesterId: string,
    participantUserId: string,
  ) {
    // Verify requester is host
    const meeting = await this.findOne(meetingId, requesterId);

    if (meeting.hostId !== requesterId) {
      throw new ForbiddenException(
        "Only the host can remove participants",
      );
    }

    // Cannot remove host
    if (participantUserId === meeting.hostId) {
      throw new BadRequestException("Cannot remove the meeting host");
    }

    // Find and delete participant
    const participant = await this.prisma.meetingParticipant.findFirst({
      where: {
        meetingId,
        userId: participantUserId,
      },
    });

    if (!participant) {
      throw new NotFoundException("Participant not found in this meeting");
    }

    await this.prisma.meetingParticipant.delete({
      where: { id: participant.id },
    });

    // Notify room immediately over Socket.IO & best-effort eject from LiveKit
    this.meetingsGateway?.emitParticipantRemoved(
      meetingId,
      participantUserId,
      requesterId,
    );

    const roomService = this.getRoomServiceClient();
    if (roomService) {
      roomService
        .removeParticipant(meetingId, participantUserId)
        .catch(() => undefined);
    }

    // Return updated meeting
    return this.findOne(meetingId, requesterId);
  }

  async endMeeting(meetingId: string, requesterId: string) {
    const meeting = await this.findOne(meetingId, requesterId);

    if (meeting.hostId !== requesterId) {
      throw new ForbiddenException("Only the host can end this meeting");
    }

    if (meeting.status === "completed" || meeting.status === "cancelled") {
      return meeting;
    }

    const updated = await this.prisma.meeting.update({
      where: { id: meetingId },
      data: {
        status: "completed",
        endTime: new Date(),
      },
      include: {
        host: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            profileImage: true,
          },
        },
        participants: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                profileImage: true,
              },
            },
          },
        },
      },
    });

    this.meetingsGateway?.emitMeetingEnded(meetingId, requesterId);

    const roomService = this.getRoomServiceClient();
    if (roomService) {
      roomService.deleteRoom(meetingId).catch(() => undefined);
    }

    return updated;
  }

  async muteParticipant(
    meetingId: string,
    requesterId: string,
    participantUserId: string,
  ) {
    const meeting = await this.findOne(meetingId, requesterId);

    if (meeting.hostId !== requesterId) {
      throw new ForbiddenException(
        "Only the host can mute participants",
      );
    }

    if (participantUserId === meeting.hostId) {
      throw new BadRequestException("Use your own mic control to mute yourself");
    }

    const participant = await this.prisma.meetingParticipant.findFirst({
      where: { meetingId, userId: participantUserId },
    });

    if (!participant) {
      throw new NotFoundException("Participant not found in this meeting");
    }

    await this.prisma.meetingParticipant.update({
      where: { id: participant.id },
      data: { isMuted: true },
    });

    this.meetingsGateway?.emitForceMute(
      meetingId,
      participantUserId,
      requesterId,
    );

    // Best-effort LiveKit server-side mute of published microphone tracks
    const roomService = this.getRoomServiceClient();
    if (roomService) {
      roomService
        .listParticipants(meetingId)
        .then(async (participants) => {
          const target = participants.find(
            (p) => p.identity === participantUserId,
          );
          if (!target) return;
          for (const track of target.tracks ?? []) {
            if (track.source === TrackSource.MICROPHONE && track.sid) {
              await roomService
                .mutePublishedTrack(
                  meetingId,
                  participantUserId,
                  track.sid,
                  true,
                )
                .catch(() => undefined);
            }
          }
        })
        .catch(() => undefined);
    }

    return {
      meetingId,
      userId: participantUserId,
      isMuted: true,
    };
  }

  async updatePermissions(
    meetingId: string,
    requesterId: string,
    dto: UpdateMeetingPermissionsDto,
  ) {
    const meeting = await this.findOne(meetingId, requesterId);

    if (meeting.hostId !== requesterId) {
      throw new ForbiddenException(
        "Only the host can update meeting permissions",
      );
    }

    if (!this.meetingsGateway) {
      return {
        allowScreenShare: dto.allowScreenShare ?? true,
        allowChat: dto.allowChat ?? true,
        allowUnmute: dto.allowUnmute ?? true,
      };
    }

    return this.meetingsGateway.updatePermissions(meetingId, dto, requesterId);
  }
}
