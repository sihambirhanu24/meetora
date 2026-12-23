import {
  IsString,
  IsOptional,
  IsDateString,
  IsEnum,
  MaxLength,
} from "class-validator";

export class UpdateMeetingDto {
  @IsString()
  @MaxLength(120)
  @IsOptional()
  title?: string;

  @IsString()
  @MaxLength(2000)
  @IsOptional()
  description?: string;

  @IsDateString()
  @IsOptional()
  startTime?: string;

  @IsDateString()
  @IsOptional()
  endTime?: string;

  @IsString()
  @MaxLength(64)
  @IsOptional()
  timezone?: string;

  @IsString()
  @MaxLength(500)
  @IsOptional()
  meetingLink?: string;

  @IsEnum(["scheduled", "in_progress", "completed", "cancelled"])
  @IsOptional()
  status?: string;
}
