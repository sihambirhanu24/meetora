# Meetora — Implementation Roadmap & Audit Connection

> **Document Status:** Planning Blueprint (v1.0) — December 19, 2026  
> **Purpose:** Connects the target product blueprint directly to the verified audit findings, defining exactly what to reuse, repair, replace, build, and verify — in dependency order.

---

## 1. Existing Codebase Triage (Audit-Grounded)

### 1.1 Reusable Backend Modules (Keep & Harden)
| Module | Current State | Required Repairs |
|---|---|---|
| `PrismaModule` | Healthy | Add `enableShutdownHooks()` in `main.ts` |
| `AuthModule` | Strong architecture, buggy internals | SHA-256 refresh tokens, atomic rotation, real reuse detection, `sid`-based logout, `resetPassword` revocation, **D5** `VerifiedEmailGuard` (`UNVERIFIED` soft gate), **D8** explicit Google linking (`googleId` unique, reauth required, never clear password) + `oauth_state` CSRF, hashed verify/reset tokens, `resend-verification`, `isCurrent` session flag, real lockout clearing, relax password regex |
| `UsersModule` | Mostly healthy | Unify `personalRoomSlug`, remove hardcoded storage stub, add scoped `GET /api/users/search` |
| `WorkspacesModule` | Complete CRUD/invite structure | Owner-only admin RBAC, hashed invite tokens (stop returning raw token), email normalization, `$transaction` on create/accept, slug fallback, invite preview endpoint, `leave`, wire notifications |
| `MeetingsModule` | Core CRUD + LiveKit SDK working | `JwtModule.registerAsync()` (remove hardcoded secret!), `workspaceId` FK + DTO, `DELETE` endpoint, `@IsEmail`, partial date fix, `personalRoomSlug` (fix IDOR), LiveKit `user.id` identity & grants, harden `MeetingsGateway` |
| `MessagesModule` | Rich service & schema, broken controller | Fix `req.user.userId` → `@CurrentUser() user.id` (all 12 routes!), channel workspace checks, upsert re-add, capped pagination, N+1 fix, `metadata` DTO decorator |
| `NotificationsModule` | Read/list/delete working | Validate DTOs, 404 on missing delete, wire existing producers (P1) |
| `SearchModule` | Working basic search | Query DTO max length, safe email scoping, expand scope (P1) |
| `EmailModule` | Console + SMTP working | Escape HTML templates, fix SMTP `secure` port logic, plain-text fallback, block `console` in prod |

### 1.2 Backend Modules / Config Requiring Structural Repair
- `prisma/schema.prisma` + `prisma/migrations/` — Add `directUrl`, baseline broken migration chain (`0_init` / `P3018`), add missing FKs (`Recording`, `Conversation`, `Meeting.workspaceId`), convert string statuses/roles to enums, add `User` fields (`googleId`, `provider`, `personalRoomSlug`, `passwordChangedAt`, `lockedUntil`).
- `src/app.module.ts` & `src/main.ts` — Bind `ThrottlerGuard` (`APP_GUARD`), add `helmet`, `trust proxy`, CSRF/Origin protection, prod CORS cleanup, `enableShutdownHooks()`, startup env validation.
- `src/common/filters/http-exception.filter.ts` — Hide internal 5xx error messages in production.
- `src/common/interceptors/logging.interceptor.ts` — Redact query strings/sensitive fields.
- `src/recordings/recordings.service.ts` — Crypto-random `shareToken`, strip from non-owner responses, filter `deleted`, fix `BigInt` JSON serialization.
- `backend/tsconfig.json` — Enable `strictNullChecks` / `noImplicitAny` incrementally.
- `backend/package.json` — Remove `crypto` shim, move `@types/passport-google-oauth20` to `devDependencies`, add `helmet`, `@nestjs/schedule`, `@nestjs/swagger` (optional), `prisma:deploy`.
- `backend/src/auth/auth.service.spec.ts` & `test/auth.e2e-spec.ts` — Fix broken DI mocks & missing global prefix/`cookieParser`.

### 1.3 Frontend Modules to Reuse vs. Replace

