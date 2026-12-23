# Meetora Phase 9 — Production Deployment Plan

**Target Stack:** Vercel (`app.<domain>`) · Render (`api.<domain>`) · Neon PostgreSQL
**Branch:** `feat/phase-0-backend-hardening` (uncommitted working tree — **not pushed, not deployed**)
**Date:** 2026-12-19
**Status:** **NO-GO until the 4 pre-deploy blockers in Section 1 are resolved and approved.**

> [!CAUTION]
> **Strict Safety Compliance:** No secret values are printed or included in this document. Only environment variable **names** and placeholder formats are listed. No `.env` files are tracked (`git check-ignore` confirmed `backend/.env`, `frontend/.env`, and `frontend/.env.local` are ignored). Do not deploy, push, or migrate production until approval is granted.

---

## 1. Pre-Deployment Blockers (Must Fix Before First Production Deploy)

| # | Severity | Blocker | Verified Evidence | Required Fix |
| :--- | :---: | :--- | :--- | :--- |
| **B1** | **CRITICAL** | **Backend `start:prod` entrypoint mismatch:** `backend/package.json` runs `node dist/main`, but `nest build` emits `backend/dist/src/main.js` (`backend/dist/main.js` does **not** exist; no `tsconfig.build.json`). | `ls backend/dist/main.js` → `No such file or directory`; `backend/dist/src/main.js` exists. | Add `backend/tsconfig.build.json` (excluding `test/` and `**/*.spec.ts`) **or** set Render Start Command to `node dist/src/main.js` (and update `package.json` `start:prod`). |
| **B2** | **CRITICAL** | **Cross-subdomain CSRF cookie unreadability on `app.<domain>` → `api.<domain>`:** `csrf_token` is issued as a host-only cookie on `api.<domain>` (no `Domain` attribute). `frontend/src/lib/api/axios.ts` only reads `document.cookie`, which **cannot** see `api.<domain>` cookies from `app.<domain>`. Every `POST`/`PATCH`/`PUT`/`DELETE` after login will fail with `403 Invalid CSRF token` in production (`NODE_ENV=production`). | `backend/src/auth/utils/cookie.util.ts:84-92`, `backend/src/common/middleware/csrf.middleware.ts:66-82`, `frontend/src/lib/api/axios.ts:40-51,80-88`. | Store the `csrfToken` returned by `GET /api/auth/csrf`, `POST /api/auth/login`, and `POST /api/auth/refresh` in JS memory inside `axios.ts` and attach it as `X-CSRF-Token` (falling back to a single `GET /api/auth/csrf` fetch if missing). |
| **B3** | **CRITICAL** | **5 unapplied Prisma migrations + missing `directUrl` for Neon pooler:** Local `public` schema has 5 of 7 migrations unapplied. `backend/prisma/schema.prisma` sets `url` and `shadowDatabaseUrl` but lacks `directUrl = env("DIRECT_URL")` required when `DATABASE_URL` uses Neon's PgBouncer (`-pooler`) host. | `npx prisma migrate status` (5 pending); `backend/prisma/schema.prisma:7-11`. | Add `directUrl = env("DIRECT_URL")` to `schema.prisma`, verify in staging branch first, and run `npx prisma migrate deploy` strictly against Neon **direct** connection. |
| **B4** | **HIGH** | **Git working tree is uncommitted + `SEC-HIGH-01` share links:** All hardened backend/frontend code is uncommitted on `feat/phase-0-backend-hardening`. Additionally, `generateShareLink()` returns raw `meetingId` instead of a persisted `MeetingShareToken`. | `git log -3` at `d51a324`; `meetings.service.ts:978-1005`. | Review and commit verified work on a release branch before connecting Vercel/Render. Document whether raw `meetingId` share links are accepted temporarily for initial launch or replaced by `MeetingShareToken` first. |

---

## 2. Pre-Deployment 16-Point Audit Checklist

