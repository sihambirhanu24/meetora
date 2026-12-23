import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from "@nestjs/common";
import { AccountStatus } from "@prisma/client";

/**
 * Authorization guard enforcing Meetora's soft email verification policy (D5).
 * Must always be composed AFTER JwtAuthGuard so request.user is populated.
 */
@Injectable()
export class VerifiedEmailGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException({
        statusCode: 403,
        code: "EMAIL_NOT_VERIFIED",
        message: "Please verify your email address to perform this action.",
      });
    }

    if (
      user.emailVerified !== true ||
      user.accountStatus !== AccountStatus.ACTIVE
    ) {
      throw new ForbiddenException({
        statusCode: 403,
        code: "EMAIL_NOT_VERIFIED",
        message: "Please verify your email address to perform this action.",
      });
    }

    return true;
  }
}