| Action | Files / Modules |
|---|---|
| **Keep & Refactor** | `src/lib/api/axios.ts` (fix `_retry` & skip list), `src/features/*/api/*` (switch `messages-api.ts` to shared client), `src/features/*/hooks/*` (fix `queryClient.clear()` & workspace invalidations), `src/features/*/types/*` (dedupe types, fix `bigint`), `src/lib/validation/password.ts`, `src/types/account-status.ts`, `DeviceCheckPanel.tsx` (timer cleanup), `MeetingReadyModal.tsx`, `CreateWorkspaceModal.tsx`, `InviteMemberModal.tsx` |
| **Delete Immediately** | `src/app/meetings/[id]/{page-backup.tsx,page-full-backup.tsx,page.tsx.backup,meeting-room-with-livekit.tsx}`, `StatsCard.tsx`, `MessageComposer.tsx`, `MessageList.tsx`, `SearchBar.tsx`, `CreateWorkspaceDialog.tsx`, `ScheduleMeetingDialog.tsx` |
| **Redesign / Rebuild** | `globals.css`, `tailwind.config.ts`, `layout.tsx`, `AppSidebar`, `AppHeader`, `MobileNav`, all 5 Auth pages, `Dashboard`, `Meetings`, `MeetingsOverview`, `MeetingCard`, `MeetingFormModal`, `meetings/[id]/page.tsx` (add Pre-Join Lobby + fix HttpOnly auth), `use-meeting-socket.ts`, `NewConversationModal`, `ConversationHeader`, `ConversationList`, `ConversationPanel`, `Workspaces` pages/cards, `Profile`, `GeneralSettings`, `SecuritySettings`, `NotificationSettings`, `NotificationBell` |

### 1.4 Missing APIs to Build
- `GET /api/health` (`P0`)
- `POST /api/auth/resend-verification` (`P0` — `D5`)
- `POST /api/auth/google/link/prepare` & `DELETE /api/auth/google/link` (`P0` — `D8` explicit reauthenticated linking)
- `DELETE /api/meetings/:id` (`P0`)
- `GET /api/workspaces/invitations/:token` (`P0`)
- `POST /api/workspaces/:id/leave` (`P0`)
- `GET /api/users/search` (`P0` — safe scoped user lookup for New Conversation modal)
- `GET /api/meetings/public/:inviteToken`, `POST /api/meetings/public/:inviteToken/join`, `POST /api/meetings/:id/invite-link/rotate` (`P1` Guest Join)
- `POST /api/meetings/:id/participants/:pid/mute|remove`, `POST /api/meetings/:id/end` (`P1` Host Moderation)
- `POST /api/livekit/webhook`, `POST /api/recordings/start|stop`, `GET /api/recordings/:id/playback-url`, `DELETE /api/recordings/:id/share` (`P1` Recordings — `D4`)
- `POST /api/workspaces/:id/transfer-ownership`, `DELETE /api/users/me` (`P1`)

---

## 2. Phased Implementation Plan

