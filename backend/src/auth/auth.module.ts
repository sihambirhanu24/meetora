import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { JwtStrategy } from "./strategies/jwt.strategy";
import { GoogleStrategy } from "./strategies/google.strategy";
import { EmailModule } from "../email/email.module";

@Module({
  imports: [
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => {
        // Validate required secrets
        const jwtSecret = configService.get<string>("JWT_SECRET");
        const jwtRefreshSecret = configService.get<string>("JWT_REFRESH_SECRET");
        
        if (!jwtSecret || !jwtRefreshSecret) {
          throw new Error(
            "JWT secrets not configured! Please set JWT_SECRET and JWT_REFRESH_SECRET environment variables."
          );
        }

        // Warn if using weak/default secrets
        const weakSecrets = [
          "secret",
          "password",
          "meetora-secret-key-change-this-in-production",
          "change-this",
        ];

        if (weakSecrets.some(weak => jwtSecret.toLowerCase().includes(weak))) {
          console.warn(
            "⚠️  WARNING: Using weak or default JWT_SECRET! Generate a secure secret with: openssl rand -base64 64"
          );
        }

        if (jwtSecret === jwtRefreshSecret) {
          console.warn(
            "⚠️  WARNING: JWT_SECRET and JWT_REFRESH_SECRET should be different!"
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
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, GoogleStrategy],
  exports: [AuthService],
})
export class AuthModule {}
