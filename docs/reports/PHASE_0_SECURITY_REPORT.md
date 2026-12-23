# Phase 0 Security Hardening Report — Meetora Backend

**Date:** 2026-12-19
**Branch:** `feat/phase-0-backend-hardening` (uncommitted working tree on top of `d51a324`)
**Scope:** Application security review and backend hardening across the NestJS API and WebSocket gateway (`backend/src/`).
**Architecture References:** `docs/ARCHITECTURE_DECISIONS.md` (`D2`, `D3`, `D4`, `D5`, `D8`), `docs/TECHNICAL_ARCHITECTURE.md`, `docs/FEATURE_SPECIFICATIONS.md`, `docs/IMPLEMENTATION_ROADMAP.md`.

> **Production Readiness Verdict: NOT YET PRODUCTION-READY**
>
> All critical backend code-level security gaps identified in this pass have been fixed and verified with automated tests and a clean build. However, Meetora cannot be declared production-ready until the operational, database, and frontend blockers listed in Section 7 are completed (most notably: applying the 4 pending Prisma migrations, configuring `DIRECT_URL` and production domain/TLS, updating the frontend to send `X-CSRF-Token` and stop reading `HttpOnly` cookies, and running live end-to-end verification including LiveKit media calls).

---

## 1. Security Review Matrix

