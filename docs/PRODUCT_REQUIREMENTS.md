# Meetora — Product Requirements & Role Matrix

> **Document Status:** Planning Blueprint (v1.0) — December 19, 2026  
> **Convention:** `[EXISTING]` = verified in current codebase; `[REPAIR]` = exists with audit defects; `[PROPOSED]` = does not exist yet.

---

## 1. User Roles (Minimal, Purposeful Set)

Meetora defines **7 roles** across global account context, meeting context, and workspace context. No additional roles (e.g., platform super-admin, billing manager, workspace guest) are introduced for v1.

> **Schema Note:** `WorkspaceMember.role` currently documents `"owner, admin, member, guest"` in `backend/prisma/schema.prisma:269`. The `guest` workspace role is unused and intentionally excluded from the v1 product role model (external collaboration uses Guest meeting links instead).

### 1.1 Role Definitions

| Role | Context | Description |
|---|---|---|
| **Guest** | Unauthenticated / External | A visitor browsing public pages or joining a specific meeting via an external signed invite link without creating an account. |
| **Registered User** | Global (Authenticated) | An authenticated user with a verified (or pending-verification) Meetora account, able to create meetings, manage their personal room, create/join workspaces, message users, and manage profile/sessions. |
| **Meeting Host** | Per-Meeting | The creator/owner of a meeting (or assigned co-host if introduced later). Controls meeting lifecycle, configuration, invites, recording, and participant moderation. |
| **Meeting Participant** | Per-Meeting | An invited registered user or admitted guest attending a meeting. Can configure devices, publish A/V (subject to host mute/lock), screen share (if allowed), chat, and react. |
| **Workspace Owner** | Per-Workspace | The creator of a workspace. Holds full administrative authority including deleting the workspace, managing admins, and transferring ownership (P1). |
| **Workspace Administrator** | Per-Workspace | A delegated manager within a workspace. Can edit workspace details, invite/remove `member`s, manage workspace channels, and view workspace resources—cannot delete the workspace or modify the owner/other admins. |
| **Workspace Member** | Per-Workspace | A standard member of a workspace. Can view workspace info/members, participate in workspace channels and meetings, and voluntarily leave the workspace. |

---

## 2. Permissions Matrix

### 2.1 Global & Account Actions

| Action | Guest | Registered User (`UNVERIFIED`) | Registered User (`ACTIVE`) |
|---|:---:|:---:|:---:|
| View public landing `/`, `/terms`, `/privacy` | ✅ | ✅ | ✅ |
| Register, sign in, Google OAuth (new verified email), reset password | ✅ | — | — |
| Verify email / resend verification | ✅ (token) | ✅ | — |
| View & edit own profile, theme, timezone | ❌ | ✅ | ✅ |
| Change password, view & revoke active sessions | ❌ | ✅ | ✅ |
| Explicitly connect/unlink Google account *(D8, reauth required)* | ❌ | ✅ | ✅ |
| Join existing meeting as invited participant | ❌ | ✅ | ✅ |
| View public shared recording *(P1, valid `shareToken`)* | ✅ | ✅ | ✅ |
| Join meeting via valid external guest link *(P1)* | ✅ | ✅ | ✅ |
| Create instant / scheduled meetings, personal room *(D5)* | ❌ | ❌ (`403 EMAIL_NOT_VERIFIED`) | ✅ |
| Create workspaces, send workspace email invites *(D5)* | ❌ | ❌ (`403 EMAIL_NOT_VERIFIED`) | ✅ |
| Initiate new DMs / group chats / channels *(D5)* | ❌ | ❌ (`403 EMAIL_NOT_VERIFIED`) | ✅ |
| Generate public recording share link *(P1, D5)* | ❌ | ❌ (`403 EMAIL_NOT_VERIFIED`) | ✅ |

### 2.2 Meeting Actions

| Action | Guest (via link) | Meeting Participant | Meeting Host |
|---|:---:|:---:|:---:|
| Access pre-join lobby | ✅ (valid token) | ✅ | ✅ |
| Join room (directly or via waiting room if enabled) | ✅ (when admitted) | ✅ | ✅ |
| Toggle own mic/camera, choose devices | ✅ | ✅ | ✅ |
| Share screen (if host allows) | Configurable | ✅ | ✅ |
| Send in-meeting chat & reactions | ✅ | ✅ | ✅ |
| Raise / lower hand | ✅ | ✅ | ✅ |
| Edit meeting details, time, or invite list | ❌ | ❌ | ✅ |
| Cancel / delete meeting | ❌ | ❌ | ✅ |
| Admit / deny waiting guests `[PROPOSED]` | ❌ | ❌ | ✅ |
| Mute / remove participant `[PROPOSED]` | ❌ | ❌ | ✅ |
| End meeting for all `[PROPOSED]` | ❌ | ❌ | ✅ |
| Toggle guest link / regenerate link `[PROPOSED]` | ❌ | ❌ | ✅ |
| Start / stop recording `[PROPOSED]` | ❌ | ❌ | ✅ |
| View meeting history & recordings | ❌ (unless shared) | ✅ (view only) | ✅ (manage/share/delete) |

