import { NestFactory } from "@nestjs/core";
import { ValidationPipe, BadRequestException } from "@nestjs/common";
import { AppModule } from "./app.module";
import * as cookieParser from "cookie-parser";
import { AllExceptionsFilter } from "./common/filters/http-exception.filter";
import { LoggingInterceptor } from "./common/interceptors/logging.interceptor";
import { createSecurityHeadersMiddleware } from "./common/middleware/security-headers.middleware";
import { createCsrfMiddleware } from "./common/middleware/csrf.middleware";

function assertProductionEnv(): void {
  const frontendUrl = (process.env.FRONTEND_URL || "").trim();
  if (!frontendUrl || !frontendUrl.startsWith("https://")) {
    throw new Error(
      "FRONTEND_URL must be configured with https:// in production",
    );
  }

  const databaseUrl = (process.env.DATABASE_URL || "").trim();
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required in production");
  }
  let parsedDbUrl: URL;
  try {
    parsedDbUrl = new URL(databaseUrl);
  } catch {
    throw new Error("DATABASE_URL is not a valid PostgreSQL connection URL");
  }
  if (
    parsedDbUrl.protocol !== "postgresql:" &&
    parsedDbUrl.protocol !== "postgres:"
  ) {
    throw new Error("DATABASE_URL must use postgresql:// or postgres:// protocol");
  }
  if (
    parsedDbUrl.hostname === "localhost" ||
    parsedDbUrl.hostname === "127.0.0.1" ||
    parsedDbUrl.hostname === "::1"
  ) {
    throw new Error("DATABASE_URL must not point to localhost in production");
  }

  const emailProvider =
    (process.env.EMAIL_PROVIDER || "console").trim().toLowerCase() || "console";
  if (emailProvider === "console") {
    throw new Error("EMAIL_PROVIDER=console is not allowed in production");
  }
}

async function bootstrap() {
  const isProduction = process.env.NODE_ENV === "production";
  if (isProduction) {
    assertProductionEnv();
  }

  const app = await NestFactory.create(AppModule);
  const httpInstance = app.getHttpAdapter().getInstance();

  // Disable X-Powered-By header
  httpInstance.disable("x-powered-by");

  const frontendUrl = process.env.FRONTEND_URL;
  if (isProduction) {
    // Trust single reverse proxy (Render) so req.ip & x-forwarded-proto are accurate
    httpInstance.set("trust proxy", 1);
  }

  // Helmet-equivalent HTTP security headers (HSTS in production)
  app.use(createSecurityHeadersMiddleware(isProduction));

  // Reject plain HTTP requests in production behind reverse proxy (allow internal health check)
  if (isProduction) {
    app.use((req: any, res: any, next: any) => {
      const proto = req.headers?.["x-forwarded-proto"];
      if (proto && proto !== "https" && req.path !== "/api/health") {
        return res.status(403).json({
          statusCode: 403,
          message: ["HTTPS is required"],
        });
      }
      return next();
    });
  }

  // Global error filter (sanitizes 5xx details & strips query strings)
  app.useGlobalFilters(new AllExceptionsFilter());

  // Global logging interceptor (redacts query strings)
  app.useGlobalInterceptors(new LoggingInterceptor());

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors) => {
        const messages = errors.map((error) => ({
          field: error.property,
          errors: Object.values(error.constraints || {}),
        }));
        return new BadRequestException({
          statusCode: 400,
          message: "Validation failed",
          errors: messages,
        });
      },
    }),
  );

  // Cookie parser for JWT & CSRF cookies
  app.use(cookieParser());

  // Exact-origin CORS allowlist (Decision D2: no localhost in production)
  const normalizedFrontendUrl = frontendUrl?.replace(/\/+$/, "");
  const allowedOrigins = (
    isProduction
      ? [normalizedFrontendUrl]
      : [normalizedFrontendUrl, "http://localhost:3002", "http://localhost:3000"]
  ).filter((origin): origin is string => Boolean(origin));

  // CSRF defense-in-depth: Origin validation + double-submit X-CSRF-Token
  app.use(createCsrfMiddleware(allowedOrigins, isProduction));

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Accept", "X-CSRF-Token"],
  });

  // Global prefix
  app.setGlobalPrefix("api");

  // Graceful shutdown hooks for Render deploys / SIGTERM
  app.enableShutdownHooks();

  const port = process.env.PORT || 3001;
  await app.listen(port);

  console.log(`Meetora API running on port ${port} (/api)`);
}

bootstrap();
