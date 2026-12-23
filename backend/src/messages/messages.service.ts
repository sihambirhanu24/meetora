import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ServiceUnavailableException,
  Optional,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { AccountStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { SendMessageDto } from './dto/send-message.dto';
import { UpdateConversationDto } from './dto/update-conversation.dto';
import { UpdateParticipantDto } from './dto/update-participant.dto';
import { AddParticipantsDto } from './dto/add-participants.dto';
import {
  EditMessageDto,
  ToggleReactionDto,
  ForwardMessageDto,
} from './dto/message-actions.dto';
import { MessagesGateway } from './messages.gateway';
import {
  AttachmentStorageService,
  MAX_ATTACHMENTS_PER_MESSAGE,
} from './attachment-storage.service';
import { validateAttachmentUpload } from './attachment-validator';

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}${'*'.repeat(Math.min(Math.max(local.length - visible.length, 2), 4))}@${domain}`;
}

@Injectable()
export class MessagesService {
  constructor(
    private prisma: PrismaService,
    @Optional() private messagesGateway?: MessagesGateway,
    @Optional() private attachmentStorage?: AttachmentStorageService,
  ) {}

  // ==================== PEOPLE DISCOVERY & TEAMMATES (NO MOCK USERS, PRIVACY-SAFE) ====================

  async searchContacts(
    userId: string,
    rawQuery?: string,
    scope: 'all' | 'teammates' | 'people' = 'all',
  ) {
    const query = typeof rawQuery === 'string' ? rawQuery.trim() : '';
    const queryLower = query.toLowerCase();
    if (query.length > 100) {
      throw new BadRequestException('Search query must be 100 characters or fewer');
    }

    // 1. Gather caller's active workspace memberships
    const myMemberships = await this.prisma.workspaceMember.findMany({
      where: { userId },
      select: {
        workspaceId: true,
        workspace: { select: { id: true, name: true } },
      },
    });
    const myWorkspaceIds = myMemberships.map((m) => m.workspaceId);
    const myWorkspaceNames = new Map(
      myMemberships.map((m) => [m.workspaceId, m.workspace.name]),
    );

    // 2. Gather caller's active direct conversations (for quick open + teammate detection)
    const myDirectConvs = await this.prisma.conversation.findMany({
      where: {
        type: 'direct',
        participants: { some: { userId, leftAt: null } },
      },
      select: {
        id: true,
        participants: {
          where: { leftAt: null },
          select: { userId: true },
        },
      },
    });
    const directConvByPeerId = new Map<string, string>();
    for (const conv of myDirectConvs) {
      if (conv.participants.length === 2) {
        const peer = conv.participants.find((p) => p.userId !== userId);
        if (peer) directConvByPeerId.set(peer.userId, conv.id);
      }
    }

    // 3. Gather pending workspace invitations sent by caller's workspaces or received by caller
    const caller = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    const pendingInvites = await this.prisma.workspaceInvitation.findMany({
      where: {
        status: 'pending',
        expiresAt: { gt: new Date() },
        OR: [
          ...(myWorkspaceIds.length > 0
            ? [{ workspaceId: { in: myWorkspaceIds } }]
            : []),
          ...(caller?.email ? [{ email: caller.email.toLowerCase() }] : []),
        ],
      },
      select: {
        id: true,
        email: true,
        workspaceId: true,
        inviterId: true,
        workspace: { select: { name: true } },
      },
    });

    const teammateScopeWhere: any = {
      id: { not: userId },
      accountStatus: { in: [AccountStatus.ACTIVE, AccountStatus.UNVERIFIED] },
      OR: [
        ...(myWorkspaceIds.length > 0
          ? [
              {
                workspaceMemberships: {
                  some: { workspaceId: { in: myWorkspaceIds } },
                },
              },
            ]
          : []),
        {
          conversationParticipants: {
            some: {
              leftAt: null,
              conversation: {
                participants: { some: { userId, leftAt: null } },
              },
            },
          },
        },
      ],
    };

    const discoverableWhere: any = {
      id: { not: userId },
      accountStatus: { in: [AccountStatus.ACTIVE, AccountStatus.UNVERIFIED] },
    };

    const baseWhere =
      scope === 'teammates' ? teammateScopeWhere : discoverableWhere;

    const where: any = query
      ? {
          AND: [
            baseWhere,
            {
              OR: [
                { firstName: { contains: query, mode: 'insensitive' } },
                { lastName: { contains: query, mode: 'insensitive' } },
                { email: { contains: query, mode: 'insensitive' } },
                { jobTitle: { contains: query, mode: 'insensitive' } },
              ],
            },
          ],
        }
      : baseWhere;

    const users = await this.prisma.user.findMany({
      where,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        jobTitle: true,
        profileImage: true,
        emailVerified: true,
        workspaceMemberships:
          myWorkspaceIds.length > 0
            ? {
                where: { workspaceId: { in: myWorkspaceIds } },
                select: { workspaceId: true },
              }
            : false,
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      take: 30,
    });

    const enriched = users.map((u) => {
      const memberships = Array.isArray((u as any).workspaceMemberships)
        ? ((u as any).workspaceMemberships as Array<{ workspaceId: string }>)
        : [];
      const mutualWorkspaces = memberships
        .map((m) => ({
          id: m.workspaceId,
          name: myWorkspaceNames.get(m.workspaceId) || 'Workspace',
        }))
        .filter((w) => Boolean(w.name));
      const existingDirectConversationId = directConvByPeerId.get(u.id) ?? null;
      const isTeammate =
        mutualWorkspaces.length > 0 || Boolean(existingDirectConversationId);
      const emailLower = (u.email || '').toLowerCase();
      const exactEmailMatch = Boolean(queryLower && queryLower === emailLower);

      const matchedInvite = pendingInvites.find((inv) => {
        if (inv.email.toLowerCase() === emailLower) return true;
        if (caller?.email && inv.inviterId === u.id && inv.email.toLowerCase() === caller.email.toLowerCase()) {
          return true;
        }
        return false;
      });

      const pendingInvitation = matchedInvite
        ? {
            id: matchedInvite.id,
            workspaceId: matchedInvite.workspaceId,
            workspaceName: matchedInvite.workspace.name,
            direction:
              caller?.email &&
              matchedInvite.email.toLowerCase() === caller.email.toLowerCase()
                ? ('received' as const)
                : ('sent' as const),
          }
        : null;

      return {
        id: u.id,
        firstName: u.firstName,
        lastName: u.lastName,
        jobTitle: u.jobTitle,
        profileImage: u.profileImage,
        // Privacy safeguard: expose full email only to mutual teammates or exact-email searches
        email: isTeammate || exactEmailMatch ? u.email : maskEmail(u.email),
        emailMasked: !(isTeammate || exactEmailMatch),
        isVerified: Boolean(u.emailVerified),
        isOnline: this.messagesGateway?.isUserOnline?.(u.id) ?? false,
        relationship: isTeammate ? ('teammate' as const) : ('discoverable' as const),
        mutualWorkspaces,
        existingDirectConversationId,
        pendingInvitation,
      };
    });

    if (scope === 'people') {
      return enriched.filter((u) => u.relationship === 'discoverable');
    }

    // Sort teammates first, then online users, then alphabetical
    return enriched.sort((a, b) => {
      if (a.relationship !== b.relationship) {
        return a.relationship === 'teammate' ? -1 : 1;
      }
      if (a.isOnline !== b.isOnline) {
        return a.isOnline ? -1 : 1;
      }
      return `${a.firstName} ${a.lastName}`.localeCompare(
        `${b.firstName} ${b.lastName}`,
      );
    });
  }

  // ==================== CONVERSATIONS ====================

  async createConversation(userId: string, dto: CreateConversationDto) {
    // Validate type-specific requirements
    if (dto.type === 'channel' && !dto.workspaceId) {
      throw new BadRequestException('Workspace ID is required for channels');
    }

    if (dto.type === 'channel' && !dto.name) {
      throw new BadRequestException('Channel name is required');
    }

    if (dto.type === 'direct' && dto.participantIds.length !== 1) {
      throw new BadRequestException(
        'Direct conversations must have exactly one other participant',
      );
    }

    // Deduplicate and forbid explicitly adding self
    const uniqueParticipantIds = Array.from(
      new Set(dto.participantIds.filter((pid) => pid && pid !== userId)),
    );
    if (uniqueParticipantIds.length === 0) {
      throw new BadRequestException(
        'At least one other participant is required',
      );
    }

    // Verify all referenced users exist
    const existingUsersCount = await this.prisma.user.count({
      where: { id: { in: uniqueParticipantIds } },
    });
    if (existingUsersCount !== uniqueParticipantIds.length) {
      throw new BadRequestException('One or more participants do not exist');
    }

    // For channels OR workspace-scoped group chats, verify creator AND all added participants belong to the workspace
    if ((dto.type === 'channel' || dto.type === 'group') && dto.workspaceId) {
      const membership = await this.prisma.workspaceMember.findFirst({
        where: {
          workspaceId: dto.workspaceId,
          userId,
        },
      });

      if (!membership) {
        throw new ForbiddenException('You are not a member of this workspace');
      }

      const memberCount = await this.prisma.workspaceMember.count({
        where: {
          workspaceId: dto.workspaceId,
          userId: { in: uniqueParticipantIds },
        },
      });
      if (memberCount !== uniqueParticipantIds.length) {
        throw new ForbiddenException(
          `All ${dto.type} participants must be members of this workspace`,
        );
      }
    }

    // Check if direct conversation already exists
    if (dto.type === 'direct') {
      const existingConversation = await this.findExistingDirectConversation(
        userId,
        uniqueParticipantIds[0],
      );
      if (existingConversation) {
        return existingConversation;
      }
    }

    // Create conversation with participants
    const conversation = await this.prisma.conversation.create({
      data: {
        type: dto.type,
        workspaceId: dto.workspaceId,
        name: dto.name,
        description: dto.description,
        isPrivate: dto.isPrivate ?? false,
        createdById: userId,
        participants: {
          create: [
            {
              userId,
              role: dto.type === 'channel' ? 'admin' : 'member',
            },
            ...uniqueParticipantIds.map((participantId) => ({
              userId: participantId,
              role: 'member',
            })),
          ],
        },
      },
      include: {
        participants: {
          include: {
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                profileImage: true,
                jobTitle: true,
              },
            },
          },
        },
        createdBy: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            profileImage: true,
          },
        },
      },
    });

    const participantIds = conversation.participants.map((p) => p.userId);
    this.messagesGateway?.emitConversationCreated(participantIds, conversation);

    return conversation;
  }

  async findExistingDirectConversation(userId1: string, userId2: string) {
    const conversations = await this.prisma.conversation.findMany({
      where: {
        type: 'direct',
        participants: {
          some: {
            userId: userId1,
          },
        },
      },
      include: {
        participants: {
          include: {
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                profileImage: true,
                jobTitle: true,
              },
            },
          },
        },
      },
    });

    // Find the conversation where both users are active participants (exact count 2)
    return conversations.find((conv) => {
      const activeIds = conv.participants
        .filter((p) => p.leftAt === null)
        .map((p) => p.userId);
      return (
        activeIds.length === 2 &&
        activeIds.includes(userId1) &&
        activeIds.includes(userId2)
      );
    });
  }

  async getUserConversations(userId: string, workspaceId?: string) {
    if (workspaceId) {
      const membership = await this.prisma.workspaceMember.findFirst({
        where: { workspaceId, userId },
      });
      if (!membership) {
        throw new ForbiddenException('You are not a member of this workspace');
      }
    }

    const where: any = {
      participants: {
        some: {
          userId,
          leftAt: null,
        },
      },
    };

    if (workspaceId) {
      where.workspaceId = workspaceId;
    }

    const conversations = await this.prisma.conversation.findMany({
      where,
      include: {
        participants: {
          where: {
            leftAt: null,
          },
          include: {
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                profileImage: true,
                jobTitle: true,
              },
            },
          },
        },
        messages: {
          orderBy: {
            createdAt: 'desc',
          },
          take: 1,
          include: {
            sender: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
              },
            },
          },
        },
      },
      orderBy: {
        lastMessageAt: 'desc',
      },
    });

    // Calculate unread counts with one grouped query instead of one query per conversation.
    const conversationIds = conversations.map((conv) => conv.id);
    const unreadRows =
      conversationIds.length > 0
        ? await this.prisma.$queryRaw<Array<{ conversationId: string; unreadCount: number }>>(
            Prisma.sql`
              SELECT m."conversationId" AS "conversationId",
                     COUNT(*)::int AS "unreadCount"
              FROM "messages" m
              INNER JOIN "conversation_participants" cp
                ON cp."conversationId" = m."conversationId"
               AND cp."userId" = ${userId}
               AND cp."leftAt" IS NULL
              WHERE m."conversationId" IN (${Prisma.join(conversationIds)})
                AND m."isDeleted" = false
                AND m."senderId" <> ${userId}
                AND m."createdAt" > COALESCE(cp."lastReadAt", TIMESTAMP '1970-01-01 00:00:00')
              GROUP BY m."conversationId"
            `,
          )
        : [];
    const unreadByConversation = new Map(
      unreadRows.map((row) => [row.conversationId, Number(row.unreadCount)]),
    );

    const conversationsWithUnread = conversations.map((conv) => {
      const participant = conv.participants.find((p) => p.userId === userId);
      return {
        ...conv,
        unreadCount: unreadByConversation.get(conv.id) ?? 0,
        currentUserParticipant: participant,
      };
    });

    return conversationsWithUnread;
  }

  async getConversation(userId: string, conversationId: string) {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        participants: {
          where: {
            leftAt: null,
          },
          include: {
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                profileImage: true,
                jobTitle: true,
              },
            },
          },
        },
        createdBy: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }

    // Check if user is a participant
    const isParticipant = conversation.participants.some(
      (p) => p.userId === userId,
    );

    if (!isParticipant) {
      throw new ForbiddenException(
        'You do not have access to this conversation',
      );
    }

    return conversation;
  }

  async updateConversation(
    userId: string,
    conversationId: string,
    dto: UpdateConversationDto,
  ) {
    const conversation = await this.getConversation(userId, conversationId);

    // Only channel admins or conversation creator can update
    const participant = conversation.participants.find((p) => p.userId === userId);

    if (
      conversation.type === 'channel' &&
      participant?.role !== 'admin' &&
      conversation.createdById !== userId
    ) {
      throw new ForbiddenException(
        'Only channel admins can update the channel',
      );
    }

    if (conversation.type !== 'channel') {
      throw new BadRequestException(
        'Only channels can be updated',
      );
    }

    return this.prisma.conversation.update({
      where: { id: conversationId },
      data: {
        name: dto.name,
        description: dto.description,
        isPrivate: dto.isPrivate,
      },
      include: {
        participants: {
          include: {
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                profileImage: true,
              },
            },
          },
        },
      },
    });
  }

  async deleteConversation(userId: string, conversationId: string) {
    const conversation = await this.getConversation(userId, conversationId);

    // Only creator can delete
    if (conversation.createdById !== userId) {
      throw new ForbiddenException('Only the creator can delete this conversation');
    }

    await this.prisma.conversation.delete({
      where: { id: conversationId },
    });

    return { message: 'Conversation deleted successfully' };
  }

  // ==================== PARTICIPANTS ====================

  async addParticipants(
    userId: string,
    conversationId: string,
    dto: AddParticipantsDto,
  ) {
    const conversation = await this.getConversation(userId, conversationId);

    // Only admins can add participants to channels
    if (conversation.type === 'channel') {
      const participant = conversation.participants.find(
        (p) => p.userId === userId,
      );
      if (participant?.role !== 'admin') {
        throw new ForbiddenException(
          'Only channel admins can add participants',
        );
      }
    }

    // Cannot add participants to direct messages
    if (conversation.type === 'direct') {
      throw new BadRequestException(
        'Cannot add participants to direct messages',
      );
    }

    const uniqueUserIds = Array.from(new Set(dto.userIds));
    if (uniqueUserIds.length === 0) {
      throw new BadRequestException('At least one user ID is required');
    }

    // For workspace channels, verify all added users are members of that workspace
    if (conversation.type === 'channel' && conversation.workspaceId) {
      const memberCount = await this.prisma.workspaceMember.count({
        where: {
          workspaceId: conversation.workspaceId,
          userId: { in: uniqueUserIds },
        },
      });
      if (memberCount !== uniqueUserIds.length) {
        throw new ForbiddenException(
          'All channel participants must be members of this workspace',
        );
      }
    }

    // Upsert participants so re-adding someone who previously left succeeds cleanly
    const newParticipants = await Promise.all(
      uniqueUserIds.map((participantUserId) =>
        this.prisma.conversationParticipant.upsert({
          where: {
            conversationId_userId: {
              conversationId,
              userId: participantUserId,
            },
          },
          update: {
            leftAt: null,
          },
          create: {
            conversationId,
            userId: participantUserId,
            role: 'member',
          },
          include: {
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                profileImage: true,
              },
            },
          },
        }),
      ),
    );

    return newParticipants;
  }

  async removeParticipant(
    userId: string,
    conversationId: string,
    participantUserId: string,
  ) {
    const conversation = await this.getConversation(userId, conversationId);

    // Check permissions
    const isAdmin = conversation.participants.find(
      (p) => p.userId === userId && p.role === 'admin',
    );

    const isSelf = userId === participantUserId;

    if (!isAdmin && !isSelf) {
      throw new ForbiddenException(
        'You do not have permission to remove this participant',
      );
    }

    // Cannot remove creator from channel
    if (conversation.createdById === participantUserId) {
      throw new BadRequestException('Cannot remove the channel creator');
    }

    // Mark as left instead of deleting
    await this.prisma.conversationParticipant.updateMany({
      where: {
        conversationId,
        userId: participantUserId,
      },
      data: {
        leftAt: new Date(),
      },
    });

    return { message: 'Participant removed successfully' };
  }

  async updateParticipant(
    userId: string,
    conversationId: string,
    participantUserId: string,
    dto: UpdateParticipantDto,
  ) {
    const conversation = await this.getConversation(userId, conversationId);

    // User can only update their own participant record for mute/pin
    // Only admins can change roles
    const isSelf = userId === participantUserId;
    const isAdmin = conversation.participants.find(
      (p) => p.userId === userId && p.role === 'admin',
    );

    if (dto.role && !isAdmin) {
      throw new ForbiddenException('Only admins can change participant roles');
    }

    if (dto.role && conversation.createdById === participantUserId) {
      throw new ForbiddenException('Cannot change the role of the creator');
    }

    // Personal preferences/read state can only be updated by the user themselves
    if (
      !isSelf &&
      (dto.isMuted !== undefined ||
        dto.isPinned !== undefined ||
        dto.lastReadAt !== undefined)
    ) {
      throw new ForbiddenException(
        'You can only update your own mute, pin, or read settings',
      );
    }

    if (!isSelf && !isAdmin) {
      throw new ForbiddenException(
        'You do not have permission to update this participant',
      );
    }

    const participant = await this.prisma.conversationParticipant.findFirst({
      where: {
        conversationId,
        userId: participantUserId,
      },
    });

    if (!participant) {
      throw new NotFoundException('Participant not found');
    }

    return this.prisma.conversationParticipant.update({
      where: { id: participant.id },
      data: {
        role: dto.role,
        isMuted: dto.isMuted,
        isPinned: dto.isPinned,
        lastReadAt: dto.lastReadAt ? new Date(dto.lastReadAt) : undefined,
      },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            profileImage: true,
          },
        },
      },
    });
  }

  // ==================== MESSAGES ====================

  async sendMessage(
    userId: string,
    conversationId: string,
    dto: SendMessageDto,
  ) {
    const conversation = await this.getConversation(userId, conversationId);

    // Verify user is a participant
    const isParticipant = conversation.participants.some(
      (p) => p.userId === userId,
    );

    if (!isParticipant) {
      throw new ForbiddenException('You are not a participant in this conversation');
    }

    // If replying, verify parent message exists
    if (dto.parentMessageId) {
      const parentMessage = await this.prisma.message.findUnique({
        where: { id: dto.parentMessageId },
      });

      if (!parentMessage || parentMessage.conversationId !== conversationId) {
        throw new BadRequestException('Invalid parent message');
      }
    }

    const trimmedContent = dto.content?.trim();
    if (!trimmedContent) {
      throw new BadRequestException('Message content cannot be empty');
    }

    // Create message
    const message = await this.prisma.message.create({
      data: {
        conversationId,
        senderId: userId,
        content: trimmedContent,
        type: dto.type || 'text',
        parentMessageId: dto.parentMessageId,
        metadata: dto.metadata,
      },
      include: {
        sender: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            profileImage: true,
          },
        },
        parentMessage: {
          include: {
            sender: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
              },
            },
          },
        },
      },
    });

    // Update conversation lastMessageAt
    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: {
        lastMessageAt: message.createdAt,
      },
    });

    // Real-time fanout via Socket.IO to room + every active participant's personal room
    const participantUserIds = conversation.participants.map((p) => p.userId);
    this.messagesGateway?.emitNewMessage(
      conversationId,
      participantUserIds,
      message,
      dto.clientTempId,
    );

    return message;
  }

  async getMessages(
    userId: string,
    conversationId: string,
    limit: number = 50,
    before?: string,
    after?: string,
  ) {
    // Verify access
    await this.getConversation(userId, conversationId);

    const where: any = {
      conversationId,
      isDeleted: false,
    };

    if (before) {
      const beforeMessage = await this.prisma.message.findUnique({
        where: { id: before },
      });
      if (!beforeMessage || beforeMessage.conversationId !== conversationId) {
        throw new BadRequestException('Invalid pagination cursor');
      }
      where.createdAt = {
        lt: beforeMessage.createdAt,
      };
    }

    if (after) {
      const afterDate = new Date(after);
      if (Number.isNaN(afterDate.getTime())) {
        throw new BadRequestException("Invalid 'after' timestamp");
      }
      where.createdAt = {
        ...(where.createdAt || {}),
        gt: afterDate,
      };
    }

    const messages = await this.prisma.message.findMany({
      where,
      orderBy: {
        createdAt: after ? 'asc' : 'desc',
      },
      take: limit,
      include: {
        sender: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            profileImage: true,
          },
        },
        parentMessage: {
          include: {
            sender: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
              },
            },
          },
        },
      },
    });

    return after ? messages : messages.reverse(); // Chronological order
  }

  async deleteMessage(userId: string, messageId: string) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      include: {
        conversation: true,
      },
    });

    if (!message) {
      throw new NotFoundException('Message not found');
    }

    // Only sender can delete their message
    if (message.senderId !== userId) {
      throw new ForbiddenException('You can only delete your own messages');
    }

    // Verify sender is still an active participant in the conversation
    await this.getConversation(userId, message.conversationId);

    // Soft delete
    await this.prisma.message.update({
      where: { id: messageId },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
      },
    });

    this.messagesGateway?.emitMessageDeleted(
      message.conversationId,
      messageId,
      userId,
    );

    return { message: 'Message deleted successfully', messageId };
  }

  async markAsRead(userId: string, conversationId: string) {
    // Verify access
    await this.getConversation(userId, conversationId);

    // Update participant's lastReadAt
    const participant = await this.prisma.conversationParticipant.findFirst({
      where: {
        conversationId,
        userId,
      },
    });

    if (!participant) {
      throw new NotFoundException('Participant record not found');
    }

    const lastReadAt = new Date();
    await this.prisma.conversationParticipant.update({
      where: { id: participant.id },
      data: {
        lastReadAt,
      },
    });

    const lastReadAtIso = lastReadAt.toISOString();
    this.messagesGateway?.emitReadReceipt(conversationId, userId, lastReadAtIso);

    return {
      message: 'Conversation marked as read',
      conversationId,
      userId,
      lastReadAt: lastReadAtIso,
    };
  }

  // ==================== PHASE 2: EDIT MESSAGE ====================

  async editMessage(
    userId: string,
    messageId: string,
    dto: EditMessageDto,
  ) {
    // Find message and verify ownership (active participants only)
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      include: {
        conversation: {
          include: {
            participants: {
              where: { userId, leftAt: null },
            },
          },
        },
      },
    });

    if (!message || message.isDeleted) {
      throw new NotFoundException('Message not found');
    }

    // Verify user is in conversation
    if (message.conversation.participants.length === 0) {
      throw new ForbiddenException('Not a participant in this conversation');
    }

    // Verify message ownership
    if (message.senderId !== userId) {
      throw new ForbiddenException('You can only edit your own messages');
    }

    // Update message
    const updated = await this.prisma.message.update({
      where: { id: messageId },
      data: {
        content: dto.content,
        isEdited: true,
        editedAt: new Date(),
      },
      include: {
        sender: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            profileImage: true,
          },
        },
        parentMessage: {
          include: {
            sender: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
              },
            },
          },
        },
      },
    });

    // Emit socket event
    this.messagesGateway?.emitMessageEdited(updated);

    return updated;
  }

  // ==================== PHASE 2: TOGGLE REACTION ====================

  async toggleReaction(
    userId: string,
    messageId: string,
    dto: ToggleReactionDto,
  ) {
    // Find message and verify access (active participants only)
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      include: {
        conversation: {
          include: {
            participants: {
              where: { userId, leftAt: null },
            },
          },
        },
      },
    });

    if (!message || message.isDeleted) {
      throw new NotFoundException('Message not found');
    }

    if (message.conversation.participants.length === 0) {
      throw new ForbiddenException('Not a participant in this conversation');
    }

    // Check if reaction already exists
    const existing = await this.prisma.messageReaction.findFirst({
      where: {
        messageId,
        userId,
        emoji: dto.emoji,
      },
    });

    if (existing) {
      // Remove reaction
      await this.prisma.messageReaction.delete({
        where: { id: existing.id },
      });

      this.messagesGateway?.emitReactionRemoved(
        message.conversationId,
        messageId,
        userId,
        dto.emoji,
      );

      return { message: 'Reaction removed', action: 'removed' };
    } else {
      // Add reaction
      const reaction = await this.prisma.messageReaction.create({
        data: {
          messageId,
          userId,
          emoji: dto.emoji,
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

      this.messagesGateway?.emitReactionAdded(
        message.conversationId,
        messageId,
        reaction,
      );

      return { message: 'Reaction added', action: 'added', reaction };
    }
  }

  // ==================== PHASE 5: FORWARD MESSAGE ====================

  async forwardMessage(
    userId: string,
    messageId: string,
    dto: ForwardMessageDto,
  ) {
    // Find original message and verify access (active participants only)
    const original = await this.prisma.message.findUnique({
      where: { id: messageId },
      include: {
        conversation: {
          include: {
            participants: {
              where: { userId, leftAt: null },
            },
          },
        },
        sender: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    if (!original || original.isDeleted) {
      throw new NotFoundException('Message not found');
    }

    if (original.conversation.participants.length === 0) {
      throw new ForbiddenException(
        'Not a participant in the source conversation',
      );
    }

    const uniqueTargetIds = Array.from(new Set(dto.targetConversationIds));

    // Verify user has access to all target conversations
    const targetConversations = await this.prisma.conversation.findMany({
      where: {
        id: { in: uniqueTargetIds },
        participants: {
          some: {
            userId,
            leftAt: null,
          },
        },
      },
      include: {
        participants: true,
      },
    });

    if (targetConversations.length !== uniqueTargetIds.length) {
      throw new ForbiddenException(
        'You do not have access to one or more target conversations',
      );
    }

    // Create forwarded messages
    const forwardedMessages = await Promise.all(
      targetConversations.map(async (targetConv) => {
        const metadata = original.metadata
          ? { ...(original.metadata as any) }
          : {};
        metadata.forwarded = {
          originalMessageId: original.id,
          originalSender: {
            id: original.sender.id,
            name: `${original.sender.firstName} ${original.sender.lastName}`,
          },
          originalTimestamp: original.createdAt,
        };

        const forwarded = await this.prisma.message.create({
          data: {
            conversationId: targetConv.id,
            senderId: userId,
            content: original.content,
            type: original.type,
            metadata,
          },
          include: {
            sender: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                profileImage: true,
              },
            },
          },
        });

        // Emit socket event
        this.messagesGateway?.emitMessage(forwarded);

        // Update conversation lastMessageAt
        await this.prisma.conversation.update({
          where: { id: targetConv.id },
          data: { lastMessageAt: new Date() },
        });

        return forwarded;
      }),
    );

    return {
      message: 'Message forwarded',
      forwardedMessages,
    };
  }

  // ==================== PHASE 7: PIN MESSAGE ====================

  async pinMessage(
    userId: string,
    conversationId: string,
    messageId: string,
  ) {
    // Verify access to conversation
    await this.getConversation(userId, conversationId);

    // Verify message belongs to conversation
    const message = await this.prisma.message.findUnique({
      where: {
        id: messageId,
        conversationId,
      },
    });

    if (!message || message.isDeleted) {
      throw new NotFoundException(
        'Message not found in this conversation',
      );
    }

    // Check if already pinned
    const existing = await this.prisma.pinnedMessage.findUnique({
      where: {
        conversationId_messageId: {
          conversationId,
          messageId,
        },
      },
    });

    if (existing) {
      return { message: 'Message already pinned', pinned: true };
    }

    // Pin message
    const pinned = await this.prisma.pinnedMessage.create({
      data: {
        conversationId,
        messageId,
        pinnedById: userId,
      },
      include: {
        message: {
          include: {
            sender: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                profileImage: true,
              },
            },
          },
        },
      },
    });

    // Emit socket event
    this.messagesGateway?.emitConversationUpdated(conversationId);

    return { message: 'Message pinned', pinned: true, data: pinned };
  }

  async unpinMessage(
    userId: string,
    conversationId: string,
    messageId: string,
  ) {
    // Verify access to conversation
    await this.getConversation(userId, conversationId);

    // Find pinned message
    const pinned = await this.prisma.pinnedMessage.findUnique({
      where: {
        conversationId_messageId: {
          conversationId,
          messageId,
        },
      },
    });

    if (!pinned) {
      return { message: 'Message not pinned', pinned: false };
    }

    // Unpin message
    await this.prisma.pinnedMessage.delete({
      where: { id: pinned.id },
    });

    // Emit socket event
    this.messagesGateway?.emitConversationUpdated(conversationId);

    return { message: 'Message unpinned', pinned: false };
  }

  // ==================== ATTACHMENTS ====================

  async uploadAttachments(
    userId: string,
    conversationId: string,
    files: Array<Express.Multer.File>,
  ) {
    // 1. Verify user has access to conversation
    const participation = await this.prisma.conversationParticipant.findFirst({
      where: { conversationId, userId, leftAt: null },
    });
    if (!participation) {
      throw new ForbiddenException('Access denied: not a member of this conversation');
    }

    if (!this.attachmentStorage) {
      throw new ServiceUnavailableException(
        'Attachment storage is not configured on this server.',
      );
    }
    this.attachmentStorage.assertEnabled();

    if (!files || files.length === 0) {
      throw new BadRequestException('No files uploaded');
    }
    if (files.length > MAX_ATTACHMENTS_PER_MESSAGE) {
      throw new BadRequestException(
        `Maximum ${MAX_ATTACHMENTS_PER_MESSAGE} attachments per upload`,
      );
    }

    // 2. Validate ALL files before writing any bytes to disk
    const validatedFiles = files.map((file) => {
      const validation = validateAttachmentUpload(
        file.originalname,
        file.buffer,
        file.mimetype,
      );
      if (validation.ok === false) {
        throw new BadRequestException(validation.error);
      }
      return { file, info: validation.info };
    });

    // 3. Persist validated files to isolated storage (track keys for rollback)
    const savedKeys: string[] = [];
    const storedRecords: Array<{
      id: string;
      storageKey: string;
      fileName: string;
      fileSize: number;
      mimeType: string;
      kind: string;
    }> = [];

    try {
      for (const { file, info } of validatedFiles) {
        const { storageKey, sizeBytes } = await this.attachmentStorage.saveBuffer(
          conversationId,
          info.ext,
          file.buffer,
        );
        savedKeys.push(storageKey);
        storedRecords.push({
          id: crypto.randomUUID(),
          storageKey,
          fileName: info.safeOriginalName,
          fileSize: sizeBytes,
          mimeType: info.mimeType,
          kind: info.kind,
        });
      }

      // 4. Create parent message + attachment metadata atomically so FK is always valid
      const messageType = storedRecords.every((r) => r.kind === 'image')
        ? 'image'
        : 'file';
      const summaryContent = storedRecords
        .map((r) => r.fileName)
        .join(', ')
        .slice(0, 1000);

      const attachmentResults = storedRecords.map((r) => ({
        id: r.id,
        fileName: r.fileName,
        fileSize: r.fileSize,
        mimeType: r.mimeType,
        kind: r.kind,
        url: `/api/messages/attachments/${r.id}`,
      }));

      const createdMessage = await this.prisma.$transaction(async (tx) => {
        const msg = await tx.message.create({
          data: {
            conversationId,
            senderId: userId,
            content: summaryContent || 'Attachment',
            type: messageType,
            metadata: { attachments: attachmentResults },
          },
          include: {
            sender: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                profileImage: true,
              },
            },
          },
        });

        await tx.messageAttachment.createMany({
          data: storedRecords.map((r) => ({
            id: r.id,
            messageId: msg.id,
            storageKey: r.storageKey,
            fileName: r.fileName,
            fileSize: r.fileSize,
            mimeType: r.mimeType,
            kind: r.kind,
          })),
        });

        await tx.conversation.update({
          where: { id: conversationId },
          data: { lastMessageAt: new Date() },
        });

        return msg;
      });

      this.messagesGateway?.emitMessage(createdMessage);

      return { message: createdMessage, attachments: attachmentResults };
    } catch (error) {
      // Remove any files written before the failure to prevent orphans
      for (const key of savedKeys) {
        await this.attachmentStorage.delete(key).catch(() => undefined);
      }
      throw error;
    }
  }

  async downloadAttachment(userId: string, attachmentId: string) {
    // 1. Find attachment and ensure parent message is not deleted
    const attachment = await this.prisma.messageAttachment.findUnique({
      where: { id: attachmentId },
      include: {
        message: {
          include: {
            conversation: {
              include: {
                participants: {
                  where: { userId, leftAt: null },
                },
              },
            },
          },
        },
      },
    });

    if (!attachment || attachment.message.isDeleted) {
      throw new NotFoundException('Attachment not found');
    }

    // 2. Verify access (user must be active participant)
    if (attachment.message.conversation.participants.length === 0) {
      throw new ForbiddenException('Access denied: not a member of this conversation');
    }

    // 3. Stream file from injected storage service
    if (!this.attachmentStorage) {
      throw new ServiceUnavailableException(
        'Attachment storage is not configured on this server.',
      );
    }
    const fileExists = await this.attachmentStorage.exists(attachment.storageKey);
    if (!fileExists) {
      throw new NotFoundException('Attachment file not found');
    }
    const stream = this.attachmentStorage.openReadStream(attachment.storageKey);

    return {
      stream,
      fileName: attachment.fileName,
      mimeType: attachment.mimeType,
      kind: attachment.kind,
    };
  }
}
