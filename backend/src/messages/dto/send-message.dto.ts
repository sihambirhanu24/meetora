import {
  IsString,
  IsOptional,
  IsUUID,
  IsIn,
  IsObject,
  MaxLength,
  MinLength,
} from "class-validator";

export class SendMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(10000)
  content: string;

  @IsOptional()
  @IsString()
  @IsIn(["text", "file", "image", "system"])
  type?: string;

  @IsOptional()
  @IsUUID()
  parentMessageId?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  clientTempId?: string;
}
