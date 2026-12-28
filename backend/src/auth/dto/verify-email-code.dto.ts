import { IsString, Matches } from "class-validator";

export class VerifyEmailCodeDto {
  @IsString()
  @Matches(/^\d{6}$/, {
    message: "Verification code must be 6 digits",
  })
  code: string;
}
