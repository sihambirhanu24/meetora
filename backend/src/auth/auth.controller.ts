import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  Body,
  HttpCode,
  HttpStatus,
  UseGuards,
  Res,
  Req,
  UnauthorizedException,
} from "@nestjs/common";
import { Response, Request } from "express";
import { Throttle } from "@nestjs/throttler";
import { AuthService } from "./auth.service";
import { RegisterDto } from "./dto/register.dto";
import { LoginDto } from "./dto/login.dto";
import { ForgotPasswordDto } from "./dto/forgot-password.dto";
import { ResetPasswordDto } from "./dto/reset-password.dto";
import { ChangePasswordDto } from "./dto/change-password.dto";
import { VerifyEmailDto } from "./dto/verify-email.dto";
import { JwtAuthGuard } from "./guards/jwt-auth.guard";
import { GoogleAuthGuard } from "./guards/google-auth.guard";
import { CurrentUser } from "./decorators/current-user.decorator";

@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get("google")
  @UseGuards(GoogleAuthGuard)
  async googleAuth() {
    // Initiates Google OAuth flow
  }

  @Get("google/callback")
  @UseGuards(GoogleAuthGuard)
  async googleAuthCallback(
    @Req() req: any,
    @Res({ passthrough: true }) response: Response,
  ) {
    try {
      // Extract device info and IP
      const deviceInfo = req.headers["user-agent"] || "Unknown device";
      const ipAddress = req.ip || req.connection.remoteAddress;

      const result = await this.authService.googleLogin(
        req.user,
        deviceInfo,
        ipAddress,
      );

      // Determine environment
      const isProduction = process.env.NODE_ENV === "production";
      const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3002";

      // Set access token in HTTP-only cookie
      response.cookie("access_token", result.accessToken, {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? "none" : "lax",
        maxAge: 15 * 60 * 1000, // 15 minutes
      });

      // Set refresh token in HTTP-only cookie
      response.cookie("refresh_token", result.refreshToken, {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? "none" : "lax",
        maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
        path: "/api/auth/refresh", // Only sent to refresh endpoint
      });

      // Redirect to frontend dashboard
      response.redirect(`${frontendUrl}/dashboard?google_login=success`);
    } catch (error) {
      const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3002";
      // Redirect to login with error
      response.redirect(
        `${frontendUrl}/auth/sign-in?error=${encodeURIComponent(error.message || "Authentication failed")}`,
      );
    }
  }

  @Post("register")
  @Throttle({ default: { limit: 5, ttl: 60000 } }) // 5 requests per minute
  @HttpCode(HttpStatus.CREATED)
  async register(@Body() registerDto: RegisterDto) {
    return this.authService.register(registerDto);
  }

  @Post("login")
  @Throttle({ default: { limit: 10, ttl: 60000 } }) // 10 requests per minute
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() loginDto: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    // Extract device info and IP
    const deviceInfo = request.headers["user-agent"] || "Unknown device";
    const ipAddress = request.ip || (request as any).connection?.remoteAddress;

    const result = await this.authService.login(loginDto, deviceInfo, ipAddress);

    // Determine environment
    const isProduction = process.env.NODE_ENV === "production";

    // Set access token in HTTP-only cookie (short-lived)
    response.cookie("access_token", result.accessToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
      maxAge: 15 * 60 * 1000, // 15 minutes
    });

    // Set refresh token in HTTP-only cookie (long-lived)
    response.cookie("refresh_token", result.refreshToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
      maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
      path: "/api/auth/refresh", // Only sent to refresh endpoint
    });

    return {
      user: result.user,
      message: "Login successful",
    };
  }

  @Post("logout")
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const isProduction = process.env.NODE_ENV === "production";
    
    // Get refresh token from cookie
    const refreshToken = (request as any).cookies?.refresh_token;
    
    // Revoke refresh token if it exists
    if (refreshToken) {
      try {
        await this.authService.revokeRefreshToken(refreshToken, "user", "logout");
      } catch (error) {
        // Token might already be revoked or invalid, continue with logout
      }
    }

    // Clear cookies
    response.clearCookie("access_token", {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
    });
    
    response.clearCookie("refresh_token", {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
      path: "/api/auth/refresh",
    });
    
    return { message: "Logout successful" };
  }

  @Post("refresh")
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    // Get refresh token from cookie
    const refreshToken = (request as any).cookies?.refresh_token;

    if (!refreshToken) {
      throw new UnauthorizedException("Refresh token not found");
    }

    // Extract device info and IP
    const deviceInfo = request.headers["user-agent"] || "Unknown device";
    const ipAddress = request.ip || (request as any).connection?.remoteAddress;

    // Rotate the refresh token
    const result = await this.authService.rotateRefreshToken(
      refreshToken,
      deviceInfo,
      ipAddress,
    );

    const isProduction = process.env.NODE_ENV === "production";

    // Set new access token
    response.cookie("access_token", result.accessToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
      maxAge: 15 * 60 * 1000, // 15 minutes
    });

    // Set new refresh token
    response.cookie("refresh_token", result.refreshToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
      maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
      path: "/api/auth/refresh",
    });

    return {
      user: result.user,
      message: "Token refreshed successfully",
    };
  }

  @Post("logout-all")
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async logoutAll(
    @CurrentUser() user: any,
    @Res({ passthrough: true }) response: Response,
  ) {
    // Revoke all refresh tokens for this user
    const count = await this.authService.revokeAllUserTokens(
      user.id,
      "user",
      "logout_all",
    );

    const isProduction = process.env.NODE_ENV === "production";

    // Clear cookies
    response.clearCookie("access_token", {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
    });
    
    response.clearCookie("refresh_token", {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
      path: "/api/auth/refresh",
    });

    return {
      message: `Logged out from ${count} session(s)`,
      count,
    };
  }

  @Get("sessions")
  @UseGuards(JwtAuthGuard)
  async getSessions(@CurrentUser() user: any) {
    return this.authService.getUserSessions(user.id);
  }

  @Delete("sessions/:sessionId")
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async revokeSession(
    @CurrentUser() user: any,
    @Param("sessionId") sessionId: string,
  ) {
    await this.authService.revokeSession(sessionId, user.id);
    return { message: "Session revoked successfully" };
  }

  @Get("me")
  @UseGuards(JwtAuthGuard)
  async getCurrentUser(@CurrentUser() user: any) {
    return user;
  }

  @Post("verify-email")
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  async verifyEmail(@Body() verifyEmailDto: VerifyEmailDto) {
    return this.authService.verifyEmail(verifyEmailDto.token);
  }

  @Post("forgot-password")
  @Throttle({ default: { limit: 3, ttl: 60000 } }) // 3 requests per minute
  @HttpCode(HttpStatus.OK)
  async forgotPassword(@Body() forgotPasswordDto: ForgotPasswordDto) {
    return this.authService.forgotPassword(forgotPasswordDto);
  }

  @Post("reset-password")
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  async resetPassword(@Body() resetPasswordDto: ResetPasswordDto) {
    return this.authService.resetPassword(resetPasswordDto);
  }

  @Post("change-password")
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @CurrentUser() user: any,
    @Body() changePasswordDto: ChangePasswordDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.changePassword(user.id, changePasswordDto);

    // Revoke all refresh tokens for security (user must re-login everywhere)
    await this.authService.revokeAllUserTokens(
      user.id,
      "user",
      "password_change",
    );

    const isProduction = process.env.NODE_ENV === "production";

    // Clear current session cookies
    response.clearCookie("access_token", {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
    });
    
    response.clearCookie("refresh_token", {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
      path: "/api/auth/refresh",
    });

    return {
      ...result,
      note: "All sessions have been terminated. Please log in again.",
    };
  }
}