### 2.3 Workspace Actions

| Action | Workspace Member | Workspace Admin | Workspace Owner |
|---|:---:|:---:|:---:|
| View workspace details, member list, channels | ✅ | ✅ | ✅ |
| Create/join workspace meetings | ✅ | ✅ | ✅ |
| Send messages in joined channels | ✅ | ✅ | ✅ |
| Leave workspace `[PROPOSED]` | ✅ | ✅ | ❌ (transfer first) |
| Edit workspace name/description/settings | ❌ | ✅ | ✅ |
| Invite `member` | ❌ | ✅ | ✅ |
| Invite `admin` | ❌ | ❌ *(audit fix)* | ✅ |
| Remove `member` / cancel member invite | ❌ | ✅ | ✅ |
| Promote/demote/remove `admin` | ❌ | ❌ *(audit fix)* | ✅ |
| Transfer ownership `[PROPOSED]` | ❌ | ❌ | ✅ |
| Delete workspace | ❌ | ❌ | ✅ |

---

## 3. Feature Prioritization (P0 / P1 / P2)

### 3.1 P0 — Essential for a Working, Secure Product

| ID | Feature | Baseline | Dependencies | Measurable Acceptance Criteria (P0) |
|---|---|---|---|---|
| **P0-01** | Clean Prisma migrations, `DIRECT_URL`, FKs, enums & `googleId` baseline | `[REPAIR]` | Blocks all backend/deployment work | `prisma migrate deploy` succeeds from an empty PostgreSQL DB (0 errors); `prisma validate` passes; 100% of models have proper FK constraints; `AccountStatus` enum applied; `googleId` unique. |
| **P0-02** | Backend security hardening (Helmet, `ThrottlerGuard`, CSRF/Origin, `trust proxy`, `AllExceptionsFilter`, strict `MeetingsModule` JWT, `EmailService` HTML escaping, `/api/health`) | `[REPAIR]` | P0-01 | Zero hardcoded JWT secrets in repo; `11th` req/min to throttled endpoint returns `429`; cross-origin state-changing POST without allowed `Origin` returns `403`; HTML tags in meeting title render escaped in email; `GET /api/health` returns `200 { status: 'ok' }`. |
| **P0-03** | Auth & session lifecycle (SHA-256 refresh, atomic rotation, reuse detection, `sid` logout, reset revokes tokens, **D5** soft verification guard, **D8** explicit Google link, resend verification, relax password regex) | `[REPAIR]` | P0-01, P0-02 | Refresh lookup uses single indexed query (no bcrypt loop); reusing rotated token returns `401` and revokes 100% of family; logout sets `isRevoked=true` in DB; password reset revokes 100% of user sessions; `UNVERIFIED` user gets `403 EMAIL_NOT_VERIFIED` on meeting/workspace/invite/DM creation; existing email Google login NEVER auto-links or clears password. |
| **P0-04** | Unit & E2E test suite green for Auth + critical security invariants | `[REPAIR]` | P0-01, P0-03 | `npm test` passes with **0 failures**; `npm run test:e2e` runs against `/api/*` with cookies and passes register → verify → login → refresh → reuse → logout → reset → `UNVERIFIED` gate → Google conflict. |
| **P0-05** | Frontend foundation: upgrade `next@14.2+`, security headers/CSP, delete backup/dead files, design tokens, **D6** Light+Dark themes (`next-themes`), Radix/shadcn UI primitives, `sonner` toasts | `[PROPOSED]` | None (parallelizable) | `next build` exits `0`; 0 backup/dead files remain; 0 raw hex brand literals inside `components/`; theme switches Light ↔ Dark ↔ System with persistence across reload and zero hydration warnings; WCAG AA contrast verified in both themes. |
| **P0-06** | Route-group layouts (`(marketing)`, `(auth)`, `(app)`, `(meeting)`), `middleware.ts`, `error.tsx`, `not-found.tsx`, `loading.tsx`, shared `apiClient` + React Query hardening | `[PROPOSED]` | P0-05 | All routes usable at `375px`, `768px`, `1280px`, `1536px` with zero sidebar/header overlap; single shared `apiClient` used across 100% of feature APIs; logout invokes `queryClient.clear()`; unauthenticated `/dashboard` redirects cleanly with `?returnUrl=`. |
| **P0-07** | **D7** Public Landing Page `/` + Redesigned Auth flows (sign-in, sign-up, Google OAuth, forgot/reset, verify-email loop fix, resend verification, `/terms`, `/privacy`) | `[REPAIR]` | P0-03, P0-06 | `/` renders full responsive landing page (zero auto-redirect flash); `/auth/verify-email` sends **exactly 1** POST request; `/terms` and `/privacy` return `200`; all 5 auth screens share `(auth)` split layout. |
| **P0-08** | Redesigned Dashboard (real stats, upcoming meetings, activity, quick actions — zero fake widgets) | `[REPAIR]` | P0-06, P0-09, P0-11 | 100% of numbers/cards backed by live API responses; **0** hardcoded storage bars, fake status labels, or dead buttons; recordings links hidden (**D4**). |
| **P0-09** | Meetings Core (instant, scheduled with timezone & `workspaceId`, secure `personalRoomSlug`, edit/cancel/delete, history/filters/tabs) | `[REPAIR]` | P0-01, P0-06 | Scheduling with a `workspaceId` returns `201` (no `400`); non-UTC scheduled time matches exact UTC instant in DB; personal room slug identical across Dashboard/Profile/Meetings and cannot be hijacked by 6-char UUID prefix; `Edit`, `Cancel`, `Delete`, `dateFilter`, and `View Toggle` all function. |
| **P0-10** | LiveKit Pre-Join Lobby & Meeting Room + **D3** Socket.IO chat/reactions/hand-raise (REST persistence) | `[REPAIR]` | P0-02, P0-09 | Zero `document.cookie` reads in frontend; `?camera=false&microphone=false` honored in lobby; 2 authenticated users connect via LiveKit with `user.id` identity, share screen, exchange Socket.IO messages persisted in PostgreSQL, survive 1 simulated disconnect/reconnect with REST catch-up, and trigger `leftAt` on exit. |
| **P0-11** | Workspaces Core (CRUD, RBAC fixes, invite flow + `/workspaces/invitations/[token]`, member list, leave workspace) | `[REPAIR]` | P0-01, P0-06 | Admin attempting to invite/demote/remove another Admin receives `403`; raw invite `token` never appears in API JSON; accepting an invite twice fails gracefully (`400`/`409`); zero native `confirm()`/`prompt()`/`alert()`. |
| **P0-12** | Messaging Core — DMs & Group Chats (fix `req.user.userId`, real user search, fix `createdById` bug, `<Suspense>`, shared `apiClient`) | `[REPAIR]` | P0-01, P0-06 | All 12 `/api/messages/*` routes authenticate via `user.id`; `NewConversationModal` fetches real users (0 mock data) and submits cleanly; non-creator sees the *other* participant's name/avatar in DM; `messages/page.tsx` builds cleanly with `<Suspense>`. |
| **P0-13** | Profile & Settings (real Active Sessions UI, **D8** Connect/Unlink Google UI with reauth, real `passwordChangedAt`, `AccountStatus` badges, working Resend Verification, Theme switch) | `[REPAIR]` | P0-03, P0-06 | Active Sessions lists live DB rows with `isCurrent` badge, revoke removes row immediately, Sign Out All clears all sessions; Google connect requires `currentPassword` and refuses unlink if `passwordHash === null`; `GeneralSettings` renders real status label (never hardcoded `"Active"`). |
| **P0-14** | Deployment readiness (**D2** `app.<domain>` + `api.<domain>`, Vercel, Render, Neon, `SameSite=Lax`, exact-origin CORS, CSRF, CI pipeline) | `[PROPOSED]` | P0-01..P0-13 | `render.yaml` & GitHub Actions CI (`typecheck`, `lint`, `test`, `build`) pass; production cookies carry `HttpOnly; Secure; SameSite=Lax`; zero `localhost` in production CORS; Google OAuth + refresh + Socket.IO verified across Chrome & Safari. |