| # | Check | Status | Notes |
| :--- | :--- | :---: | :--- |
| 1 | Frontend production build | **PASS** | `frontend/.next/BUILD_ID` present; `next build` exit `0` (`19/19` static, `23` routes). |
| 2 | Backend production build | **PASS (with B1)** | `nest build` exit `0`, Jest `7/7` (`126/126`); entrypoint is `dist/src/main.js` (not `dist/main.js`). |
| 3 | Environment variables | **READY** | All referenced names audited in Section 3. Note: `NEXT_PUBLIC_APP_URL` is missing from `frontend/.env.local.example`. |
| 4 | Database connection | **VERIFY ON NEON** | `HealthController` executes `SELECT 1` at `GET /api/health`. Local DB runs at `localhost:5432/meetora`; Neon connection string must include `sslmode=require`. |
| 5 | Prisma migration history | **BLOCKED (B3)** | 7 migrations exist in `backend/prisma/migrations/`; 5 not yet applied on local `public`. |
| 6 | Migration deployment procedure | **READY** | Must use `npx prisma migrate deploy` (never `migrate dev` or `db push`) with `DIRECT_URL` (Section 7). |
| 7 | OAuth production callback URLs | **ACTION NEEDED** | Register `https://api.<domain>/api/auth/google/callback` in Google Cloud Console; set `GOOGLE_CALLBACK_URL` identically (exact match). |
| 8 | Email delivery | **ACTION NEEDED** | `EmailService` throws at boot if `NODE_ENV=production` and `EMAIL_PROVIDER=console`. Configure `EMAIL_PROVIDER=smtp` with verified sender domain (SPF/DKIM/DMARC); TLS enforced on `587` (`465` implicit TLS). Note earlier precaution: rotate SMTP credentials if ever shared/exposed locally. |
| 9 | LiveKit configuration | **ACTION NEEDED** | Set `LIVEKIT_URL` (`wss://...livekit.cloud`), `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and optional `LIVEKIT_TOKEN_TTL` (seconds). Never expose API secret in `NEXT_PUBLIC_*`. |
| 10 | Cookie configuration | **PASS (D2)** | In `NODE_ENV=production`: `access_token` (`HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, 15m), `refresh_token` (`HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/api/auth/refresh`, 30d), `oauth_state` / `oauth_link_intent` (`HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/api/auth/google`). |
| 11 | CORS configuration | **PASS (note trailing slash)** | `main.ts` strips trailing slash on `FRONTEND_URL` and allows only `[FRONTEND_URL]` in prod with `credentials: true` and `X-CSRF-Token`. **Important:** `meetings.gateway.ts:78` does **not** strip trailing slashes — set `FRONTEND_URL=https://app.<domain>` with **no trailing slash**. |
| 12 | CSRF configuration | **BLOCKED (B2)** | Server enforcement (`Origin` + double-submit `X-CSRF-Token`) is hardened; frontend `axios.ts` must store/send the JSON `csrfToken` in memory for cross-subdomain `app.<domain>` → `api.<domain>`. |
| 13 | Frontend API base URL | **PASS** | `NEXT_PUBLIC_API_URL=https://api.<domain>/api`. All 3 Socket.IO hooks strip trailing `/api` to connect to `https://api.<domain>/{meetings,messages,notifications}` with `withCredentials: true`. |
| 14 | Public meeting URL generation | **PASS (with note)** | Personal rooms use `${FRONTEND_URL}/meetings/personal-${roomId}` (`users.service.ts:221`). Share links use `${FRONTEND_URL}/meetings/join/${meetingId}` (route exists at `/meetings/join/[token]`; **B4** notes raw ID caveat). SSR fallback in `MeetingRoomPanel.tsx` reads `NEXT_PUBLIC_APP_URL`. |
| 15 | Logging & monitoring | **READY** | `LoggingInterceptor` strips query strings (prevents token leakage); `AllExceptionsFilter` masks 5xx stack traces; `EmailService` redacts token URLs. Add external uptime check on `GET /api/health` and optional error tracking (e.g., Sentry) post-launch. |
| 16 | Backup & recovery | **READY** | Configure Neon Point-in-Time Restore (PITR) + pre-migration Neon branch snapshot (Section 8). |

