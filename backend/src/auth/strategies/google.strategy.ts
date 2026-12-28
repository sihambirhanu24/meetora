import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { Strategy } from "passport-google-oauth20";
import { ConfigService } from "@nestjs/config";

export interface GoogleProfilePayload {
  email: string;
  emailVerified: boolean;
  firstName: string;
  lastName: string;
  profileImage: string | null;
  provider: "google";
  providerId: string;
}

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, "google") {
  constructor(private configService: ConfigService) {
    super({
      clientID: configService.getOrThrow<string>("GOOGLE_CLIENT_ID"),
      clientSecret: configService.getOrThrow<string>("GOOGLE_CLIENT_SECRET"),
      callbackURL: configService.getOrThrow<string>("GOOGLE_CALLBACK_URL"),
      scope: ["email", "profile"],
    });
  }

  async validate(
    _accessToken: string,
    _refreshToken: string,
    profile: any,
  ): Promise<GoogleProfilePayload> {
    const primaryEmail = profile?.emails?.[0];
    const rawEmail = primaryEmail?.value;

    if (!rawEmail || typeof rawEmail !== "string") {
      throw new UnauthorizedException(
        "Google account did not provide an email address",
      );
    }

    const normalizedEmail = rawEmail.toLowerCase().trim();
    const rawJsonEmail = profile?._json?.email;
    if (
      typeof rawJsonEmail === "string" &&
      rawJsonEmail.toLowerCase().trim() !== normalizedEmail
    ) {
      throw new UnauthorizedException("google_email_mismatch");
    }

    // Require verified email from Google (D8) and reject contradictory signals
    const isVerified =
      primaryEmail?.verified !== false &&
      (primaryEmail?.verified === true ||
        profile?._json?.email_verified === true);
    if (!isVerified) {
      throw new UnauthorizedException("google_email_unverified");
    }

    if (!profile?.id || typeof profile.id !== "string") {
      throw new UnauthorizedException("google_missing_provider_id");
    }

    const name = profile.name ?? {};

    return {
      email: normalizedEmail,
      emailVerified: true,
      firstName: (name.givenName ?? "").trim() || "Google",
      lastName: (name.familyName ?? "").trim() || "User",
      profileImage: profile.photos?.[0]?.value ?? null,
      provider: "google",
      providerId: profile.id,
    };
  }
}
