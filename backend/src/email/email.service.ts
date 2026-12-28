import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as nodemailer from "nodemailer";
import { escapeHtml, sanitizeExternalUrl } from "../common/utils/security.util";

function stripHeaderNewlines(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

function redactTokenValues(text: string): string {
  return text
    .replace(/(token=)[^&\s"'<>]+/gi, "$1[REDACTED]")
    .replace(/(\/workspaces\/invitations\/)[^\s"'<>]+/gi, "$1[REDACTED]");
}

export type EmailProviderName = "disabled" | "console" | "smtp";

const SUPPORTED_PROVIDERS = new Set<string>(["disabled", "none", "console", "smtp"]);

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly emailProvider: EmailProviderName;
  private readonly nodeEnv: string;
  private transporter?: nodemailer.Transporter;

  constructor(private configService: ConfigService) {
    this.nodeEnv = String(
      this.configService.get("NODE_ENV", "development"),
    )
      .trim()
      .toLowerCase();
    const isProduction = this.nodeEnv === "production";

    const rawProvider = this.configService.get("EMAIL_PROVIDER");
    const hasExplicitProvider =
      rawProvider !== undefined && String(rawProvider).trim() !== "";
    // Production defaults to "disabled" when unset so the server boots cleanly
    // without requiring any external email provider. Dev/test defaults to "console".
    const normalized = hasExplicitProvider
      ? String(rawProvider).trim().toLowerCase()
      : isProduction
        ? "disabled"
        : "console";

    if (!SUPPORTED_PROVIDERS.has(normalized)) {
      throw new Error(
        `Unsupported EMAIL_PROVIDER "${normalized}". Expected one of: disabled, console, smtp.`,
      );
    }

    const resolved: EmailProviderName =
      normalized === "none" ? "disabled" : (normalized as EmailProviderName);

    if (isProduction && resolved === "console") {
      throw new Error("EMAIL_PROVIDER=console is not allowed in production");
    }

    this.emailProvider = resolved;

    if (this.emailProvider === "disabled") {
      this.logger.log(
        "Email delivery is disabled (EMAIL_PROVIDER=disabled). Auth and OAuth remain available.",
      );
    } else if (this.emailProvider === "smtp") {
      const smtpHost = String(this.configService.get("SMTP_HOST", "")).trim();
      const smtpUser = String(this.configService.get("SMTP_USER", "")).trim();
      const smtpPassword = String(this.configService.get("SMTP_PASSWORD", ""));

      if (isProduction) {
        const missing: string[] = [];
        if (!smtpHost) missing.push("SMTP_HOST");
        if (!smtpUser) missing.push("SMTP_USER");
        if (!smtpPassword) missing.push("SMTP_PASSWORD");
        if (missing.length > 0) {
          throw new Error(
            `Missing required SMTP environment variables in production: ${missing.join(", ")}`,
          );
        }
      }

      const smtpPort = Number(this.configService.get("SMTP_PORT", 587));
      const useImplicitTls = smtpPort === 465;

      this.transporter = nodemailer.createTransport({
        host: smtpHost || undefined,
        port: smtpPort,
        secure: useImplicitTls,
        requireTLS: isProduction && !useImplicitTls,
        auth: {
          user: smtpUser || undefined,
          pass: smtpPassword || undefined,
        },
      });
    } else {
      // Development/test: stream transport (no outbound SMTP)
      this.transporter = nodemailer.createTransport({
        streamTransport: true,
        newline: "unix",
        buffer: true,
      });
    }
  }

  getProvider(): EmailProviderName {
    return this.emailProvider;
  }

  isConfigured(): boolean {
    return this.emailProvider !== "disabled";
  }

  private getFrontendUrl(): string {
    const raw = String(
      this.configService.get("FRONTEND_URL", ""),
    ).trim().replace(/\/+$/, "");

    if (this.nodeEnv === "production") {
      if (!raw || !raw.startsWith("https://")) {
        throw new Error(
          "FRONTEND_URL must be configured with https:// in production",
        );
      }
      return raw;
    }

    return raw || "http://localhost:3002";
  }

  private getFromAddress(): string {
    const raw = String(
      this.configService.get("EMAIL_FROM", "noreply@meetora.com"),
    ).trim();
    if (!raw || raw.includes("<")) return raw;
    return `"Meetora" <${raw}>`;
  }

  private assertConfigured(): void {
    if (this.emailProvider === "disabled") {
      throw new ServiceUnavailableException(
        "Email delivery is not configured on this server.",
      );
    }
  }

  async sendVerificationEmail(to: string, token: string) {
    this.assertConfigured();
    const frontendUrl = this.getFrontendUrl();
    const verificationLink = `${frontendUrl}/auth/verify-email?token=${encodeURIComponent(token)}`;
    const safeLink = escapeHtml(verificationLink);

    const mailOptions: nodemailer.SendMailOptions = {
      from: this.getFromAddress(),
      to,
      subject: "Verify your Meetora account",
      text: [
        "Welcome to Meetora!",
        "",
        "Please verify your email address by visiting the link below:",
        verificationLink,
        "",
        "This link will expire in 24 hours.",
        "If you didn't create an account, please ignore this email.",
      ].join("\n"),
      html: `
        <h1>Welcome to Meetora!</h1>
        <p>Please verify your email address by clicking the link below:</p>
        <a href="${safeLink}">Verify Email</a>
        <p>This link will expire in 24 hours.</p>
        <p>If you didn't create an account, please ignore this email.</p>
      `,
    };

    await this.sendEmail(mailOptions);
  }

  async sendVerificationCodeEmail(to: string, code: string) {
    this.assertConfigured();
    const safeCode = escapeHtml(code);

    const mailOptions: nodemailer.SendMailOptions = {
      from: this.getFromAddress(),
      to,
      subject: "Your Meetora verification code",
      text: [
        "Verify your Meetora email address",
        "",
        "Enter this 6-digit verification code in Meetora Settings:",
        "",
        code,
        "",
        "This code expires in 10 minutes.",
        "If you didn't request this code, you can safely ignore this email.",
      ].join("\n"),
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto; color: #0A1931;">
          <h1 style="font-size: 20px; margin-bottom: 12px;">Verify your Meetora email</h1>
          <p style="font-size: 14px; line-height: 1.5; color: #334155;">
            Enter this 6-digit verification code in Meetora Settings to verify your email address:
          </p>
          <div style="margin: 24px 0; padding: 18px 24px; background: #F6FAFD; border: 1px solid #B3CFE5; border-radius: 12px; text-align: center;">
            <span style="font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #0A1931;">${safeCode}</span>
          </div>
          <p style="font-size: 13px; color: #64748B;">
            This code expires in 10 minutes. If you didn't request this code, you can safely ignore this email.
          </p>
        </div>
      `,
    };

    await this.sendEmail(mailOptions);
  }

  async sendPasswordResetEmail(to: string, token: string) {
    this.assertConfigured();
    const frontendUrl = this.getFrontendUrl();
    const resetLink = `${frontendUrl}/auth/reset-password?token=${encodeURIComponent(token)}`;
    const safeLink = escapeHtml(resetLink);

    const mailOptions: nodemailer.SendMailOptions = {
      from: this.getFromAddress(),
      to,
      subject: "Reset your Meetora password",
      text: [
        "Password Reset Request",
        "",
        "You requested to reset your password. Visit the link below to proceed:",
        resetLink,
        "",
        "This link will expire in 1 hour.",
        "If you didn't request this, please ignore this email.",
      ].join("\n"),
      html: `
        <h1>Password Reset Request</h1>
        <p>You requested to reset your password. Click the link below to proceed:</p>
        <a href="${safeLink}">Reset Password</a>
        <p>This link will expire in 1 hour.</p>
        <p>If you didn't request this, please ignore this email.</p>
      `,
    };

    await this.sendEmail(mailOptions);
  }

  async sendMeetingInvitation(
    to: string,
    meetingDetails: {
      title: string;
      startTime: Date;
      endTime: Date;
      hostName: string;
      meetingLink: string;
      description?: string;
    },
  ) {
    const frontendUrl = this.getFrontendUrl();
    const meetingUrl = `${frontendUrl}/meetings`;
    const safeMeetingUrl = escapeHtml(meetingUrl);
    const safeTitleText = stripHeaderNewlines(meetingDetails.title);
    const safeTitleHtml = escapeHtml(meetingDetails.title);
    const safeHostNameHtml = escapeHtml(meetingDetails.hostName);
    const safeDescriptionHtml = meetingDetails.description
      ? escapeHtml(meetingDetails.description)
      : "";
    const validatedMeetingLink = sanitizeExternalUrl(meetingDetails.meetingLink);

    const formatDate = (date: Date) => {
      return new Intl.DateTimeFormat("en-US", {
        dateStyle: "full",
        timeStyle: "short",
      }).format(date);
    };

    const startFormatted = formatDate(meetingDetails.startTime);
    const endFormatted = formatDate(meetingDetails.endTime);

    const mailOptions: nodemailer.SendMailOptions = {
      from: this.getFromAddress(),
      to,
      subject: `Meeting Invitation: ${safeTitleText}`,
      text: [
        "You're Invited to a Meeting",
        "",
        `${meetingDetails.hostName} has invited you to join "${safeTitleText}".`,
        meetingDetails.description ? `\n${meetingDetails.description}\n` : "",
        `Start Time: ${startFormatted}`,
        `End Time: ${endFormatted}`,
        `View Meeting Details: ${meetingUrl}`,
        validatedMeetingLink ? `Meeting Link: ${validatedMeetingLink}` : "",
        "",
        "This invitation was sent from Meetora. If you weren't expecting this, you can safely ignore this email.",
      ]
        .filter((line) => line !== "")
        .join("\n"),
      html: `
        <h1>You're Invited to a Meeting</h1>
        <p><strong>${safeHostNameHtml}</strong> has invited you to join a meeting.</p>

        <div style="background-color: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <h2 style="margin-top: 0;">${safeTitleHtml}</h2>
          ${safeDescriptionHtml ? `<p>${safeDescriptionHtml}</p>` : ""}
          <p><strong>Start Time:</strong> ${escapeHtml(startFormatted)}</p>
          <p><strong>End Time:</strong> ${escapeHtml(endFormatted)}</p>
        </div>

        <p>
          <a href="${safeMeetingUrl}" style="background-color: #4F46E5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">
            View Meeting Details
          </a>
        </p>

        ${
          validatedMeetingLink
            ? `<p style="color: #666; font-size: 14px; margin-top: 30px;">
          Meeting Link: <a href="${escapeHtml(validatedMeetingLink)}">${escapeHtml(validatedMeetingLink)}</a>
        </p>`
            : ""
        }

        <p style="color: #999; font-size: 12px; margin-top: 30px;">
          This invitation was sent from Meetora. If you weren't expecting this, you can safely ignore this email.
        </p>
      `,
    };

    await this.sendEmail(mailOptions);
  }

  async sendWorkspaceInvitation(
    to: string,
    invitationDetails: {
      workspaceName: string;
      inviterName: string;
      role: string;
      token: string;
      expiresAt: Date;
    },
  ) {
    const frontendUrl = this.getFrontendUrl();
    const acceptUrl = `${frontendUrl}/workspaces/invitations/${encodeURIComponent(invitationDetails.token)}`;
    const safeAcceptUrl = escapeHtml(acceptUrl);

    const formatDate = (date: Date) => {
      return new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
      }).format(date);
    };

    const roleLabels = {
      owner: "Owner",
      admin: "Administrator",
      member: "Member",
      guest: "Guest",
    };

    const roleName =
      roleLabels[invitationDetails.role as keyof typeof roleLabels] || "Member";
    const safeWorkspaceText = stripHeaderNewlines(
      invitationDetails.workspaceName,
    );
    const safeWorkspaceHtml = escapeHtml(invitationDetails.workspaceName);
    const safeInviterHtml = escapeHtml(invitationDetails.inviterName);
    const safeRoleHtml = escapeHtml(roleName);
    const expiresFormatted = formatDate(invitationDetails.expiresAt);

    const mailOptions: nodemailer.SendMailOptions = {
      from: this.getFromAddress(),
      to,
      subject: `Workspace Invitation: ${safeWorkspaceText}`,
      text: [
        "You've Been Invited to Join a Workspace",
        "",
        `${invitationDetails.inviterName} has invited you to join "${safeWorkspaceText}" on Meetora.`,
        `Your Role: ${roleName}`,
        `Valid Until: ${expiresFormatted}`,
        "",
        `Accept Invitation: ${acceptUrl}`,
        "",
        "This invitation was sent from Meetora. If you weren't expecting this, you can safely ignore this email.",
      ].join("\n"),
      html: `
        <h1>You've Been Invited to Join a Workspace</h1>
        <p><strong>${safeInviterHtml}</strong> has invited you to join their workspace on Meetora.</p>

        <div style="background-color: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <h2 style="margin-top: 0;">${safeWorkspaceHtml}</h2>
          <p><strong>Your Role:</strong> ${safeRoleHtml}</p>
          <p><strong>Valid Until:</strong> ${escapeHtml(expiresFormatted)}</p>
        </div>

        <p>
          <a href="${safeAcceptUrl}" style="background-color: #4F46E5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">
            Accept Invitation
          </a>
        </p>

        <p style="color: #666; font-size: 14px; margin-top: 30px;">
          This invitation will expire on ${escapeHtml(expiresFormatted)}. Click the button above to accept and join the workspace.
        </p>

        <p style="color: #999; font-size: 12px; margin-top: 30px;">
          This invitation was sent from Meetora. If you weren't expecting this, you can safely ignore this email.
        </p>
      `,
    };

    await this.sendEmail(mailOptions);
  }

  private async sendEmail(mailOptions: nodemailer.SendMailOptions) {
    if (this.emailProvider === "disabled") {
      throw new ServiceUnavailableException(
        "Email delivery is not configured on this server.",
      );
    }

    if (!this.transporter) {
      throw new ServiceUnavailableException(
        "Email transporter is not initialized.",
      );
    }

    const info = await this.transporter.sendMail(mailOptions);

    // Log safe delivery metadata (never raw HTML, tokens, or credentials)
    if (this.emailProvider === "console" && this.nodeEnv === "development") {
      const preview =
        typeof mailOptions.text === "string"
          ? redactTokenValues(mailOptions.text)
          : "[no text body]";
      this.logger.log(
        `[console email] subject="${stripHeaderNewlines(String(mailOptions.subject || ""))}" preview="${preview.replace(/\n/g, " | ")}"`,
      );
    } else if (this.emailProvider === "smtp") {
      const acceptedCount = Array.isArray(info?.accepted) ? info.accepted.length : 0;
      const rejectedCount = Array.isArray(info?.rejected) ? info.rejected.length : 0;
      this.logger.log(
        `[smtp email] subject="${stripHeaderNewlines(String(mailOptions.subject || ""))}" accepted=${acceptedCount} rejected=${rejectedCount} messageId=${info?.messageId ?? "none"}`,
      );
    }

    return info;
  }
}