---

## 3. Environment Variable Checklist (Names Only — Never Commit Values)

### Backend (Render Web Service)

| Variable | Required | Production Value Pattern / Notes |
| :--- | :---: | :--- |
| `NODE_ENV` | Yes | `production` (enables HTTPS check, HSTS, `Secure` cookies, strict CORS/CSRF, fails fast on `console` email). |
| `PORT` | Auto | Provided by Render (fallback `3001`). |
| `FRONTEND_URL` | Yes | `https://app.<domain>` (**must start with `https://`, NO trailing slash**). |
| `DATABASE_URL` | Yes | Neon **pooled** Postgres URI (`...-pooler.../neondb?sslmode=require`). |
| `DIRECT_URL` | Yes (with B3) | Neon **direct** Postgres URI (non-pooler, `?sslmode=require`) for `prisma migrate deploy`. |
| `JWT_SECRET` | Yes (`getOrThrow`) | Random >= 64-byte base64 secret (`openssl rand -base64 64`). Never reuse dev secret. |
| `JWT_EXPIRATION` | Optional | `15m` (default). |
| `EMAIL_PROVIDER` | Yes | `smtp` (`console` crashes startup in production). |
| `EMAIL_FROM` | Yes | Verified sender, e.g. `Meetora <noreply@<domain>>`. |
| `SMTP_HOST` | Yes | Production SMTP provider host (e.g. Resend/Postmark/SES/SendGrid SMTP). |
| `SMTP_PORT` | Yes | `587` (`requireTLS: true`) or `465` (implicit TLS). |
| `SMTP_USER` | Yes | Provider SMTP username. |
| `SMTP_PASSWORD` | Yes | Provider SMTP secret (rotate any previously shared password). |
| `GOOGLE_CLIENT_ID` | Yes (`getOrThrow`) | Google Cloud OAuth 2.0 Web Client ID. |
| `GOOGLE_CLIENT_SECRET` | Yes (`getOrThrow`) | Google Cloud OAuth 2.0 Web Client Secret. |
| `GOOGLE_CALLBACK_URL` | Yes (`getOrThrow`) | `https://api.<domain>/api/auth/google/callback` (exact match in Google Console). |
| `LIVEKIT_URL` | Yes | `wss://<project>.livekit.cloud` (or self-hosted WSS). |
| `LIVEKIT_API_KEY` | Yes | LiveKit server API key. |
| `LIVEKIT_API_SECRET` | Yes | LiveKit server API secret (server-only). |
| `LIVEKIT_TOKEN_TTL` | Optional | Token lifetime in seconds (server default applies if unset). |

*(Note: `backend/.env.example` also lists `JWT_REFRESH_SECRET`, `JWT_REFRESH_EXPIRATION`, and `SHADOW_DATABASE_URL`. Refresh tokens are opaque SHA-256-hashed random tokens stored in PostgreSQL — `JWT_REFRESH_SECRET` is currently unused by `backend/src/` and `SHADOW_DATABASE_URL` is only needed for local `prisma migrate dev`.)*

### Frontend (Vercel Project)

| Variable | Required | Production Value Pattern / Notes |
| :--- | :---: | :--- |
| `NEXT_PUBLIC_API_URL` | Yes | `https://api.<domain>/api` (no trailing slash; also derives Socket.IO origin). |
| `NEXT_PUBLIC_APP_URL` | Recommended | `https://app.<domain>` (used for SSR fallback in `MeetingRoomPanel.tsx`; add to `frontend/.env.local.example`). |

---

## 4. Vercel Configuration (`app.<domain>`)

- **Root Directory:** `frontend`
- **Framework Preset:** Next.js (`14.1.0`)
- **Build Command:** `npm run build`
- **Output Directory:** `.next` (default)
- **Install Command:** `npm ci`
- **Node.js Version:** `20.x` or `22.x`
- **Domain:** Assign `app.<domain>` (auto TLS via Vercel).
- **Security Headers:** Already configured in `frontend/next.config.js` (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `COOP: same-origin-allow-popups`, WebRTC-safe `Permissions-Policy`, `poweredByHeader: false`).
- **Pre-deploy check:** Ensure `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_APP_URL` are set for **Production** (and separate staging values for **Preview** if a staging API exists — note Preview URLs won't pass Render's exact-origin CORS unless using a dedicated staging backend).

