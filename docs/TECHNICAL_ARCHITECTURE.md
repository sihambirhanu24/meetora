# Meetora — Technical Architecture

> **Document Status:** Planning Blueprint (v1.0) — December 19, 2026  
> **Guiding Principle:** Preserve the proven NestJS + Next.js 14 + PostgreSQL/Prisma + LiveKit stack. Only add lightweight, high-value libraries where clearly justified (no Kafka, Redis, GraphQL, microservices, or unnecessary complexity for v1).

---

## 1. High-Level Target Architecture

```mermaid
flowchart TB
  subgraph Edge["Edge / Browser"]
    B["User / Guest Browser"]
  end

  subgraph FE["Frontend — Vercel (Next.js 14.2+ App Router)"]
    MW["middleware.ts (soft cookie check)"]
    AUTH_L["(auth) Layout"]
    APP_L["(app) Responsive Shell"]
    MTG_L["(meeting) LiveKit Lobby & Room"]
    RQ["React Query + Single apiClient (axios)"]
    UI["Radix / shadcn/ui + Tailwind CSS Vars"]
  end

  subgraph BE["Backend — Render (NestJS 10, Strict TS)"]
    SEC["Helmet + Trust Proxy + CORS + CSRF + ThrottlerGuard"]
    PIPE["Global ValidationPipe + AllExceptionsFilter + Safe Logger"]
    MODS["Auth · Users · Workspaces · Meetings · Messages · Notifications · Search · Recordings · Health"]
    WS["Hardened MeetingsGateway (Socket.IO, cookie auth)"]
    SCHED["@nestjs/schedule (DB cleanup jobs)"]
    EMAIL["EmailModule (SMTP, escaped HTML)"]
  end

  subgraph Data["Data & Media"]
    PG[("Neon PostgreSQL (Prisma, pooled + DIRECT_URL)")]
    LK["LiveKit Cloud (A/V + DataChannel + Egress P1)"]
    S3[("S3-Compatible Storage (P1 Recordings)")]
    G["Google OAuth 2.0"]
  end

  B --> MW --> AUTH_L & APP_L & MTG_L
  APP_L & AUTH_L & MTG_L --> RQ --> SEC --> PIPE --> MODS
  MTG_L -->|"WebRTC"| LK
  MTG_L -.->|"Cookie Auth WS"| WS
  MODS --> PG
  WS --> PG
  SCHED --> PG
  MODS --> EMAIL
  MODS --> G
  MODS --> LK
  LK -.->|"Signed Webhooks / Egress (P1)"| MODS
  LK -.->|"Recordings (P1)"| S3
```

---

## 2. Minimal Justified Additions to Existing Stack

| Layer | Existing | Justified Additions (Small, Standard) | Rationale |
|---|---|---|---|
| **Frontend UI** | Tailwind CSS, `lucide-react` | **Radix UI primitives** (Dialog, DropdownMenu, Tabs, Switch, Popover, Select) via shadcn/ui pattern; `clsx` + `tailwind-merge` + `class-variance-authority` | Replaces 8 inaccessible custom modals & copy-pasted styles with WCAG-compliant primitives |
| **Frontend UX** | None | `sonner` (toast notifications), `next-themes` (light/dark/system) | Replaces native `alert()`/`confirm()`/`prompt()` and fixes broken dark mode toggle |
| **Frontend Forms** | `react-hook-form`, `zod`, `@hookform/resolvers` | None (keep & standardize; remove `js-cookie` once HttpOnly cookie reads are deleted) | Already installed; just unify usage |
| **Backend Security** | `@nestjs/throttler`, `cookie-parser`, `bcrypt` | `helmet` | Industry-standard HTTP security headers |
| **Backend Ops** | None | `@nestjs/schedule` (cron cleanup for expired tokens/attempts), optional `@nestjs/swagger` | Needed for DB hygiene & generated API contract docs |
| **Backend Quality** | Jest, Supertest, ESLint | None (enable `strictNullChecks` / `strict` in `tsconfig.json`) | Catches `req.user.userId` and null-deref bugs at compile time |

---

## 3. Frontend Architecture

