import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  ParseUUIDPipe,
  UseInterceptors,
  UploadedFiles,
  Res,
  StreamableFile,
  BadRequestException,
} from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import { Response } from "express";
import { Throttle } from "@nestjs/throttler";
import { MessagesService } from "./messages.service";
import {
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_MESSAGE,
} from "./attachment-storage.service";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { VerifiedEmailGuard } from "../auth/guards/verified-email.guard";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { CreateConversationDto } from "./dto/create-conversation.dto";
import { SendMessageDto } from "./dto/send-message.dto";
import { UpdateConversationDto } from "./dto/update-conversation.dto";
import { UpdateParticipantDto } from "./dto/update-participant.dto";
import { AddParticipantsDto } from "./dto/add-participants.dto";
import {
  EditMessageDto,
  ToggleReactionDto,
  TogglePinDto,
  ForwardMessageDto,
} from "./dto/message-actions.dto";

@Controller("messages")
@UseGuards(JwtAuthGuard)
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  // ==================== CONTACTS ====================

  @Get("users")
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async searchContacts(
    @CurrentUser() user: any,
    @Query("q") q?: string,
    @Query("scope") scope?: string,
  ) {
    const safeScope =
      scope === "teammates" || scope === "people" ? scope : "all";
    return this.messagesService.searchContacts(user.id, q, safeScope);
  }

  // ==================== CONVERSATIONS ====================

  @Post("conversations")
  @UseGuards(VerifiedEmailGuard)
  async createConversation(
    @CurrentUser() user: any,
    @Body() createConversationDto: CreateConversationDto,
  ) {
    return this.messagesService.createConversation(
      user.id,
      createConversationDto,
    );
  }

  @Get("conversations")
  async getUserConversations(
    @CurrentUser() user: any,
    @Query("workspaceId") workspaceId?: string,
  ) {
    return this.messagesService.getUserConversations(user.id, workspaceId);
  }

  @Get("conversations/:id")
  async getConversation(
    @CurrentUser() user: any,
    @Param("id", new ParseUUIDPipe({ version: "4" })) id: string,
  ) {
    return this.messagesService.getConversation(user.id, id);
  }

  @Put("conversations/:id")
  async updateConversation(
    @CurrentUser() user: any,
    @Param("id", new ParseUUIDPipe({ version: "4" })) id: string,
    @Body() updateConversationDto: UpdateConversationDto,
  ) {
    return this.messagesService.updateConversation(
      user.id,
      id,
      updateConversationDto,
    );
  }

  @Delete("conversations/:id")
  async deleteConversation(
    @CurrentUser() user: any,
    @Param("id", new ParseUUIDPipe({ version: "4" })) id: string,
  ) {
    return this.messagesService.deleteConversation(user.id, id);
  }

  // ==================== PARTICIPANTS ====================

  @Post("conversations/:id/participants")
  async addParticipants(
    @CurrentUser() user: any,
    @Param("id", new ParseUUIDPipe({ version: "4" })) id: string,
    @Body() addParticipantsDto: AddParticipantsDto,
  ) {
    return this.messagesService.addParticipants(
      user.id,
      id,
      addParticipantsDto,
    );
  }

  @Delete("conversations/:id/participants/:userId")
  async removeParticipant(
    @CurrentUser() user: any,
    @Param("id", new ParseUUIDPipe({ version: "4" })) id: string,
    @Param("userId", new ParseUUIDPipe({ version: "4" })) participantUserId: string,
  ) {
    return this.messagesService.removeParticipant(
      user.id,
      id,
      participantUserId,
    );
  }

  @Put("conversations/:id/participants/:userId")
  async updateParticipant(
    @CurrentUser() user: any,
    @Param("id", new ParseUUIDPipe({ version: "4" })) id: string,
    @Param("userId", new ParseUUIDPipe({ version: "4" })) participantUserId: string,
    @Body() updateParticipantDto: UpdateParticipantDto,
  ) {
    return this.messagesService.updateParticipant(
      user.id,
      id,
      participantUserId,
      updateParticipantDto,
    );
  }

  // ==================== MESSAGES ====================

  @Post("conversations/:id/messages")
  @Throttle({ default: { limit: 40, ttl: 60000 } })
  async sendMessage(
    @CurrentUser() user: any,
    @Param("id", new ParseUUIDPipe({ version: "4" })) id: string,
    @Body() sendMessageDto: SendMessageDto,
  ) {
    return this.messagesService.sendMessage(user.id, id, sendMessageDto);
  }

  @Get("conversations/:id/messages")
  async getMessages(
    @CurrentUser() user: any,
    @Param("id", new ParseUUIDPipe({ version: "4" })) id: string,
    @Query("limit") limit?: string,
    @Query("before") before?: string,
    @Query("after") after?: string,
  ) {
    const parsedLimit = limit ? parseInt(limit, 10) : 50;
    const safeLimit = Number.isFinite(parsedLimit)
      ? Math.min(Math.max(parsedLimit, 1), 100)
      : 50;
    return this.messagesService.getMessages(
      user.id,
      id,
      safeLimit,
      before,
      after,
    );
  }

  @Put("messages/:id")
  async editMessage(
    @CurrentUser() user: any,
    @Param("id", new ParseUUIDPipe({ version: "4" })) id: string,
    @Body() editMessageDto: EditMessageDto,
  ) {
    return this.messagesService.editMessage(user.id, id, editMessageDto);
  }

  @Delete("messages/:id")
  async deleteMessage(
    @CurrentUser() user: any,
    @Param("id", new ParseUUIDPipe({ version: "4" })) id: string,
  ) {
    return this.messagesService.deleteMessage(user.id, id);
  }

  @Post("messages/:id/reactions")
  async toggleReaction(
    @CurrentUser() user: any,
    @Param("id", new ParseUUIDPipe({ version: "4" })) id: string,
    @Body() toggleReactionDto: ToggleReactionDto,
  ) {
    return this.messagesService.toggleReaction(
      user.id,
      id,
      toggleReactionDto,
    );
  }

  @Post("messages/:id/forward")
  async forwardMessage(
    @CurrentUser() user: any,
    @Param("id", new ParseUUIDPipe({ version: "4" })) id: string,
    @Body() forwardMessageDto: ForwardMessageDto,
  ) {
    return this.messagesService.forwardMessage(
      user.id,
      id,
      forwardMessageDto,
    );
  }

  @Post("conversations/:id/pins/:messageId")
  async pinMessage(
    @CurrentUser() user: any,
    @Param("id", new ParseUUIDPipe({ version: "4" })) conversationId: string,
    @Param("messageId", new ParseUUIDPipe({ version: "4" })) messageId: string,
  ) {
    return this.messagesService.pinMessage(user.id, conversationId, messageId);
  }

  @Delete("conversations/:id/pins/:messageId")
  async unpinMessage(
    @CurrentUser() user: any,
    @Param("id", new ParseUUIDPipe({ version: "4" })) conversationId: string,
    @Param("messageId", new ParseUUIDPipe({ version: "4" })) messageId: string,
  ) {
    return this.messagesService.unpinMessage(user.id, conversationId, messageId);
  }

  // ==================== ATTACHMENTS ====================

  @Post("conversations/:id/attachments")
  @UseInterceptors(
    FilesInterceptor("files", MAX_ATTACHMENTS_PER_MESSAGE, {
      limits: {
        fileSize: MAX_ATTACHMENT_BYTES,
        files: MAX_ATTACHMENTS_PER_MESSAGE,
      },
    }),
  ) // Max 5 files, 15MB each
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async uploadAttachments(
    @CurrentUser() user: any,
    @Param("id", new ParseUUIDPipe({ version: "4" })) conversationId: string,
    @UploadedFiles() files: Array<Express.Multer.File>,
  ) {
    if (!files || files.length === 0) {
      throw new BadRequestException("No files uploaded");
    }
    return this.messagesService.uploadAttachments(
      user.id,
      conversationId,
      files,
    );
  }

  @Get("attachments/:id")
  async downloadAttachment(
    @CurrentUser() user: any,
    @Param("id", new ParseUUIDPipe({ version: "4" })) attachmentId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.messagesService.downloadAttachment(
      user.id,
      attachmentId,
    );

    const dispositionType =
      result.kind === "image" ||
      result.kind === "video" ||
      result.kind === "audio"
        ? "inline"
        : "attachment";
    const asciiFallback = result.fileName.replace(/[^a-zA-Z0-9._-]/g, "_") || "attachment";

    res.set({
      "Content-Type": result.mimeType,
      "Content-Disposition": `${dispositionType}; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(result.fileName)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
    });

    return new StreamableFile(result.stream);
  }

  // ==================== READ TRACKING ====================

  @Post("conversations/:id/read")
  async markAsRead(
    @CurrentUser() user: any,
    @Param("id", new ParseUUIDPipe({ version: "4" })) id: string,
  ) {
    return this.messagesService.markAsRead(user.id, id);
  }
}
