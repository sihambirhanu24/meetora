import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Request,
  UseGuards,
  ParseUUIDPipe,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { NotificationsService } from "./notifications.service";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { MarkReadDto } from "./dto/mark-read.dto";
import { UpdateNotificationPreferencesDto } from "./dto/update-notification-preferences.dto";

@Controller("notifications")
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  async findAll(
    @Request() req,
    @Query("unreadOnly") unreadOnly?: string,
    @Query("type") type?: string,
  ) {
    const isUnreadOnly = unreadOnly === "true";
    return this.notificationsService.findAll(req.user.id, isUnreadOnly, type);
  }

  @Get("unread-count")
  async getUnreadCount(@Request() req) {
    const count = await this.notificationsService.getUnreadCount(req.user.id);
    return { count };
  }

  @Get("preferences")
  async getPreferences(@Request() req) {
    return this.notificationsService.getPreferences(req.user.id);
  }

  @Put("preferences")
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async updatePreferences(
    @Request() req,
    @Body() dto: UpdateNotificationPreferencesDto,
  ) {
    return this.notificationsService.updatePreferences(req.user.id, dto);
  }

  @Post("mark-read")
  async markAsRead(@Request() req, @Body() markReadDto: MarkReadDto) {
    await this.notificationsService.markAsRead(
      req.user.id,
      markReadDto.notificationIds,
    );
    return { message: "Notifications marked as read" };
  }

  @Post("mark-all-read")
  async markAllAsRead(@Request() req) {
    await this.notificationsService.markAllAsRead(req.user.id);
    return { message: "All notifications marked as read" };
  }

  @Delete("read/all")
  async deleteAllRead(@Request() req) {
    await this.notificationsService.deleteAllRead(req.user.id);
    return { message: "All read notifications deleted" };
  }

  @Delete(":id")
  async remove(
    @Request() req,
    @Param("id", new ParseUUIDPipe({ version: "4" })) id: string,
  ) {
    await this.notificationsService.remove(req.user.id, id);
    return { message: "Notification deleted" };
  }
}
