import {
  IsEmail,
  IsString,
  IsIn,
  IsOptional,
  IsUUID,
  ValidateIf,
} from "class-validator";

export class InviteMemberDto {
  @ValidateIf((o) => !o.userId)
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsUUID()
  userId?: string;

  @IsString()
  @IsIn(["admin", "member", "guest"])
  role: string;
}
