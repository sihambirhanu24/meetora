import { IsBoolean, IsInt, IsOptional, Max, Min } from "class-validator";

export class UpdateNotificationPreferencesDto {
  @IsBoolean()
  @IsOptional()
  meetingInvitations?: boolean;

  @IsBoolean()
  @IsOptional()
  meetingReminders?: boolean;

  @IsBoolean()
  @IsOptional()
  meetingUpdates?: boolean;

  @IsBoolean()
  @IsOptional()
  workspaceInvitations?: boolean;

  @IsBoolean()
  @IsOptional()
  memberActivity?: boolean;

  @IsBoolean()
  @IsOptional()
  inAppEnabled?: boolean;

  @IsBoolean()
  @IsOptional()
  emailEnabled?: boolean;

  @IsInt()
  @Min(5)
  @Max(120)
  @IsOptional()
  reminderMinutesBefore?: number;
}
