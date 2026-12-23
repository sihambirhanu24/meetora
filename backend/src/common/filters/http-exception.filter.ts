import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import { Request, Response } from "express";
import { stripQueryString } from "../utils/security.util";

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const isDevelopment = process.env.NODE_ENV === "development";
    const safePath = stripQueryString(request.originalUrl || request.url);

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
    } else if (exception instanceof Error && isDevelopment) {
      // Never expose internal runtime/Prisma error messages outside development
      message = exception.message;
    }

    if (status >= 500) {
      console.error("Server Error:", {
        timestamp: new Date().toISOString(),
        path: safePath,
        method: request.method,
        error:
          exception instanceof Error
            ? isDevelopment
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

    if (isDevelopment && exception instanceof Error) {
      errorResponse.stack = exception.stack;
    }

    response.status(status).json(errorResponse);
  }
}
