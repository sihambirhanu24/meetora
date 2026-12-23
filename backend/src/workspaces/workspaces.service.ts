import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Optional,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { EmailService } from "../email/email.service";
import { NotificationsService } from "../notifications/notifications.service";
import { CreateWorkspaceDto } from "./dto/create-workspace.dto";
import { UpdateWorkspaceDto } from "./dto/update-workspace.dto";
import { InviteMemberDto } from "./dto/invite-member.dto";
import { UpdateMemberRoleDto } from "./dto/update-member-role.dto";
import { RespondInvitationDto } from "./dto/respond-invitation.dto";
import { generateOpaqueToken, hashToken } from "../auth/utils/token.util";

@Injectable()
export class WorkspacesService {
  constructor(
    private prisma: PrismaService,
    private emailService: EmailService,
    @Optional() private notificationsService?: NotificationsService,
  ) {}

  // Generate a unique slug from workspace name
  private async generateSlug(name: string, attempt = 0): Promise<string> {
    if (attempt > 25) {
      return `workspace-${generateOpaqueToken(6)}`;
    }

    const base =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "workspace";

    const slug = attempt > 0 ? `${base}-${attempt}` : base;

    const existing = await this.prisma.workspace.findUnique({
      where: { slug },
    });

    if (existing) {
      return this.generateSlug(name, attempt + 1);
    }

    return slug;
  }

  // Create a new workspace
  async create(userId: string, createWorkspaceDto: CreateWorkspaceDto) {
    const slug =
      createWorkspaceDto.slug ||
      (await this.generateSlug(createWorkspaceDto.name));

    // Check if slug is already taken
    if (createWorkspaceDto.slug) {
      const existing = await this.prisma.workspace.findUnique({
        where: { slug },
      });
      if (existing) {
        throw new ConflictException("Workspace slug is already taken");
      }
    }

    const workspace = await this.prisma.workspace.create({
      data: {
        name: createWorkspaceDto.name,
        description: createWorkspaceDto.description,
        slug,
        isPublic: createWorkspaceDto.isPublic ?? false,
        ownerId: userId,
        members: {
          create: {
            userId,
            role: "owner",
          },
        },
      },
      include: {
        owner: this.getUserSelect(),
        members: {
          include: {
            user: this.getUserSelect(),
          },
        },
        _count: {
          select: {
            members: true,
          },
        },
      },
    });

    return this.sanitizeWorkspace(workspace);
  }