| Area | Severity Found | Status | Findings & Hardening Applied |
|---|---|---|---|
| **HTTP Security Headers (Helmet-equivalent)** | High | Fixed | `helmet` is **not** installed in `backend/package.json`. Without modifying dependencies, added `createSecurityHeadersMiddleware` in `backend/src/common/middleware/security-headers.middleware.ts`: disables `X-Powered-By`, sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `X-XSS-Protection: 0`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-site`, `Permissions-Policy`, strict API `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'`, and production-only `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`. |
| **CORS & HTTPS Enforcement (`D2`)** | High | Fixed | `main.ts` now enforces exact-origin allowlisting (strips trailing slashes from `FRONTEND_URL`; **no** `localhost` allowed in production), `credentials: true`, explicit allowed headers including `X-CSRF-Token`, `trust proxy = 1` in production (Render single proxy), fail-fast if `FRONTEND_URL` does not start with `https://` in production, and rejects plain HTTP requests (`x-forwarded-proto !== "https"`) except `/api/health`. |
| **CSRF Protection (`D2`, resolves `S3`)** | High | Fixed | Added `createCsrfMiddleware` in `backend/src/common/middleware/csrf.middleware.ts` implementing exact-origin validation + double-submit cookie/header verification (`csrf_token` cookie vs `X-CSRF-Token` header) using constant-time `safeEqual`. Unauthenticated entry endpoints (`/api/auth/{login,register,forgot-password,reset-password,verify-email,resend-verification}`) skip the CSRF token header while still validating `Origin`. Added `GET /api/auth/csrf`, issued/rotated `csrf_token` on login, Google callback, and refresh, and cleared it on `logout`, `logout-all`, `change-password`, and failed `refresh`. |
| **Rate Limiting** | Medium | Fixed | Global `ThrottlerGuard` bound as `APP_GUARD` in `AppModule` (`60 req / 60s`). Tighter `@Throttle()` limits applied on auth, Google linking, profile updates, and search (`30 req / 60s` on `GET /api/search`). `GET /api/health` is exempted via `@SkipThrottle()`. Per-socket sliding-window rate limiting enforced in `MeetingsGateway` (`ws-rate-limiter.ts`). |
| **DTO Validation & Payload Limits** | Medium | Fixed | Global `ValidationPipe` enforces `whitelist: true`, `forbidNonWhitelisted: true`, and `transform: true`. Added missing `@MaxLength` bounds on `UpdateMeetingDto` (`title: 120`, `description: 2000`, `timezone: 64`, `meetingLink: 500`). Search queries are trimmed, short-circuited when `< 2` chars, and rejected with `400` when `> 100` chars. |
| **SQL Injection Exposure** | Low | Verified Clean | Zero `$queryRawUnsafe` / `$executeRawUnsafe` or string-concatenated SQL calls exist in `backend/src/`. The sole raw query is parameterized/static (`prisma.$queryRaw\`SELECT 1\`` in `HealthController`). |
| **XSS / HTML & Header Injection** | High | Fixed | No `dangerouslySetInnerHTML`, `eval`, or `child_process` found in `backend/src/`. `EmailService` previously interpolated unescaped user fields directly into HTML emails and raw titles into subjects. Added `escapeHtml()`, CR/LF stripping for email subjects, plain-text `text` alternatives on all 4 email templates, and `encodeURIComponent(token)` on verification/reset/workspace invite links. Workspace invite URL updated to canonical `/workspaces/invitations/:token`. |
| **URL Validation & Open Redirects** | High | Fixed | `EmailService` previously emitted `href="https://${meetingDetails.meetingLink}"`, risking double-prefixed links or unsafe schemes. Added `sanitizeExternalUrl()` (strictly allows `http:` / `https:`, explicitly rejects `javascript:`, `data:`, `vbscript:`, `file:`) and omitted invalid meeting links from emails. `AuthController` Google OAuth callbacks only redirect to configured `FRONTEND_URL` with an allowlisted error code. |
| **Authentication & Authorization Guards** | Critical | Verified / Fixed (Prior Phase 0) | Cookie-only `HttpOnly` JWTs, SHA-256 refresh-token hashing, atomic rotation + reuse revocation, `sid` session revocation, explicit Google account linking with password reauth (`D8`), `VerifiedEmailGuard` (`D5`), `Meetings`/`Workspaces`/`Messages`/`Notifications`/`Recordings` ownership & role checks (`PHASE_0_AUTH_REPORT.md`, `PHASE_0_AUTHORIZATION_REPORT.md`). |
| **Cookie Configuration (`D2`)** | High | Fixed | `access_token` (`HttpOnly`, `SameSite=Lax`, `Secure` in prod), `refresh_token` (`HttpOnly`, `SameSite=Lax`, `Secure` in prod, scoped to `/api/auth/refresh`), `oauth_state` / `oauth_link_intent` (`HttpOnly`, `SameSite=Lax`, `Secure` in prod), and `csrf_token` (`httpOnly: false` so the SPA can mirror it into `X-CSRF-Token`, `SameSite=Lax`, `Secure` in prod, `path: '/'`). |
| **File Uploads** | Low | Verified Clean | No multer / multipart / unrestricted file upload endpoints exist in `backend/src/`. JSON body parser uses Express's default `100kb` cap. Recording uploads/playback remain hidden in P0 (`D4`). |
| **WebSocket Security (`D3`)** | High | Verified (Prior Phase 0) | `MeetingsGateway` authenticates every handshake via JWT, verifies meeting/workspace access before joining rooms, prevents cross-meeting event spoofing, validates payloads, enforces per-socket rate limits, and uses exact-origin CORS allowlisting (`PHASE_0_REALTIME_REPORT.md`). |
| **Error Responses & Stack Traces** | High | Fixed | Hardened `AllExceptionsFilter`: internal 5xx `Error.message` and stack traces are **never** returned outside `NODE_ENV === "development"`; server logs emit only `exception.name` outside development; query strings are stripped from both logged and returned `path`; custom `code` (e.g., `EMAIL_NOT_VERIFIED`) is preserved. |
| **Logging & PII Exposure** | Medium | Fixed | `LoggingInterceptor` strips query strings so reset/verification tokens, OAuth codes/states, and search terms are never logged. `EmailService` rejects `EMAIL_PROVIDER=console` in production, never logs raw HTML, and redacts token values in development console previews. `UsersService.sanitizeUser()` now strips `googleId` and `lockedUntil` (matching `AuthService.sanitizeUser()`) and exposes `hasPassword` / `googleLinked` booleans. `SearchService` no longer exposes coworker `email` addresses in person search `subtitle` or `metadata`, and removes the unused `searchTerm` variable. |
| **Secret Handling & SMTP TLS** | High | Fixed | Audited all references to `JWT_SECRET`, `LIVEKIT_API_SECRET`, `GOOGLE_CLIENT_SECRET`, and `SMTP_PASSWORD` — all load from `ConfigService` with no hardcoded fallbacks. `EmailService` now derives SMTP `secure: Number(smtpPort) === 465` and enforces `requireTLS: true` in production when not on port `465`. `UsersService.getPersonalRoom()` now reads `FRONTEND_URL` via `ConfigService` instead of raw `process.env`. |

