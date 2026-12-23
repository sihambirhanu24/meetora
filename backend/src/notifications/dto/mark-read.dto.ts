import { ArrayMaxSize, IsArray, IsUUID } from "class-validator";

export class MarkReadDto {
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID("4", { each: true })
  notificationIds: string[];
}
