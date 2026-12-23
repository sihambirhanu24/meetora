import { IsBoolean, IsOptional } from "class-validator";

export class UpdateMeetingPermissionsDto {
  @IsBoolean()
  @IsOptional()
  allowScreenShare?: boolean;

  @IsBoolean()
  @IsOptional()
  allowChat?: boolean;

  @IsBoolean()
  @IsOptional()
  allowUnmute?: boolean;
}