### 3.1 Directory Layout (Proposed Clean Structure)
```text
frontend/src/
  app/
    (marketing)/page.tsx, terms/, privacy/
    (auth)/layout.tsx, auth/{sign-in,sign-up,verify-email,forgot-password,reset-password}/
    (app)/layout.tsx, dashboard/, meetings/, workspaces/, messages/, profile/, settings/, notifications/ (P1), recordings/ (P1)
    (meeting)/meetings/[id]/page.tsx, join/[inviteToken]/page.tsx (P1)
    error.tsx, global-error.tsx, not-found.tsx
  components/
    ui/          # Design-system primitives (Button, Input, Dialog, Badge, Skeleton, ...)
    layout/      # AppSidebar, AppHeader, MobileNav, SidebarContext, CommandSearch
    shared/      # EmptyState, ConfirmDialog, Avatar, StatusBadge, SafeLink
  features/
    auth/        # api, hooks (split query vs mutations), schemas, components
    meetings/    # api, hooks, schemas, components (UnifiedMeetingModal, PreJoinLobby, MeetingRoom)
    workspaces/  # api, hooks, schemas, components
    messages/    # api (using shared apiClient!), hooks, schemas, components
    notifications/
    profile/
    search/
    recordings/  # P1
  lib/
    api/client.ts          # Single Axios instance + refresh interceptor + error parser
    config/env.ts          # Validated NEXT_PUBLIC_* constants
    security/url.ts        # isSafeInternalPath(), isSafeExternalUrl()
    validation/password.ts # Synced with backend policy
    utils/cn.ts, date.ts   # Timezone conversion helpers
  types/
    account-status.ts, api.ts
  middleware.ts
```

### 3.2 State Management Strategy
- **Server state:** TanStack React Query (`@tanstack/react-query`).
  - Disable retries on `401`, `403`, `404`.
  - Centralized query keys per feature.
  - On logout or unrecoverable refresh failure → **`queryClient.clear()`** (prevents cross-user cache leaks).
- **UI/local state:** React state + narrow Context providers (`SidebarContext`, `ThemeProvider`).
- **Form state:** React Hook Form + Zod resolver **everywhere** (zero raw `useState` forms for complex entities).
- **No Redux/Zustand needed** unless in-meeting local state becomes deeply shared across drawers (evaluate during Phase 2).

### 3.3 API Communication & Error Handling
- Single `apiClient` (`withCredentials: true`, base URL from validated `env.ts`).
- Interceptor fixes:
  - Skip refresh for `/auth/login`, `/auth/register`, `/auth/refresh`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/verify-email`, `/auth/logout`.
  - Mark queued retried requests with `_retry = true`.
  - Guard `error.config` existence.
  - Redirect to `/auth/sign-in?returnUrl=<encodedSafePath>` instead of dropping path.
- Shared `extractApiErrors(error)` helper maps backend `{ message, errors: [{ field, errors }] }` directly into RHF `setError()` fields and displays friendly toast fallbacks.

---

## 4. Backend Module Boundaries & Repairs

| Module | Boundary / Responsibility | Changes Needed |
|---|---|---|
| `Config` | Typed env validation on startup (`Joi`/`zod` or custom validator in `ConfigModule.forRoot`) | **Fail fast** if `JWT_SECRET`, `DATABASE_URL`, or production `SMTP_*`/`LIVEKIT_*` are missing or weak; disallow `EMAIL_PROVIDER=console` in prod |
| `HealthModule` `[PROPOSED]` | `GET /api/health` (DB ping + uptime, zero secrets) | Render deployment health checks |
| `PrismaModule` | DB lifecycle + graceful shutdown | Keep `@Global()`; add `enableShutdownHooks()` |
| `AuthModule` | Identity, JWT, refresh tokens, sessions, OAuth, lockout | SHA-256 refresh tokens, atomic rotation, real reuse detection, `sid`-based logout, `resetPassword` revoke, **D5** `VerifiedEmailGuard`, **D8** explicit Google linking + `oauth_state` CSRF, hashed verify/reset tokens, `resend-verification`, `isCurrent` session flag |
| `UsersModule` | Profile, activity, personal room slug, safe user search | Unify `personalRoomSlug`, remove hardcoded storage stub, add scoped `GET /api/users/search` |
| `WorkspacesModule` | Workspaces, RBAC, invites, memberships | Transactional ops, owner-only admin management, hashed invite tokens, email normalization, invite preview endpoint, `leave`, wire notifications |
| `MeetingsModule` | Meetings CRUD, RSVP, personal rooms, guest join (P1), LiveKit tokens, `MeetingsGateway` | `JwtModule.registerAsync`, `workspaceId` support, `DELETE`, partial date fix, `@IsEmail`, `personalRoomSlug`, LiveKit `user.id` identity & role grants, hardened WS gateway |
| `MessagesModule` | DMs, group chats, workspace channels (P1) | Fix `req.user.userId` → `@CurrentUser() user.id`, workspace member checks, upsert re-add, bounded pagination, N+1 fix |
| `NotificationsModule` | Notification storage & delivery | UUID/array-max validation, 404 on missing delete, wire producers from Meetings/Workspaces/Messages |
| `RecordingsModule` | Recording metadata & share tokens (P1: LiveKit Egress + S3) | Crypto-random `shareToken`, strip from non-owner responses, filter deleted, fix `BigInt` JSON hazard |
| `SearchModule` | Multi-entity search | Validated query DTO, safe email scoping, add messages/recordings (P1) |
| `EmailModule` | Transactional emails | Escape all HTML inputs, validate URLs, derive SMTP `secure` from port, plain-text fallback |
| `CleanupModule` `[PROPOSED]` | Scheduled DB hygiene (`@nestjs/schedule`) | Prune expired `refresh_tokens` & old `login_attempts` |

---

## 5. Authentication & Cookie Architecture

```mermaid
sequenceDiagram
  participant Browser
  participant Next as Next.js (Vercel)
  participant API as NestJS (Render)
  participant DB as PostgreSQL

  Browser->>API: POST /api/auth/login (credentials)
  API->>DB: Verify password, create RefreshToken (SHA-256 hash, family, sid)
  API-->>Browser: Set-Cookie access_token (15m, HttpOnly, {sub, email, sid}) + refresh_token (30d, HttpOnly, path=/api/auth/refresh)

  Browser->>API: GET /api/meetings (expired access_token)
  API-->>Browser: 401 Unauthorized
  Browser->>API: POST /api/auth/refresh (sends refresh_token cookie)
  API->>DB: Tx: find by SHA-256 hash (incl. revoked!). If revoked -> revoke entire family (401). Else mark old revoked + insert new in same family.
  API-->>Browser: New access_token + rotated refresh_token
  Browser->>API: Retry GET /api/meetings (success)

  Browser->>API: POST /api/auth/logout (access_token with sid)
  API->>DB: Revoke RefreshToken by sid (works even though refresh_token path differs!)
  API-->>Browser: Clear cookies + 200 OK
