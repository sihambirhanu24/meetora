import { IsString, MinLength } from "class-validator";

export class ReauthPasswordDto {
  @IsString()
  @MinLength(1, { message: "Current password is required" })
  currentPassword: string;
}
