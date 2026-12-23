import {
  Controller,
  Get,
  Patch,
  Post,
  Delete,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
  Res,
} from "@nestjs/common";
import { Response } from "express";
import { ConfigService } from "@nestjs/config";
import { Throttle } from "@nestjs/throttler";
import { UsersService } from "./users.service";
import {
  DeleteAccountDto,
  UpdateAvatarDto,
  UpdateProfileDto,
} from "./dto/update-profile.dto";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import {
  ACCESS_TOKEN_COOKIE,
  CSRF_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  clearAccessTokenCookieOptions,
  clearCsrfTokenCookieOptions,
  clearRefreshTokenCookieOptions,
} from "../auth/utils/cookie.util";

@Controller("users")
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly configService: ConfigService,
  ) {}

  @Get("me")
  @HttpCode(HttpStatus.OK)
  async getProfile(@CurrentUser() user: any) {
    return this.usersService.getProfile(user.id);
  }

  @Patch("me")
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  async updateProfile(
    @CurrentUser() user: any,
    @Body() updateProfileDto: UpdateProfileDto,
  ) {
    return this.usersService.updateProfile(user.id, updateProfileDto);
  }

  @Post("me/avatar")
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  async updateAvatar(@CurrentUser() user: any, @Body() dto: UpdateAvatarDto) {
    return this.usersService.updateAvatar(user.id, dto.dataUrl);
  }

  @Delete("me/avatar")
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  async removeAvatar(@CurrentUser() user: any) {
    return this.usersService.removeAvatar(user.id);
  }

  @Delete("me")
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  async deleteAccount(
    @CurrentUser() user: any,
    @Body() dto: DeleteAccountDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.usersService.deleteAccount(user.id, dto);
    const env = this.configService.get<string>("NODE_ENV", "development");

    response.clearCookie(
      ACCESS_TOKEN_COOKIE,
      clearAccessTokenCookieOptions(env),
    );
    response.clearCookie(
      REFRESH_TOKEN_COOKIE,
      clearRefreshTokenCookieOptions(env),
    );
    response.clearCookie(CSRF_TOKEN_COOKIE, clearCsrfTokenCookieOptions(env));

    return result;
  }

  @Get("me/personal-room")
  @HttpCode(HttpStatus.OK)
  async getPersonalRoom(@CurrentUser() user: any) {
    return this.usersService.getPersonalRoom(user.id);
  }

  @Get("me/activity")
  @HttpCode(HttpStatus.OK)
  async getActivity(@CurrentUser() user: any) {
    return this.usersService.getActivity(user.id);
  }

  @Get("me/storage")
  @HttpCode(HttpStatus.OK)
  async getStorageStats() {
    return this.usersService.getStorageStats();
  }
}