---

## 5. Render Configuration (`api.<domain>`)

- **Service Type:** Web Service (Node.js `22.x` per `backend/package.json` `engines`)
- **Root Directory:** `backend`
- **Build Command:** `npm ci && npx prisma generate && npm run build`
- **Pre-Deploy Command:** `npx prisma migrate deploy` *(run only after **B3** adds `directUrl` or temporarily pass `DATABASE_URL=$DIRECT_URL` to the command!)*
- **Start Command:** `node dist/src/main.js` *(until **B1** adds `tsconfig.build.json` and updates `start:prod`)*
- **Health Check Path:** `/api/health` (returns HTTP `200` with `{ status: "ok", database: "connected" }`, skips rate limiter)
- **Auto-Deploy:** **Off** until migrations & first release are verified; deploy manually from release branch/tag.
- **Instance sizing / cold starts:** Avoid Render Free tier for production WebSockets/meetings (15-min spin-down breaks active Socket.IO rooms and 5-min reminder scanner). Use at least **Starter** (always-on, single instance; Socket.IO currently uses in-memory adapter — do **not** horizontally scale >1 instance without adding a Redis Socket.IO adapter).
- **Reverse Proxy:** `app.set("trust proxy", 1)` is already enabled in `main.ts` when `NODE_ENV=production`.

---

## 6. Neon PostgreSQL & Domain Configuration

### Neon Setup
1. Create a production project in the region closest to your Render service (minimizes DB latency).
2. Enable **Connection Pooling** for runtime (`DATABASE_URL` with `-pooler` host and `?sslmode=require`).
3. Keep the **Direct** connection string (`DIRECT_URL` without `-pooler`, `?sslmode=require`) exclusively for `prisma migrate deploy` and emergency inspection.
4. Create a **`staging` branch** branched from `main` to dry-run all 7 migrations before touching production.
5. Configure **PITR / History Retention** window (minimum 7 days recommended on paid tier) and enable IP allowlisting if on a plan that supports it (note Render egress IPs).

### DNS Configuration (`<domain>`)
| Subdomain | Record | Target | Purpose |
| :--- | :--- | :--- | :--- |
| `app.<domain>` | `CNAME` | Vercel DNS target (shown in Vercel Domains) | Next.js frontend + HTTPS |
| `api.<domain>` | `CNAME` | Render custom domain target (`<service>.onrender.com`) | NestJS REST + Socket.IO + HTTPS |
| `<domain>` (optional) | Redirect | `308` → `https://app.<domain>` | Root domain apex redirect |

- Verify both `app.<domain>` and `api.<domain>` share the same registrable domain (`<domain>`) so `SameSite=Lax` cookies are treated as **same-site** (Decision D2).
- **Google Cloud Console OAuth 2.0:**
  - Authorized JavaScript origins: `https://app.<domain>`
  - Authorized redirect URIs: `https://api.<domain>/api/auth/google/callback`
  - OAuth consent screen: Publish status **In production** (otherwise only test users can sign in).

---

## 7. Safe Migration Execution Plan

Never run `prisma migrate dev` or `prisma db push` against staging or production.

1. **Snapshot / Branch First:** Create a Neon backup branch (e.g. `backup-pre-deploy-YYYYMMDD`) from production `main` before running any migration.
2. **Dry-Run on Neon `staging` branch:**
   ```bash
   # Use DIRECT_URL (non-pooled) for migrations
   DATABASE_URL="$STAGING_DIRECT_URL" npx prisma migrate status
   DATABASE_URL="$STAGING_DIRECT_URL" npx prisma migrate deploy
   DATABASE_URL="$STAGING_DIRECT_URL" npx prisma migrate status
   ```
   Confirm all **7 migrations** apply cleanly in order:
   1. `20261020000000_create_core_tables`
   2. `20261219120000_add_auth_tables_and_account_status_enum`
   3. `20261219121000_enforce_missing_fks_and_clean_indexes`
   4. `20261219130000_add_auth_security_fields`
   5. `20261219221500_add_notification_preferences`
   *(Plus the 2 pre-existing baseline migrations already in `backend/prisma/migrations/`.)*
