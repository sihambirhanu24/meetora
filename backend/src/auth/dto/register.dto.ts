import {
  IsEmail,
  IsString,
  MinLength,
  MaxLength,
} from "class-validator";
import { IsStrongPassword } from "../validators/password.validator";

export class RegisterDto {
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  firstName: string;

  @IsString()
  @MinLength(1)
  @MaxLength(50)
  lastName: string;

  @IsEmail()
  email: string;

  @IsStrongPassword()
  password: string;
}