---

## 2. Production vs Local Development Configuration

| Setting | Production (`NODE_ENV=production`) | Local Development (`NODE_ENV=development`) |
|---|---|---|
| `FRONTEND_URL` | Required, must start with `https://` (fail-fast); trailing slash stripped. | Defaults to `http://localhost:3002`. |
| CORS `origin` | Exact `[normalizedFrontendUrl]` only (no `localhost`). | `[normalizedFrontendUrl, "http://localhost:3002", "http://localhost:3000"]`. |
| HTTPS Enforcement | Rejects `x-forwarded-proto !== "https"` with `403` (except `/api/health`). | Disabled for local HTTP. |
| `trust proxy` | `1` (single reverse proxy, e.g., Render). | Default (disabled). |
| `HSTS` header | `max-age=31536000; includeSubDomains; preload`. | Omitted. |
| Cookies (`access_token`, `refresh_token`, `oauth_*`) | `HttpOnly`, `Secure`, `SameSite=Lax`. | `HttpOnly`, `Secure=false`, `SameSite=Lax`. |
| `csrf_token` cookie | `httpOnly: false`, `Secure`, `SameSite=Lax`, `Path=/`. | `httpOnly: false`, `Secure=false`, `SameSite=Lax`, `Path=/`. |
| CSRF Enforcement (`Origin` + `X-CSRF-Token`) | Mandatory on all non-exempt cookie-authenticated mutations; missing `Origin` returns `403`. | `Origin` validated when present; `X-CSRF-Token` enforced whenever `csrf_token` cookie is present. |
| `EMAIL_PROVIDER` | `console` forbidden (fail-fast in `main.ts` and `EmailService`). | `console` allowed; logs redacted text preview only (no HTML, tokens redacted). |
| SMTP TLS | `secure: true` on port `465`; `requireTLS: true` on other ports (e.g., `587`). | `secure: true` on port `465`; STARTTLS opportunistic otherwise. |
| 5xx Error Responses | Generic `["Internal server error"]`, no stack trace, `exception.name` logged only. | Includes message and stack trace for debugging. |
| Graceful Shutdown | `app.enableShutdownHooks()` enabled. | `app.enableShutdownHooks()` enabled. |

---

## 3. Files Created, Changed, and Deleted

### Created in This Security Hardening Pass
- `backend/src/common/utils/security.util.ts` — `escapeHtml`, `sanitizeExternalUrl`, `stripQueryString`.
- `backend/src/common/middleware/security-headers.middleware.ts` — Helmet-equivalent HTTP security headers + prod HSTS.
- `backend/src/common/middleware/csrf.middleware.ts` — exact-origin check + double-submit `X-CSRF-Token` validation.
- `backend/src/health/health.controller.ts` — `GET /api/health` (`@SkipThrottle()`, DB connectivity probe via `SELECT 1`).
- `backend/src/common/security.spec.ts` — 25 security-focused unit tests.
- `docs/reports/PHASE_0_SECURITY_REPORT.md` — this report.

### Modified in This Security Hardening Pass
- `backend/src/main.ts` — proxy/HTTPS enforcement, fail-fast prod validation, security headers, CSRF middleware, normalized exact-origin CORS, `enableShutdownHooks()`.
- `backend/src/app.module.ts` — registered `HealthController`.
- `backend/src/auth/utils/cookie.util.ts` — added `CSRF_TOKEN_COOKIE`, `csrfTokenCookieOptions`, `clearCsrfTokenCookieOptions`.
- `backend/src/auth/auth.controller.ts` — added `GET /api/auth/csrf`, issued CSRF token on `login`, `google/callback`, `refresh`, cleared CSRF cookie on `logout`, `logout-all`, `change-password`, and failed `refresh`.
- `backend/src/common/filters/http-exception.filter.ts` — redacted 5xx internal error messages/stacks outside development, stripped query strings, preserved custom `code`.
- `backend/src/common/interceptors/logging.interceptor.ts` — stripped query strings from HTTP request logs.
- `backend/src/email/email.service.ts` — HTML escaping, CR/LF subject stripping, `sanitizeExternalUrl`, `encodeURIComponent`, canonical invite URL path, plain-text fallbacks, SMTP TLS derivation, prod `console` guard, redacted dev console logging, `localhost:3002` default.
- `backend/src/users/users.service.ts` — injected `ConfigService`, stripped `googleId` and `lockedUntil` in `sanitizeUser()`, added `hasPassword` and `googleLinked`.
- `backend/src/search/search.controller.ts` — added `@Throttle(30/60s)` and `@CurrentUser()`.
- `backend/src/search/search.service.ts` — trimmed & length-bounded query (`2..100`), removed unused variable, removed coworker `email` from person search projection/output.
- `backend/src/meetings/dto/update-meeting.dto.ts` — added `@MaxLength` validators.

