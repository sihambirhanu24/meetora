import { IsString } from "class-validator";
import { IsStrongPassword } from "../validators/password.validator";

export class ChangePasswordDto {
  @IsString()
  currentPassword: string;

  @IsStrongPassword()
  newPassword: string;
}