### Phase 0 — Backend, Database & Security Foundation *(P0 Blockers)*
**Goal:** A secure, tested, migration-clean API ready for any frontend.
1. **Branch & clean baseline (`D1`):** Preserve all 18 original working-tree files on a backup branch + split logical commits (**only after user approves committing**); see [ARCHITECTURE_DECISIONS.md §D1](file:///home/sunlit24/Desktop/liveproject/docs/ARCHITECTURE_DECISIONS.md).
2. **Database & Prisma:** Add `directUrl`, update schema (`User`: `googleId @unique`, `googleEmail`, `googleLinkedAt`, nullable `passwordHash`, `personalRoomSlug`, `passwordChangedAt`, `lockedUntil`; `Meeting.workspaceId`; missing FKs; enums; remove redundant indexes), baseline clean migration history, verify on fresh local DB.
3. **Security & Infra (`D2`):** Add startup env validation, `helmet`, `trust proxy`, `APP_GUARD` `ThrottlerGuard`, `SameSite=Lax` cookie helper, exact-origin CORS, CSRF Origin check, `enableShutdownHooks()`, `/api/health`, safe `AllExceptionsFilter` & logger, `EmailService` HTML escaping & TLS fix.
4. **Core Module Fixes:**
   - `MeetingsModule` `JwtModule.registerAsync()`.
   - `MessagesController` (`req.user.userId` → `@CurrentUser() user.id`) + `MessagesService` hardening + `GET /api/users/search`.
   - `AuthService` & `AuthController` overhaul (SHA-256 refresh, atomic rotation, reuse detection, `sid` logout, `resetPassword` revoke, **D5** `VerifiedEmailGuard` soft gate, **D8** explicit Google linking + `oauth_state` CSRF, hashed tokens, resend endpoint, `isCurrent` session flag, real lockout).
   - `WorkspacesService` RBAC, transactions, hashed invite tokens, preview & leave endpoints.
   - `MeetingsService` & `MeetingsGateway` (`workspaceId`, `DELETE`, `personalRoomSlug`, LiveKit `user.id` identity & grants, **D3** Socket.IO cookie auth, DTO validation & canonical event contracts).
   - `RecordingsService` crypto share token, stripping, deleted filter, `BigInt` safety (**hidden in P0 per `D4`**).
5. **Quality Gate:** Fix `auth.service.spec.ts` + `auth.e2e-spec.ts`, add tests for refresh reuse, logout revocation, `UNVERIFIED` guard, Google conflict/explicit link, RBAC, and Messages auth. Enable strict TS flags incrementally. Clean `backend/package.json`.

### Phase 1 — Frontend Foundation & Design System
**Goal:** Rock-solid shell, tokens, primitives, and clean API layer.
1. Upgrade `next` to latest patched `14.2.x`; add CSP & security headers in `next.config.js`; delete backup & dead files.
2. Add minimal justified UI dependencies (Radix primitives, `clsx`, `tailwind-merge`, `cva`, `sonner`, `next-themes`); remove `js-cookie`.
3. Configure `Inter` font, CSS variable tokens in `globals.css` (removing conflicting starter gradient), `tailwind.config.ts` (`darkMode: 'class'`).
4. Build `components/ui/` primitives (Button, Input, Label, Card, Badge, Dialog, ConfirmDialog, DropdownMenu, Popover, Select, Switch, Tabs, Skeleton, EmptyState, Avatar).
5. Build `(marketing)`, `(auth)`, `(app)` (responsive sidebar context + dynamic header + full mobile drawer), and `(meeting)` route-group layouts + `middleware.ts`, `error.tsx`, `global-error.tsx`, `not-found.tsx`, `loading.tsx`.
6. Harden `lib/api/client.ts`, `lib/config/env.ts`, `lib/security/url.ts`, migrate `messages-api.ts`, fix `use-auth.ts` (`queryClient.clear()`) and React Query retry config.

### Phase 2 — Core P0 Product Redesign (End-to-End)
**Goal:** Every core user journey works cleanly with zero fake UI or 404s.
1. **Marketing & Legal (`D7`):** Public landing page on `/`, plus `/terms` and `/privacy`.
2. **Auth Flows (`D5`, `D8`):** Unified redesigned `sign-in`, `sign-up`, `verify-email` (loop fixed!), `forgot-password`, `reset-password`, persistent `UNVERIFIED` banner with resend button, Google conflict notice.
3. **Workspaces:** Directory, detail, settings (no `confirm`/`prompt`), invite modal, `/workspaces/invitations/[token]`, leave action.
4. **Meetings & LiveKit (`D3`):** Unified RHF+Zod Create/Edit modal (timezone-accurate + workspace support), tabs/filters/view toggle, delete/RSVP, **Pre-Join Lobby** + **LiveKit Room** (HttpOnly cookie auth, **Socket.IO** chat/reactions/hand-raise with REST persistence & catch-up, invite popover, dark studio UI), unified secure personal room.
5. **Dashboard:** Real metrics, upcoming meetings, activity, personal room card, workspace summary, real device check launcher.
6. **Messaging (DMs & Groups):** `<Suspense>`, mobile drill-down, rebuilt `NewConversationModal` (real user search), fixed `createdById`, reply/delete/read tracking (REST persistence).
7. **Profile & Settings (`D6`, `D8`):** Real Active Sessions UI, **Connect/Unlink Google** with password reauth, real `passwordChangedAt`, proper `AccountStatus` badges, working Resend Verification, Light/Dark/System theme switch.
8. **Global Search & Notification Bell (P0 hardened):** Safe internal navigation, mobile search trigger, **hide `/recordings` (`D4`) & `/notifications` links until P1 ships**.

### Phase 3 — P0 Deployment & Verification
1. Create `render.yaml`, `vercel.json` (if needed), GitHub Actions CI (`typecheck`, `lint`, `test`, `build`).
2. Configure Neon (`DATABASE_URL` + `DIRECT_URL`), Render (`prisma migrate deploy && node dist/main`), Vercel, custom subdomains (`app.` + `api.`) for first-party `SameSite=Lax` cookies (Decision D2).
3. Full end-to-end smoke test checklist across desktop + mobile + light/dark themes + Google OAuth + LiveKit 2-user call.

### Phase 4 — P1 Collaboration Completeness
1. External Guest Join Links (`/join/[inviteToken]`) + Waiting Room admission.
2. Host Moderation Controls (mute, kick, lock room, end meeting for all).
3. Workspace Channels + real-time WebSocket delivery for DMs/channels.
4. Event-driven Notifications (wire producers) + `/notifications` page + persisted preferences.
5. Recordings Pipeline v1 (`D4`): LiveKit Egress + S3-compatible storage (Cloudflare R2 vs AWS S3 per `S2`) + `WebhookReceiver` + `/recordings` + `/recordings/shared/[token]` + retention policy.
6. Global `Cmd+K` search expansion (messages, recordings) + workspace ownership transfer + account deletion + scheduled DB cleanup jobs.

### Phase 5 — P2 Advanced Platform Features
AI transcripts/summaries, Google/Outlook calendar sync, recurring meetings & booking links, breakout rooms/polls/Q&A, virtual backgrounds/noise suppression, 2FA/Passkeys/SSO, billing/quotas, audit logs & analytics.

---

## 3. Dependency Graph

```mermaid
flowchart LR
  P0_DB["P0.1 DB & Migrations"] --> P0_SEC["P0.2 Security & Config"]
  P0_SEC --> P0_AUTH["P0.3 Auth Overhaul"]
  P0_SEC --> P0_MODS["P0.4 Module Repairs"]
  P0_AUTH & P0_MODS --> P0_TEST["P0.5 Tests Green"]

  P1_DS["P1 Design System & Shells"] --> P2_AUTH["P2 Auth & Landing"]
  P0_AUTH --> P2_AUTH
  P1_DS & P0_MODS --> P2_WS["P2 Workspaces"]
  P1_DS & P0_MODS --> P2_MTG["P2 Meetings & LiveKit"]
  P1_DS & P0_MODS --> P2_MSG["P2 Messages"]
  P2_AUTH & P2_WS & P2_MTG --> P2_DASH["P2 Dashboard & Settings"]

  P2_DASH & P2_MSG & P0_TEST --> P3["P3 Deploy & QA"]
  P3 --> P4["P4 P1 Features (Guests, Channels, Notifications, Recordings)"]
  P4 --> P5["P5 P2 Features (AI, Calendar, Billing, 2FA)"]
```

---

## 4. Decisions Status & Remaining Sub-Decisions

- **D1–D8:** **APPROVED** — documented with full specs, security implications, and Git inspection report in [ARCHITECTURE_DECISIONS.md](file:///home/sunlit24/Desktop/liveproject/docs/ARCHITECTURE_DECISIONS.md).
- **Remaining Unresolved Sub-Decisions (S1–S7):**
  - **S1:** Exact custom domain name (`app.<domain>` + `api.<domain>`) — needed before Phase 3.
  - **S2:** Final P1 recordings object storage provider: **Cloudflare R2** vs **AWS S3** — needed before Phase 4.
  - **S3:** CSRF depth: Origin/Referer check only vs Origin + double-submit `X-CSRF-Token` — needed before Phase 0.
  - **S4:** Multi-instance Socket.IO Redis adapter — only when scaling past 1 Render instance.
  - **S5:** Google linking email policy: require `googleEmail === user.email` vs allow distinct linked Google email — needed before Phase 0.
  - **S6:** Confirm P1 recording retention windows (proposed: 30-day soft-delete purge, 7-day failed-egress cleanup).
  - **S7:** Archive destination for the 3 stale root draft reports (`ERRORS_FIXED.md`, `TASK_4...`, `TASK_5...`).

---

*Planning & ADR alignment complete. No source code, dependencies, schemas, environment files, or Git commits were changed. Awaiting approval to preserve the working tree (D1) and begin Phase 0.*