### Deleted
- None.

---

## 4. Verification Results

Commands executed in `/home/sunlit24/Desktop/liveproject/backend`:

1. `npx tsc --noEmit` — **PASSED** (`0` errors)
2. `npm run build` (`nest build`) — **PASSED** (`0` errors)
3. `npx jest --no-cache` — **PASSED** (`4/4` suites, `108/108` tests, exit code `0`, `48.82s`):
   - `src/common/security.spec.ts` — **25/25 passed**
   - `src/auth/auth.service.spec.ts` — **50/50 passed**
   - `src/common/authorization.spec.ts` — **25/25 passed**
   - `src/meetings/realtime.integration.spec.ts` — **8/8 passed**

> **Test Hygiene Note:** During an initial run of `security.spec.ts`, using `new ConfigService(map)` unexpectedly fell back to host/loaded `process.env` values (printing SMTP configuration fields in Jest's diff output). `security.spec.ts` was updated to use a pure mocked `ConfigService` helper (`createConfig()`), isolating all tests completely. As a precaution, **rotate the local SMTP app password** if terminal logs are shared or persisted. No secret values are included in this report.

---

## 5. Architecture Decision Alignment

- **`D2` (Cross-domain cookies, exact-origin CORS, CSRF):** Implemented in full on the backend (`SameSite=Lax`, `HttpOnly`, `Secure` in prod, exact origin, `X-CSRF-Token` double-submit, separate local dev config).
- **`D3` (Socket.IO real-time + REST persistence):** Verified with `realtime.integration.spec.ts`.
- **`D4` (Recordings hidden in P0):** No public upload/recording exposure; token stripped and deleted records filtered in prior phase.
- **`D5` (Soft email verification):** `EMAIL_NOT_VERIFIED` `code` preserved by `AllExceptionsFilter`.
- **`D8` (Explicit Google linking):** Password reauth required, no silent password replacement, `googleId` stripped from API profile responses.
- **Open Sub-Decision `S3` (CSRF depth):** Resolved via Origin validation + double-submit `X-CSRF-Token` cookie/header.

---

## 6. Acceptance Criteria Mapping

| Requirement | Status | Evidence |
|---|---|---|
| Helmet-equivalent security headers + prod HSTS | Pass | `security-headers.middleware.ts`, `security.spec.ts` |
| Exact-origin CORS & HTTPS enforcement in prod | Pass | `main.ts` |
| Origin + `X-CSRF-Token` double-submit CSRF | Pass | `csrf.middleware.ts`, `auth.controller.ts`, `security.spec.ts` |
| Separate local dev cookie/CORS config | Pass | `cookie.util.ts`, `main.ts`, `csrf.middleware.ts` |
| Rate limiting on sensitive endpoints | Pass | `app.module.ts`, `search.controller.ts`, `auth.controller.ts`, `ws-rate-limiter.ts` |
| No stack traces or internal 5xx messages publicly | Pass | `http-exception.filter.ts`, `security.spec.ts` |
| No passwords/tokens/query strings logged | Pass | `logging.interceptor.ts`, `http-exception.filter.ts`, `email.service.ts` |
| No sensitive user fields leaked in responses | Pass | `users.service.ts`, `auth.service.ts`, `search.service.ts`, `security.spec.ts` |
| No unrestricted file uploads | Pass | Static scan verified zero upload handlers |
| No unvalidated external URLs / HTML injection | Pass | `security.util.ts`, `email.service.ts`, `meetings.service.ts`, `security.spec.ts` |
| Full backend tests, typecheck, and build pass | Pass | `tsc --noEmit` (0), `nest build` (0), Jest 4/4 (108/108) |

---

## 7. Known Issues & Remaining Production Blockers

The backend is **not yet production-ready** until the following items are resolved:

1. **Database Migrations Not Yet Applied (Critical):** The 4 pending migrations (`20261020000000` through `20261219130000`) are verified only in isolated schemas; local `public` and production Neon databases have not yet been migrated, and `DIRECT_URL` is not yet configured for Neon migrations.
2. **Frontend Integration Required (Critical):**
   - Frontend Axios client (`frontend/src/lib/axios.ts`) and `messages-api.ts` must fetch/read the `csrf_token` cookie and attach the `X-CSRF-Token` header on state-changing requests (including `/api/auth/refresh`, `/api/auth/logout`, etc.).
   - `meetings/[id]/page.tsx` and `use-meeting-socket.ts` must stop attempting to read the `HttpOnly` cookie from JavaScript.
   - `frontend/src/lib/validation/password.ts` and `PasswordSettings.tsx` still use the older password regex.
   - Workspace invite acceptance page must match `/workspaces/invitations/[token]`.
3. **Production Infrastructure Not Provisioned (Critical):** Custom domain (`app.<domain>` / `api.<domain>`), HTTPS certificates, Vercel/Render env vars, LiveKit Cloud `wss://` endpoint, Google OAuth redirect URIs, and production SMTP provider (non-`console`) remain to be configured.
4. **Live End-to-End Verification Pending (High):** Only unit/integration tests with mocks and an isolated LiveKit verifier have run; `test/auth.e2e-spec.ts` against a migrated DB and a real two-user LiveKit call must still be executed.
5. **Minor Hygiene / Non-Blocking Hardening Items (Low–Medium):**
   - `backend/package.json` includes deprecated `"crypto": "^1.0.1"` shim (Node's built-in `crypto` is used); remove in the next dependency cleanup pass.
   - Optionally migrate `security-headers.middleware.ts` to the `helmet` npm package when dependency changes are approved.
   - `MeetingsGateway` CORS currently allows missing `Origin` for non-browser Socket.IO clients; consider rejecting missing `Origin` in production if only browser clients connect.
   - Add Redis adapter (`S4`) before scaling Socket.IO horizontally beyond 1 Render instance.
   - Rotate the local SMTP password as a precaution after the earlier Jest env-fallback output.

---

## 8. Manual Testing Instructions

1. **Health check:**
   ```bash
   curl -i http://localhost:3001/api/health
   ```
   Expect `200 OK` with `{"status":"ok","database":"connected",...}` plus security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Content-Security-Policy: default-src 'none'...`) and **no** `X-Powered-By`.
2. **CSRF token issuance & enforcement:**
   ```bash
   curl -i http://localhost:3001/api/auth/csrf
   ```
   Verify `Set-Cookie: csrf_token=...; SameSite=Lax; Path=/` (and `Secure` when `NODE_ENV=production`) and JSON `{ "csrfToken": "..." }`.
3. **Cross-origin rejection:**
   ```bash
   curl -i -X POST http://localhost:3001/api/auth/login \
     -H "Origin: https://evil.example" -H "Content-Type: application/json" -d '{}'
   ```
   Expect `403 Forbidden` with `{"statusCode":403,"message":["Forbidden origin"]}`.
4. **Search length cap & email privacy:**
   As an authenticated user, `GET /api/search?q=<101 chars>` should return `400 Bad Request`; searching a coworker's name should return `subtitle` without an email address.
5. **Production fail-fast check:**
   Starting with `NODE_ENV=production FRONTEND_URL=http://localhost:3002` or `EMAIL_PROVIDER=console` should fail immediately at startup.

---

**Stopped after Phase 0 Security Hardening Report — awaiting approval before committing changes, applying migrations, or proceeding to Frontend Redesign (Phase 1).**