```

**Deployment Cookie Strategy — APPROVED (`D2`):**
- **Production:** Frontend at `https://app.<custom-domain>` (Vercel) + Backend at `https://api.<custom-domain>/api` (Render) → `HttpOnly; Secure; SameSite=Lax`, exact-origin CORS (`credentials: true`), Origin/CSRF validation on all mutating requests. Host-only cookies on `api.<custom-domain>` are treated as **same-site** with `app.<custom-domain>` across Safari, Brave, and Chrome.
- **Local Development:** Frontend `http://localhost:3002` + Backend `http://localhost:3001/api` + Socket.IO `http://localhost:3001` → `HttpOnly; Secure: false; SameSite=Lax`, exact-origin allowlist `['http://localhost:3002']`.

---

## 6. Real-Time & LiveKit Architecture — APPROVED (`D3`)

| Channel | Technology | Auth | Usage |
|---|---|---|---|
| **Audio / Video / Screen Share** | **LiveKit Cloud** | Short-lived LiveKit JWT minted by `POST /api/meetings/:id/livekit-token` (`identity = user.id`) | All meeting media & participant connectivity |
| **In-Meeting Chat, Reactions, Raise Hand** | **Socket.IO** (`/meetings` namespace) for real-time delivery + **REST** for history/persistence + **PostgreSQL** | HttpOnly `access_token` cookie parsed from handshake headers; JWT verified via `ConfigService.getOrThrow('JWT_SECRET')`; per-event DB membership authorization | Live collaboration inside meetings (P0) |
| **DMs / Group / Channel Chat (P1)** | **Socket.IO** (`/messages` namespace) + **REST** persistence + **PostgreSQL** | Same cookie auth + active `ConversationParticipant` check | Real-time messaging fanout (P1) |
| **Waiting Room / Host Moderation (P1)** | LiveKit Server SDK (`RoomServiceClient`) + Socket.IO room events | Host `roomAdmin` check server-side | Admit/deny guests, mute/kick, end for all |