### 3.2 P1 — Important for a Complete Collaboration Platform

| ID | Feature | Baseline | Dependencies |
|---|---|---|---|
| **P1-01** | Recordings Pipeline v1 (**D4**): LiveKit Egress + S3-compatible storage (evaluating Cloudflare R2 vs AWS S3) + `WebhookReceiver` + `/recordings` page + presigned playback + revocable share links + retention policy | `[REPAIR]` / `[PROPOSED]` | P0-09, P0-10, S2 storage choice |
| **P1-02** | External Guest Meeting Join Links (`/join/[token]` + waiting-room admission + scoped guest LiveKit tokens) | `[PROPOSED]` | P0-09, P0-10 |
| **P1-03** | Host Moderation Controls (mute/remove participant, lock room, end meeting for all via LiveKit server API) | `[PROPOSED]` | P0-10 |
| **P1-04** | Workspace Channels (member-verified channel creation & messaging) + real-time **Socket.IO** delivery for DMs/groups/channels (**D3**) | `[REPAIR]` / `[PROPOSED]` | P0-11, P0-12 |
| **P1-05** | Event-Driven Notifications (wire existing backend producers + `/notifications` inbox page + persisted preferences) | `[REPAIR]` / `[PROPOSED]` | P0-09, P0-11, P0-12 |
| **P1-06** | Global Command Search (`Cmd+K` expanded to messages & recordings) | `[REPAIR]` | P0-12, P1-01 |
| **P1-07** | Account Deletion / Soft Delete & Workspace Ownership Transfer | `[PROPOSED]` | P0-03, P0-11 |
| **P1-08** | Scheduled DB Cleanup Jobs (`@nestjs/schedule` for expired refresh tokens, login attempts, failed egress records, deleted recordings past 30-day retention) | `[PROPOSED]` | P0-03, P1-01 |