  // Get all workspaces for a user
  async findAll(userId: string) {
    const workspaces = await this.prisma.workspace.findMany({
      where: {
        members: {
          some: {
            userId,
          },
        },
      },
      include: {
        owner: this.getUserSelect(),
        members: {
          where: {
            userId,
          },
          select: {
            role: true,
          },
        },
        _count: {
          select: {
            members: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return workspaces.map((workspace) => ({
      ...this.sanitizeWorkspace(workspace),
      myRole: workspace.members[0]?.role || null,
      memberCount: workspace._count.members,
    }));
  }

  // Get a single workspace by ID
  async findOne(workspaceId: string, userId: string) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      include: {
        owner: this.getUserSelect(),
        members: {
          include: {
            user: this.getUserSelect(),
          },
          orderBy: {
            joinedAt: "desc",
          },
        },
        _count: {
          select: {
            members: true,
            invitations: true,
          },
        },
      },
    });

    if (!workspace) {
      throw new NotFoundException("Workspace not found");
    }

    // Check if user is a member
    const membership = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId,
        },
      },
    });

    if (!membership) {
      throw new ForbiddenException("You are not a member of this workspace");
    }

    return {
      ...this.sanitizeWorkspace(workspace),
      myRole: membership.role,
      memberCount: workspace._count.members,
      invitationCount: workspace._count.invitations,
    };
  }

  // Update workspace
  async update(
    workspaceId: string,
    userId: string,
    updateWorkspaceDto: UpdateWorkspaceDto,
  ) {
    await this.checkPermission(workspaceId, userId, ["owner", "admin"]);

    const workspace = await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: updateWorkspaceDto,
      include: {
        owner: this.getUserSelect(),
        _count: {
          select: {
            members: true,
          },
        },
      },
    });

    return this.sanitizeWorkspace(workspace);
  }

  // Delete workspace
  async remove(workspaceId: string, userId: string) {
    await this.checkPermission(workspaceId, userId, ["owner"]);

    await this.prisma.workspace.delete({
      where: { id: workspaceId },
    });

    return { message: "Workspace deleted successfully" };
  }

  // Get workspace members
  async getMembers(workspaceId: string, userId: string) {
    await this.checkMembership(workspaceId, userId);

    const members = await this.prisma.workspaceMember.findMany({
      where: { workspaceId },
      include: {
        user: this.getUserSelect(),
      },
      orderBy: {
        joinedAt: "desc",
      },
    });

    return members.map((member) => ({
      id: member.id,
      role: member.role,
      joinedAt: member.joinedAt,
      user: member.user,
    }));
  }

  // Invite member to workspace
  async inviteMember(
    workspaceId: string,
    userId: string,
    inviteMemberDto: InviteMemberDto,
  ) {
    const requesterMembership = await this.checkPermission(workspaceId, userId, [
      "owner",
      "admin",
    ]);

    // Only workspace owner may invite admins
    if (
      inviteMemberDto.role === "admin" &&
      requesterMembership.role !== "owner"
    ) {
      throw new ForbiddenException(
        "Only the workspace owner can invite administrators",
      );
    }

    // Resolve email securely server-side when inviting a discoverable user by userId
    // so clients never need unmasked private email addresses to send invitations.
    let resolvedEmail = inviteMemberDto.email?.toLowerCase().trim() || "";
    if (!resolvedEmail && inviteMemberDto.userId) {
      const targetUser = await this.prisma.user.findUnique({
        where: { id: inviteMemberDto.userId },
        select: { email: true, accountStatus: true },
      });
      if (!targetUser) {
        throw new NotFoundException("User not found");
      }
      resolvedEmail = targetUser.email.toLowerCase().trim();
    }
    if (!resolvedEmail) {
      throw new BadRequestException("Either email or userId is required");
    }
    const normalizedEmail = resolvedEmail;

    // Get workspace and inviter details for email
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: {
        name: true,
      },
    });
    if (!workspace) {
      throw new NotFoundException("Workspace not found");
    }

    const inviter = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        firstName: true,
        lastName: true,
      },
    });
    if (!inviter) {
      throw new NotFoundException("Inviter not found");
    }

    // Check if user being invited already exists
    const invitee = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    // Check if already a member
    if (invitee) {
      const existingMember = await this.prisma.workspaceMember.findUnique({
        where: {
          workspaceId_userId: {
            workspaceId,
            userId: invitee.id,
          },
        },
      });

      if (existingMember) {
        throw new ConflictException(
          "User is already a member of this workspace",
        );
      }
    }

    // Check for pending invitation
    const pendingInvitation = await this.prisma.workspaceInvitation.findFirst({
      where: {
        workspaceId,
        email: normalizedEmail,
        status: "pending",
      },
    });

    if (pendingInvitation) {
      throw new ConflictException(
        "An invitation is already pending for this email",
      );
    }

    // Generate raw token for email and store ONLY its SHA-256 hash in DB
    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7); // Expires in 7 days

    const invitation = await this.prisma.workspaceInvitation.create({
      data: {
        workspaceId,
        inviterId: userId,
        inviteeId: invitee?.id,
        email: normalizedEmail,
        role: inviteMemberDto.role,
        token: tokenHash,
        expiresAt,
      },
      include: {
        workspace: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
        inviter: this.getUserSelect(),
        invitee: this.getUserSelect(),
      },
    });

    // Send invitation email with raw token
    try {
      const inviterName = `${inviter.firstName} ${inviter.lastName}`;
      await this.emailService.sendWorkspaceInvitation(normalizedEmail, {
        workspaceName: workspace.name,
        inviterName,
        role: inviteMemberDto.role,
        token: rawToken,
        expiresAt,
      });
    } catch (error) {
      console.error(
        `Failed to send workspace invitation email for workspace ${workspaceId}`,
      );
    }

    // Send in-app notification when invitee already has a Meetora account
    if (invitee?.id) {
      try {
        const inviterName = `${inviter.firstName} ${inviter.lastName}`.trim();
        await this.notificationsService?.createWorkspaceInvitation(
          invitee.id,
          workspace.name,
          workspaceId,
          inviterName,
        );
      } catch {
        // Non-blocking
      }
    }

    // Never return raw invitation token in API response
    return {
      id: invitation.id,
      workspace: invitation.workspace,
      inviter: invitation.inviter,
      invitee: invitation.invitee,
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
      createdAt: invitation.createdAt,
    };
  }

  // Get pending invitations for a workspace
  async getInvitations(workspaceId: string, userId: string) {
    await this.checkPermission(workspaceId, userId, ["owner", "admin"]);

    const invitations = await this.prisma.workspaceInvitation.findMany({
      where: {
        workspaceId,
        status: "pending",
      },
      include: {
        inviter: this.getUserSelect(),
        invitee: this.getUserSelect(),
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return invitations.map((inv) => ({
      id: inv.id,
      email: inv.email,
      role: inv.role,
      status: inv.status,
      inviter: inv.inviter,
      invitee: inv.invitee,
      expiresAt: inv.expiresAt,
      createdAt: inv.createdAt,
    }));
  }

  // Get invitations received by user
  async getMyInvitations(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    if (!user) {
      throw new NotFoundException("User not found");
    }

    const invitations = await this.prisma.workspaceInvitation.findMany({
      where: {
        email: user.email.toLowerCase().trim(),
        status: "pending",
        expiresAt: {
          gte: new Date(),
        },
      },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        expiresAt: true,
        createdAt: true,
        workspace: {
          select: {
            id: true,
            name: true,
            slug: true,
            description: true,
          },
        },
        inviter: this.getUserSelect(),
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return invitations;
  }

  // Respond to invitation (transactional, case-insensitive, prevents double-accept)
  async respondToInvitation(
    invitationId: string,
    userId: string,
    respondDto: RespondInvitationDto,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    if (!user) {
      throw new NotFoundException("User not found");
    }

    const invitation = await this.prisma.workspaceInvitation.findUnique({
      where: { id: invitationId },
    });

    if (!invitation) {
      throw new NotFoundException("Invitation not found");
    }

    if (invitation.email.toLowerCase().trim() !== user.email.toLowerCase().trim()) {
      throw new ForbiddenException("This invitation is not for you");
    }

    if (invitation.status !== "pending") {
      throw new BadRequestException("Invitation has already been responded to");
    }

    const now = new Date();
    if (invitation.expiresAt < now) {
      throw new BadRequestException("Invitation has expired");
    }

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.workspaceInvitation.updateMany({
        where: {
          id: invitationId,
          status: "pending",
          expiresAt: { gte: now },
        },
        data: {
          status: respondDto.status,
          inviteeId: userId,
          respondedAt: now,
        },
      });

      if (updated.count !== 1) {
        throw new ConflictException("Invitation has already been responded to");
      }

      if (respondDto.status === "accepted") {
        const existingMember = await tx.workspaceMember.findUnique({
          where: {
            workspaceId_userId: {
              workspaceId: invitation.workspaceId,
              userId,
            },
          },
        });

        if (!existingMember) {
          await tx.workspaceMember.create({
            data: {
              workspaceId: invitation.workspaceId,
              userId,
              role: invitation.role,
            },
          });
        }
      }
    });

    // Notify workspace owners/admins when a new member joins
    if (respondDto.status === "accepted") {
      try {
        const [joiningUser, workspaceRecord, managers] = await Promise.all([
          this.prisma.user.findUnique({
            where: { id: userId },
            select: { firstName: true, lastName: true },
          }),
          this.prisma.workspace.findUnique({
            where: { id: invitation.workspaceId },
            select: { name: true },
          }),
          this.prisma.workspaceMember.findMany({
            where: {
              workspaceId: invitation.workspaceId,
              role: { in: ["owner", "admin"] },
              userId: { not: userId },
            },
            select: { userId: true },
          }),
        ]);
        const memberName = joiningUser
          ? `${joiningUser.firstName} ${joiningUser.lastName}`.trim()
          : "A new member";

        for (const mgr of managers) {
          await this.notificationsService?.createMemberJoined(
            mgr.userId,
            workspaceRecord?.name || "your workspace",
            invitation.workspaceId,
            memberName,
          );
        }
      } catch {
        // Non-blocking
      }
    }

    return { message: `Invitation ${respondDto.status}` };
  }

  // Update member role
  async updateMemberRole(
    workspaceId: string,
    memberId: string,
    userId: string,
    updateRoleDto: UpdateMemberRoleDto,
  ) {
    const requester = await this.checkPermission(workspaceId, userId, [
      "owner",
      "admin",
    ]);

    const member = await this.prisma.workspaceMember.findUnique({
      where: { id: memberId },
      include: {
        workspace: true,
      },
    });

    if (!member || member.workspaceId !== workspaceId) {
      throw new NotFoundException("Member not found in this workspace");
    }

    // Cannot change owner role
    if (member.role === "owner") {
      throw new ForbiddenException(
        "Cannot change the role of the workspace owner",
      );
    }

    // Only owner can assign admin role OR modify an existing admin
    if (
      (updateRoleDto.role === "admin" || member.role === "admin") &&
      requester.role !== "owner"
    ) {
      throw new ForbiddenException(
        "Only workspace owner can manage administrator roles",
      );
    }

    const updated = await this.prisma.workspaceMember.update({
      where: { id: memberId },
      data: { role: updateRoleDto.role },
      include: {
        user: this.getUserSelect(),
      },
    });

    return {
      id: updated.id,
      role: updated.role,
      user: updated.user,
    };
  }

  // Remove member from workspace
  async removeMember(workspaceId: string, memberId: string, userId: string) {
    const requester = await this.checkPermission(workspaceId, userId, [
      "owner",
      "admin",
    ]);

    const member = await this.prisma.workspaceMember.findUnique({
      where: { id: memberId },
    });

    if (!member || member.workspaceId !== workspaceId) {
      throw new NotFoundException("Member not found in this workspace");
    }

    // Cannot remove owner
    if (member.role === "owner") {
      throw new ForbiddenException("Cannot remove the workspace owner");
    }

    // Admins cannot remove other admins
    if (member.role === "admin" && requester.role !== "owner") {
      throw new ForbiddenException(
        "Only the workspace owner can remove administrators",
      );
    }

    await this.prisma.workspaceMember.delete({
      where: { id: memberId },
    });

    return { message: "Member removed from workspace" };
  }

  // Cancel invitation
  async cancelInvitation(
    workspaceId: string,
    invitationId: string,
    userId: string,
  ) {
    await this.checkPermission(workspaceId, userId, ["owner", "admin"]);

    const invitation = await this.prisma.workspaceInvitation.findUnique({
      where: { id: invitationId },
    });

    if (!invitation || invitation.workspaceId !== workspaceId) {
      throw new NotFoundException("Invitation not found");
    }

    if (invitation.status !== "pending") {
      throw new BadRequestException("Only pending invitations can be cancelled");
    }

    await this.prisma.workspaceInvitation.update({
      where: { id: invitationId },
      data: {
        status: "cancelled",
      },
    });

    return { message: "Invitation cancelled" };
  }

  // Resend invitation
  async resendInvitation(
    workspaceId: string,
    invitationId: string,
    userId: string,
  ) {
    await this.checkPermission(workspaceId, userId, ["owner", "admin"]);

    const invitation = await this.prisma.workspaceInvitation.findUnique({
      where: { id: invitationId },
      include: {
        workspace: {
          select: {
            name: true,
          },
        },
      },
    });

    if (!invitation || invitation.workspaceId !== workspaceId) {
      throw new NotFoundException("Invitation not found");
    }

    if (invitation.status !== "pending") {
      throw new BadRequestException("Only pending invitations can be resent");
    }

    const now = new Date();
    if (invitation.expiresAt < now) {
      throw new BadRequestException("Invitation has expired and cannot be resent");
    }

    // Get inviter details
    const inviter = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        firstName: true,
        lastName: true,
      },
    });

    if (!inviter) {
      throw new NotFoundException("User not found");
    }

    // Generate new raw token (invitation ID and other details remain the same)
    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashToken(rawToken);

    // Update invitation with new token hash
    await this.prisma.workspaceInvitation.update({
      where: { id: invitationId },
      data: {
        token: tokenHash,
      },
    });

    // Resend invitation email with new token
    try {
      const inviterName = `${inviter.firstName} ${inviter.lastName}`;
      await this.emailService.sendWorkspaceInvitation(invitation.email, {
        workspaceName: invitation.workspace.name,
        inviterName,
        role: invitation.role,
        token: rawToken,
        expiresAt: invitation.expiresAt,
      });
    } catch (error) {
      console.error(
        `Failed to resend workspace invitation email for workspace ${workspaceId}`,
      );
      throw new BadRequestException("Failed to send invitation email");
    }

    return { message: "Invitation resent successfully" };
  }

  // Leave workspace (self-removal)
  async leaveWorkspace(workspaceId: string, userId: string) {
    const member = await this.checkMembership(workspaceId, userId);

    // Owner cannot leave workspace without transferring ownership
    if (member.role === "owner") {
      throw new ForbiddenException(
        "Workspace owner must transfer ownership before leaving",
      );
    }

    await this.prisma.workspaceMember.delete({
      where: { id: member.id },
    });

    return { message: "Successfully left workspace" };
  }

  // Transfer workspace ownership
  async transferOwnership(
    workspaceId: string,
    userId: string,
    newOwnerId: string,
  ) {
    // Only current owner can transfer ownership
    const currentOwner = await this.checkPermission(workspaceId, userId, [
      "owner",
    ]);

    // Cannot transfer to self
    if (userId === newOwnerId) {
      throw new BadRequestException("Cannot transfer ownership to yourself");
    }

    // Check if new owner is a member
    const newOwnerMember = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId: newOwnerId,
        },
      },
    });

    if (!newOwnerMember) {
      throw new BadRequestException(
        "New owner must be an existing member of the workspace",
      );
    }

    // Execute ownership transfer in transaction
    await this.prisma.$transaction(async (tx) => {
      // Update workspace owner
      await tx.workspace.update({
        where: { id: workspaceId },
        data: {
          ownerId: newOwnerId,
        },
      });

      // Update new owner's role to owner
      await tx.workspaceMember.update({
        where: { id: newOwnerMember.id },
        data: {
          role: "owner",
        },
      });

      // Update previous owner's role to admin
      await tx.workspaceMember.update({
        where: { id: currentOwner.id },
        data: {
          role: "admin",
        },
      });
    });

    return { message: "Ownership transferred successfully" };
  }

  // Get workspace activity log
  async getWorkspaceActivity(workspaceId: string, userId: string) {
    await this.checkMembership(workspaceId, userId);

    // Get recent member additions
    const memberActivities = await this.prisma.workspaceMember.findMany({
      where: { workspaceId },
      include: {
        user: this.getUserSelect(),
      },
      orderBy: {
        joinedAt: "desc",
      },
      take: 20,
    });

    // Get recent invitations
    const invitationActivities = await this.prisma.workspaceInvitation.findMany(
      {
        where: { workspaceId },
        include: {
          inviter: this.getUserSelect(),
          invitee: this.getUserSelect(),
        },
        orderBy: {
          createdAt: "desc",
        },
        take: 20,
      },
    );

    // Combine and format activities
    const activities: any[] = [];

    // Add member join activities
    memberActivities.forEach((member) => {
      activities.push({
        id: `member-${member.id}`,
        type: "member_joined",
        timestamp: member.joinedAt,
        user: member.user,
        metadata: {
          role: member.role,
        },
      });
    });

    // Add invitation activities
    invitationActivities.forEach((invitation) => {
      if (invitation.status === "accepted" && invitation.respondedAt) {
        activities.push({
          id: `invitation-accepted-${invitation.id}`,
          type: "invitation_accepted",
          timestamp: invitation.respondedAt,
          user: invitation.invitee,
          metadata: {
            inviter: invitation.inviter,
            role: invitation.role,
          },
        });
      } else if (invitation.status === "declined" && invitation.respondedAt) {
        activities.push({
          id: `invitation-declined-${invitation.id}`,
          type: "invitation_declined",
          timestamp: invitation.respondedAt,
          user: invitation.invitee,
          metadata: {
            inviter: invitation.inviter,
            role: invitation.role,
          },
        });
      } else if (invitation.status === "pending") {
        activities.push({
          id: `invitation-sent-${invitation.id}`,
          type: "invitation_sent",
          timestamp: invitation.createdAt,
          user: invitation.inviter,
          metadata: {
            email: invitation.email,
            role: invitation.role,
            expiresAt: invitation.expiresAt,
          },
        });
      }
    });

    // Sort by timestamp descending
    activities.sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );

    // Return top 50 activities
    return activities.slice(0, 50);
  }

  // Helper: Check if user is a member of workspace
  private async checkMembership(workspaceId: string, userId: string) {
    const member = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId,
        },
      },
    });

    if (!member) {
      throw new ForbiddenException("You are not a member of this workspace");
    }

    return member;
  }

  // Helper: Check if user has required permission
  private async checkPermission(
    workspaceId: string,
    userId: string,
    allowedRoles: string[],
  ) {
    const member = await this.checkMembership(workspaceId, userId);

    if (!allowedRoles.includes(member.role)) {
      throw new ForbiddenException(
        "You do not have permission to perform this action",
      );
    }

    return member;
  }

  // Helper: Get user select fields (exclude sensitive data)
  private getUserSelect() {
    return {
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        profileImage: true,
        jobTitle: true,
      },
    };
  }

  // Helper: Sanitize workspace data
  private sanitizeWorkspace(workspace: any) {
    const { ...safe } = workspace;
    return safe;
  }
}
