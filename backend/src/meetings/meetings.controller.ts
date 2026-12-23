import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Request,
  Query,
} from "@nestjs/common";
import { MeetingsService } from "./meetings.service";
import { CreateMeetingDto } from "./dto/create-meeting.dto";
import { UpdateMeetingDto } from "./dto/update-meeting.dto";
import { UpdateParticipantStatusDto } from "./dto/update-participant-status.dto";
import { UpdateMeetingPermissionsDto } from "./dto/update-meeting-permissions.dto";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { VerifiedEmailGuard } from "../auth/guards/verified-email.guard";

@Controller("meetings")
@UseGuards(JwtAuthGuard)
export class MeetingsController {
  constructor(private readonly meetingsService: MeetingsService) {}

  @Post()
  @UseGuards(VerifiedEmailGuard)
  create(@Request() req, @Body() createMeetingDto: CreateMeetingDto) {
    return this.meetingsService.create(req.user.id, createMeetingDto);
  }

  @Get()
  findAll(@Request() req, @Query() query: { status?: string; type?: string }) {
    return this.meetingsService.findAll(req.user.id, query);
  }

  @Get("upcoming")
  findUpcoming(@Request() req) {
    return this.meetingsService.findUpcoming(req.user.id);
  }

  @Get("pending-invites")
  findPendingInvites(@Request() req) {
    return this.meetingsService.findPendingInvites(req.user.id);
  }

  @Get("previous")
  findPrevious(@Request() req) {
    return this.meetingsService.findPrevious(req.user.id);
  }

  @Get("today-count")
  async getTodayCount(@Request() req) {
    const count = await this.meetingsService.findTodayCount(req.user.id);
    return { count };
  }

  @Post("personal/:roomId/join")
  @UseGuards(VerifiedEmailGuard)
  joinPersonalRoom(@Request() req, @Param("roomId") roomId: string) {
    return this.meetingsService.joinPersonalRoom(roomId, req.user.id);
  }

  @Get(":id")
  findOne(@Request() req, @Param("id") id: string) {
    return this.meetingsService.findOne(id, req.user.id);
  }

  @Patch(":id")
  update(
    @Request() req,
    @Param("id") id: string,
    @Body() updateMeetingDto: UpdateMeetingDto,
  ) {
    return this.meetingsService.update(id, req.user.id, updateMeetingDto);
  }

  @Patch(":id/cancel")
  cancel(@Request() req, @Param("id") id: string) {
    return this.meetingsService.cancel(id, req.user.id);
  }

  @Post(":id/end")
  endMeeting(@Request() req, @Param("id") id: string) {
    return this.meetingsService.endMeeting(id, req.user.id);
  }

  @Patch(":id/permissions")
  updatePermissions(
    @Request() req,
    @Param("id") id: string,
    @Body() dto: UpdateMeetingPermissionsDto,
  ) {
    return this.meetingsService.updatePermissions(id, req.user.id, dto);
  }

  @Post(":id/participants/:userId/mute")
  muteParticipant(
    @Request() req,
    @Param("id") id: string,
    @Param("userId") userId: string,
  ) {
    return this.meetingsService.muteParticipant(id, req.user.id, userId);
  }

  @Patch(":id/status")
  updateParticipantStatus(
    @Request() req,
    @Param("id") id: string,
    @Body() updateStatusDto: UpdateParticipantStatusDto,
  ) {
    return this.meetingsService.updateParticipantStatus(
      id,
      req.user.id,
      updateStatusDto,
    );
  }

  @Get(":id/messages")
  getMessages(
    @Request() req,
    @Param("id") id: string,
    @Query("after") after?: string,
  ) {
    return this.meetingsService.getMessages(id, req.user.id, after);
  }

  @Get(":id/participants-status")
  getParticipantsStatus(@Request() req, @Param("id") id: string) {
    return this.meetingsService.getParticipantsStatus(id, req.user.id);
  }

  @Post(":id/livekit-token")
  getLivekitToken(@Request() req, @Param("id") id: string) {
    return this.meetingsService.getLivekitToken(id, req.user.id);
  }

  @Post(":id/share-link")
  generateShareLink(@Request() req, @Param("id") id: string) {
    return this.meetingsService.generateShareLink(id, req.user.id);
  }

  @Get("share/:token")
  validateShareToken(@Param("token") token: string) {
    return this.meetingsService.validateShareToken(token);
  }

  @Post(":id/participants")
  addParticipants(
    @Request() req,
    @Param("id") id: string,
    @Body() body: { emails: string[] },
  ) {
    return this.meetingsService.addParticipants(id, req.user.id, body.emails);
  }

  @Delete(":id/participants/:userId")
  removeParticipant(
    @Request() req,
    @Param("id") id: string,
    @Param("userId") userId: string,
  ) {
    return this.meetingsService.removeParticipant(id, req.user.id, userId);
  }
}