### 3.3 P2 — Advanced Features for Later Releases

| ID | Feature | Dependencies |
|---|---|---|
| **P2-01** | AI Meeting Transcripts, Summaries & Action Items | P1-06 |
| **P2-02** | Google Calendar / Outlook Two-Way Sync | P0-09, P0-03 |
| **P2-03** | Recurring Meetings & Public Booking/Availability Links | P0-09, P1-01 |
| **P2-04** | Breakout Rooms, Live Polls, Q&A & Attendance Reports | P1-01, P1-02 |
| **P2-05** | Virtual Backgrounds & Noise Suppression | P0-10 |
| **P2-06** | 2FA (TOTP / Passkeys) & Enterprise SSO/SAML | P0-03 |
| **P2-07** | Billing, Plans & Real Storage/Minutes Metering | P1-06 |
| **P2-08** | Workspace Audit Logs & Admin Analytics | P0-11, P1-02 |

---

## 4. Non-Functional Requirements

| Category | Requirement |
|---|---|
| **Security** | Zero hardcoded secret fallbacks; HTTP-only secure cookies; CSRF defense; rate limiting active on all public/auth routes; strict RBAC & IDOR checks; HTML-escaped emails; CSP & security headers; zero plaintext secrets/tokens in DB or logs. |
| **Reliability & Data Integrity** | Transactional state mutations (token rotation, invite accept, password reset); proper Prisma migrations; foreign key integrity; graceful shutdown hooks; `/api/health` endpoint; error boundaries on frontend. |
| **Performance** | O(1) indexed refresh token lookups; paginated message/notification queries (no N+1, capped `limit`); code-split LiveKit bundle; skeleton loading states; responsive optimistic/invalidated React Query caches. |
| **Accessibility** | WCAG 2.1 AA target: keyboard-navigable dialogs (focus trap, Escape close), semantic HTML (`<button>`, `<Link>`), `htmlFor`/`id` bindings, `aria-label`s on icon buttons, `role="switch"`, focus-visible rings, sufficient contrast in light & dark modes, `prefers-reduced-motion`. |
| **Responsiveness** | Full usability at `375px` (mobile), `768px` (tablet), `1280px` (laptop), and `1536px+` (desktop) — zero sidebar/header overlap. |
| **Observability** | Structured request/error logging (redacting tokens, passwords, query secrets), clear 4xx vs 5xx separation without leaking internal messages in prod. |
| **Maintainability** | Strict TypeScript on both frontend & backend; unified Zod/DTO contract; shared UI primitives; CI running typecheck, lint, unit tests, and builds on every PR. |

---

## 5. Key Release Gates

A **P0 Launch** requires:
1. All 6 Critical and all P0 High audit findings resolved and verified.
2. Fresh database spins up cleanly from `prisma migrate deploy` with zero errors.
3. Backend unit tests & E2E smoke tests pass in CI.
4. Frontend `next build` passes with zero TypeScript or `<Suspense>` errors.
5. Complete end-to-end verification of: register → verify → login (password & Google) → refresh → logout → workspace create/invite/accept → schedule/instant/personal meeting → pre-join → LiveKit A/V + chat/reactions → DM/group messaging → active session revoke.
6. Zero dead buttons, fake widgets, or 404 navigation links in the shipped UI.
