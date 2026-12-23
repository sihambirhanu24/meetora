import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { JwtStrategy } from "./strategies/jwt.strategy";
import { GoogleStrategy } from "./strategies/google.strategy";
import { VerifiedEmailGuard } from "./guards/verified-email.guard";
import { EmailModule } from "../email/email.module";
import { NotificationsModule } from "../notifications/notifications.module";

@Module({
  imports: [
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => {
        const jwtSecret = configService.get<string>("JWT_SECRET");
        const nodeEnv = configService.get<string>("NODE_ENV", "development");

        if (!jwtSecret) {
          throw new Error(
            "JWT_SECRET is not configured. Set a strong secret in environment variables.",
          );
        }

        const weakSecrets = [
          "secret",
          "password",
          "meetora-secret-key",
          "change-this",
        ];
        const isWeak =
          jwtSecret.length < 32 ||
          weakSecrets.some((weak) => jwtSecret.toLowerCase().includes(weak));

        if (isWeak) {
          if (nodeEnv === "production") {
            throw new Error(
              "JWT_SECRET is too weak for production (minimum 32 random bytes).",
            );
          }
          console.warn(
            "WARNING: JWT_SECRET appears weak. Generate one with: openssl rand -base64 64",
          );
        }

        return {
          secret: jwtSecret,
          signOptions: {
            expiresIn: configService.get<string>("JWT_EXPIRATION", "15m"),
          },
        };
      },
      inject: [ConfigService],
    }),
    EmailModule,
    NotificationsModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, GoogleStrategy, VerifiedEmailGuard],
  exports: [AuthService, VerifiedEmailGuard, JwtModule],
})
export class AuthModule {}
