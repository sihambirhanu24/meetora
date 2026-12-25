import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import { Request, Response } from "express";
import { stripQueryString } from "../utils/security.util";

function isPrismaOrDatabaseError(exception: unknown): boolean {
  if (!(exception instanceof Error)) return false;
  if (exception.name.startsWith("PrismaClient")) return true;
  return /invocation in|this\.prisma\.|does not exist in the current database|\/opt\/render\//i.test(
    exception.message,
  );
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const isDevelopment = process.env.NODE_ENV === "development";
    const safePath = stripQueryString(request.originalUrl || request.url);
    const isDbError = isPrismaOrDatabaseError(exception);

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = "Internal server error";
    let code: string | undefined = undefined;
    let errors: any = undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === "object" && exceptionResponse !== null) {
        const responseObj = exceptionResponse as any;
        message = responseObj.message || exception.message;
        code = responseObj.code;
        errors = responseObj.errors;
      } else {
        message = exceptionResponse as string;
      }
    } else if (isDbError) {
      // Never leak Prisma invocations, server paths, or schema internals to clients
      message = "Internal server error";
    } else if (exception instanceof Error && isDevelopment) {
      // Never expose internal runtime error messages outside development
      message = exception.message;
    }

    if (status >= 500) {
      console.error("Server Error:", {
        timestamp: new Date().toISOString(),
        path: safePath,
        method: request.method,
        error:
          exception instanceof Error
            ? isDevelopment && !isDbError
              ? exception.stack
              : exception.name
            : "UnknownError",
      });
    }

    const errorResponse: Record<string, any> = {
      statusCode: status,
      message: Array.isArray(message) ? message : [message],
      timestamp: new Date().toISOString(),
      path: safePath,
    };

    if (code) {
      errorResponse.code = code;
    }

    if (errors) {
      errorResponse.errors = errors;
    }

    if (isDevelopment && !isDbError && exception instanceof Error) {
      errorResponse.stack = exception.stack;
    }

    response.status(status).json(errorResponse);
  }
}
