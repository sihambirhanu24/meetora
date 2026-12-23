import { Injectable, Logger } from "@nestjs/common";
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

function isValidEmailFrom(value: string): boolean {
  const trimmed = value.trim();
  const angleMatch = trimmed.match(/<([^<>]+)>$/);
  const address = (angleMatch ? angleMatch[1] : trimmed).trim();
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(address);
}

const SUPPORTED_PROVIDERS = new Set(["console", "smtp", "resend"]);
const RESEND_API_URL = "https://api.resend.com/emails";
const RESEND_TIMEOUT_MS = 15_000;

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly emailProvider: string;
  private readonly nodeEnv: string;
  private readonly resendApiKey?: string;
  private transporter?: nodemailer.Transporter;

  constructor(private configService: ConfigService) {
    const rawProvider = this.configService.get("EMAIL_PROVIDER", "console");
    this.emailProvider = String(rawProvider ?? "console").trim().toLowerCase() || "console";
    this.nodeEnv = String(this.configService.get("NODE_ENV", "development")).trim().toLowerCase();
    const isProduction = this.nodeEnv === "production";

    if (!SUPPORTED_PROVIDERS.has(this.emailProvider)) {
      throw new Error(
        `Unsupported EMAIL_PROVIDER "${this.emailProvider}". Expected one of: console, smtp, resend.`,
      );
    }

    if (isProduction && this.emailProvider === "console") {
      throw new Error("EMAIL_PROVIDER=console is not allowed in production");
    }

    if (this.emailProvider === "resend") {
      const apiKey = String(this.configService.get("RESEND_API_KEY", "")).trim();
      const emailFrom = String(this.configService.get("EMAIL_FROM", "")).trim();

      if (!apiKey) {
        throw new Error("RESEND_API_KEY is required when EMAIL_PROVIDER=resend");
      }
      if (!emailFrom) {
        throw new Error("EMAIL_FROM is required when EMAIL_PROVIDER=resend");
      }
      if (!isValidEmailFrom(emailFrom)) {
        throw new Error(
          "EMAIL_FROM must be a valid sender email address (e.g. noreply@domain.com or \"Meetora\" <noreply@domain.com>)",
        );
      }

      this.resendApiKey = apiKey;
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

  async sendVerificationEmail(to: string, token: string) {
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

  async sendPasswordResetEmail(to: string, token: string) {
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

  private async sendViaResend(mailOptions: nodemailer.SendMailOptions) {
    const safeSubject = stripHeaderNewlines(String(mailOptions.subject || ""));
    const recipients = (
      Array.isArray(mailOptions.to) ? mailOptions.to : [mailOptions.to]
    )
      .map((r) => String(r ?? "").trim())
      .filter(Boolean);

    let response: Response;
    try {
      response = await fetch(RESEND_API_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: String(mailOptions.from || this.getFromAddress()),
          to: recipients,
          subject: safeSubject,
          ...(typeof mailOptions.text === "string"
            ? { text: mailOptions.text }
            : {}),
          ...(typeof mailOptions.html === "string"
            ? { html: mailOptions.html }
            : {}),
        }),
        signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
      });
    } catch (error) {
      const rawMessage =
        error instanceof Error ? error.message : "Network error";
      const safeMessage = this.redactSecrets(rawMessage);
      this.logger.error(
        `[resend email] request failed subject="${safeSubject}" error="${safeMessage}"`,
      );
      throw new Error(`Failed to send email via Resend: ${safeMessage}`);
    }

    const body = await response.json().catch(() => null);

    if (!response.ok) {
      const apiError =
        body && typeof body === "object" && "message" in body
          ? String((body as { message?: unknown }).message || "Request rejected")
          : response.statusText || "Request rejected";
      const safeError = this.redactSecrets(apiError);
      this.logger.error(
        `[resend email] delivery rejected status=${response.status} subject="${safeSubject}" error="${safeError}"`,
      );
      throw new Error(
        `Resend email delivery failed (HTTP ${response.status}): ${safeError}`,
      );
    }

    const messageId =
      body && typeof body === "object" && "id" in body
        ? String((body as { id?: unknown }).id ?? "none")
        : "none";
    this.logger.log(
      `[resend email] subject="${safeSubject}" id=${messageId}`,
    );

    return { messageId };
  }

  private redactSecrets(text: string): string {
    let sanitized = redactTokenValues(text);
    if (this.resendApiKey) {
      sanitized = sanitized.split(this.resendApiKey).join("[REDACTED]");
    }
    return sanitized;
  }

  private async sendEmail(mailOptions: nodemailer.SendMailOptions) {
    if (this.emailProvider === "resend") {
      return this.sendViaResend(mailOptions);
    }

    if (!this.transporter) {
      throw new Error("Email transporter is not initialized");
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