3. **Production Apply:** Only after staging passes smoke tests, run `npx prisma migrate deploy` via Render pre-deploy command (or manually with production `DIRECT_URL`).
4. **Verify:** Run `npx prisma migrate status` against production `DIRECT_URL` → must report `Database schema is up to date!`.

---

## 8. Rollback Plan

### Frontend (Vercel)
- Open Vercel → Deployments → select previous healthy deployment → **Promote to Production** (instant atomic rollback, < 30 seconds).

### Backend (Render)
- Open Render → Events/Deploys → select previous healthy deploy → **Rollback to this deploy** (restarts container on previous image).
- Check `GET https://api.<domain>/api/health` returns `200`.

### Database (Neon)
- **Additive schema changes (preferred):** Old app code continues running cleanly against newly added nullable columns/tables (no DB rollback needed).
- **Critical migration failure / data corruption:**
  1. Immediately put API in maintenance / roll back Render deploy.
  2. Restore Neon production branch using **Point-in-Time Restore** (to timestamp immediately before migration) or promote `backup-pre-deploy-YYYYMMDD`.
  3. Verify `GET /api/health` and auth login before reopening traffic.
  4. Never run destructive `DROP TABLE` / `prisma migrate reset` on production.

---

## 9. Production Smoke Test Script (Post-Deploy)

Run these checks immediately after DNS, migrations, Render, and Vercel go live:

1. **API Health & Security Headers**
   ```bash
   curl -i https://api.<domain>/api/health
   # Expect: 200 OK, {"status":"ok","database":"connected",...}
   # Headers: strict-transport-security, x-content-type-options: nosniff, x-frame-options: DENY
   # Absent: x-powered-by
   ```
2. **Frontend Availability & Security Headers**
   ```bash
   curl -I https://app.<domain>/
   # Expect: 200 OK, x-frame-options: DENY, x-content-type-options: nosniff, permissions-policy with camera=(self)
   # Absent: x-powered-by
   ```
3. **HTTPS & CORS Enforcement**
   - Confirm `http://api.<domain>/api/health` redirects/upgrades to HTTPS.
   - Confirm preflight `OPTIONS` from `https://app.<domain>` succeeds and from `https://evil.example` is rejected (`403` / no `Access-Control-Allow-Origin`).
4. **End-to-End Authenticated Browser Flows (Two Browser Contexts)**
   - Register new account → receive real verification email → verify via `/auth/verify-email?token=...`.
   - Sign in → verify `access_token` (`HttpOnly`, `Secure`, `SameSite=Lax`), `refresh_token` (`Path=/api/auth/refresh`), and no tokens in `localStorage`.
   - Mutating request (`PATCH /api/users/me` or create workspace) succeeds with `X-CSRF-Token` (**proves B2 fixed**).
   - Connect Google account in `/settings?tab=security` → confirm `?google=linked` redirect; confirm invalid password fails.
   - Upload PNG avatar in `/settings?tab=profile` → reload and confirm persistence; confirm SVG rejected.
   - Create workspace → invite second account → accept invite → verify real-time notification via `/notifications` Socket.IO.
   - Send direct message across two browsers → confirm instant delivery + read receipt + refresh persistence.
   - Create instant meeting → enter pre-join lobby → join LiveKit room from both browsers → test audio, video, screen share, chat, reaction, mute, leave, and end meeting.
   - Change theme (Light/Dark/System) and notification preferences → reload and confirm persistence.
   - Sign out → confirm `/auth/sign-in` redirect and protected API returns `401`.
   - Check browser console (`0` errors, `0` hydration warnings) and Render logs (`0` unhandled exceptions, `0` query-string tokens logged).