*Full canonical event contracts (`meeting:*`, `conversation:*`, `message:*`) and reconnection/REST catch-up behavior are defined in [ARCHITECTURE_DECISIONS.md §D3](file:///home/sunlit24/Desktop/liveproject/docs/ARCHITECTURE_DECISIONS.md).*

---

## 7. Database Schema Evolution (Target Changes)

Preserves all 15 existing models; repairs migrations & adds minimal missing integrity links:

| Model / Change | Action | Purpose |
|---|---|---|
| `datasource db` | Add `directUrl = env("DIRECT_URL")`; make `shadowDatabaseUrl` unnecessary for prod deploys | Neon pooled vs direct migrations |
| Migration baseline | Squash/baseline clean migration history matching `schema.prisma` | Fixes broken `0_init` / `P3018` |
| `User` | Add `googleId String? @unique`, `googleEmail String?`, `googleLinkedAt DateTime?`, `passwordHash String?` (nullable for Google-only sign-ups, **D8**), `personalRoomSlug String @unique`, `passwordChangedAt DateTime?`, `lockedUntil DateTime?`. Set `accountStatus` to `UNVERIFIED` on email/password registration (**D5**). | Explicit Google linking, safe personal rooms, soft verification gating, accurate security settings, non-blocking lockout |
| `Meeting` | Add `workspaceId String?` (FK → `Workspace`), `inviteTokenHash String? @unique`, `guestAccessEnabled Boolean @default(false)`, `waitingRoomEnabled Boolean @default(true)` | Workspace meetings + P1 external guest links |
| `Recording` | Add FKs `hostId → User`, `workspaceId → Workspace`; add `storageKey String?`, `egressId String?`; change `fileSize` serialization to string/number | Referential integrity + P1 Egress + no `BigInt` crash |
| `Conversation` | Add FK `workspaceId → Workspace` (`onDelete: Cascade`) | Prevent orphaned channels |
| Enums | Convert string status/role/type fields (`MeetingStatus`, `MeetingType`, `ParticipantStatus`, `ParticipantRole`, `WorkspaceRole`, `InvitationStatus`, `ConversationType`, `MessageType`, `RecordingStatus`, `NotificationType`) | DB-level & compile-time integrity |
| Indexes | Remove redundant `@@index` on `@unique` fields (`RefreshToken.tokenHash`, `Workspace.slug`, `WorkspaceInvitation.token`) | Clean indexes |

---

## 8. Shared Validation & Security Boundaries

1. **Contract Discipline:** Maintain clean DTOs + OpenAPI spec (or exported shared types) so frontend Zod schemas match backend DTOs 1:1.
2. **Backend Defense-in-Depth:**
   - `helmet()` + strict CORS allowlist (no `localhost` in prod).
   - `trust proxy` set explicitly (`1` on Render).
   - Global `ThrottlerGuard` (`APP_GUARD`) with tighter limits on auth/guest endpoints.
   - CSRF: `SameSite=Lax` (custom domain) + Origin header check on mutating cookie-auth requests.
   - `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`.
   - `AllExceptionsFilter`: generic message on 5xx non-`HttpException` errors in production.
   - Strict TypeScript (`strictNullChecks: true`, `noImplicitAny: true`).
3. **Frontend Defense-in-Depth:**
   - Security headers & CSP in `next.config.js` (allowing LiveKit WSS & API origins explicitly).
   - `isSafeInternalPath()` / `isSafeExternalUrl()` before every redirect/open.
   - Zero `dangerouslySetInnerHTML`, zero tokens in `localStorage`.
   - `queryClient.clear()` on logout.
4. **Cross-cutting Secrets Rule:** Never commit `.env` files, redact Neon/SMTP/token values in docs/logs, sanitize `backend/prisma/MIGRATION_REPAIR.md` if shared publicly.

---

## 9. Approved Decisions & Remaining Sub-Decisions

All primary architectural decisions (**D1–D8**) are **APPROVED** and documented in [ARCHITECTURE_DECISIONS.md](file:///home/sunlit24/Desktop/liveproject/docs/ARCHITECTURE_DECISIONS.md).

**Remaining Unresolved Sub-Decisions (S1–S7):**
- **S1:** Exact custom domain name for `app.<domain>` / `api.<domain>` (before Phase 3).
- **S2:** Final P1 recordings object storage provider: **Cloudflare R2** (recommended: $0 egress) vs **AWS S3** (before Phase 4).
- **S3:** CSRF depth: Origin/Referer verification only vs Origin check + double-submit `X-CSRF-Token` (before Phase 0).
- **S4:** Multi-instance Socket.IO Redis adapter (only when scaling beyond 1 Render instance).
- **S5:** Google linking email match: require `googleEmail === user.email` vs allow distinct Google email displayed separately (before Phase 0).
- **S6:** Confirm P1 recording soft-delete retention window (proposed: 30 days) and failed-egress cleanup (7 days).
- **S7:** Archive location for the 3 stale root draft reports (`ERRORS_FIXED.md`, `TASK_4...`, `TASK_5...`).
