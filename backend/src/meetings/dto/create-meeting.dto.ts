import {
  IsString,
  IsNotEmpty,
  IsDateString,
  IsOptional,
  IsEnum,
  IsArray,
  IsEmail,
  ArrayMaxSize,
  MaxLength,
} from "class-validator";

export class CreateMeetingDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  title: string;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  description?: string;

  @IsDateString()
  @IsNotEmpty()
  startTime: string;

  @IsDateString()
  @IsNotEmpty()
  endTime: string;

  @IsString()
  @IsOptional()
  @MaxLength(64)
  timezone?: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  meetingLink?: string;

  @IsEnum(["scheduled", "instant", "recurring"])
  @IsOptional()
  meetingType?: string;

  @IsArray()
  @ArrayMaxSize(50)
  @IsEmail({}, { each: true })
  @IsOptional()
  participantEmails?: string[];
}
