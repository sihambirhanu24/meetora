# Meetora — Architecture Decisions Record (ADR)

> **Document Status:** APPROVED Decisions (v1.0) — December 19, 2026  
> **Scope:** Authoritative architectural decisions governing all Meetora planning documents and implementation phases.  
> **Rule:** Where any earlier note or draft conflicts with this document, **this document wins**.

---

## 1. Approved Decisions Summary Table

| Decision ID | Topic | Approved Approach | Reason | Security Implications | Implementation Phase |
|---|---|---|---|---|---|
| **D1** | Uncommitted Working Tree | Inspect and preserve all 18 original outstanding files (12 modified + 6 untracked); recommend safe branch + split-commit backup strategy (no commits made yet). | Retains valuable Task 4 (password validator), Task 5 (`AccountStatus` enum), Google sign-up enablement, and Axios refresh interceptor without risking data loss. | Avoids silently dropping security fixes (unified password rules, enum typing) or committing inaccurate draft docs as authoritative truth. | **Pre-Phase 0** (Git hygiene before edits) |
| **D2** | Cross-Domain Cookies & Deployment | Frontend at `https://app.<custom-domain>` (Vercel); Backend at `https://api.<custom-domain>` (Render); `HttpOnly`, `Secure`, `SameSite=Lax` cookies; exact-origin CORS with `credentials: true`; CSRF protection on state-changing requests. Separate local dev config (`localhost:3002` ↔ `localhost:3001/api`). | Same-site subdomains eliminate third-party cookie blocking in Safari ITP, Brave, and strict browsers while keeping Vercel + Render simplicity (no proxy bottleneck). | Strong XSS/CSRF posture (`HttpOnly` + `Secure` + `SameSite=Lax` + Origin/CSRF validation + exact-origin allowlist with zero `localhost` in production). | **P0** (backend cookie/CSRF/CORS config) & **Phase 3** (production DNS/TLS rollout) |
| **D3** | Real-Time Messaging & In-Meeting Sync | **Socket.IO** for real-time delivery, **REST** for message persistence & history, **PostgreSQL** for durable storage, **LiveKit** for audio/video/screen-share media & participant connectivity. Every socket connection authenticated; every meeting/workspace event authorized. | Clean separation of concerns: durable ordered history via REST/SQL, low-latency fanout via Socket.IO, battle-tested WebRTC media via LiveKit; avoids mixing persistence into WebRTC data channels. | Fixes hardcoded WS JWT secret fallback; prevents unauthenticated/cross-room eavesdropping, payload spoofing, and room hijacking via strict per-event authorization & DTO validation. | **P0** (hardened in-meeting Socket.IO) & **P1** (DM/group/channel Socket.IO delivery) |
| **D4** | Recordings Scope & Storage | **Hide** recording functionality in P0. Implement in **P1** using **LiveKit Egress** + **S3-compatible object storage** (evaluating **Cloudflare R2** vs **AWS S3**). | Avoids shipping fake/metadata-only UI in P0; defers infra cost & compliance complexity until core meetings are rock-solid. | Replaces weak `Math.random()` share token & `shareToken` leakage; enforces owner/workspace/participant access checks, short-lived presigned playback URLs, and defined retention/deletion policies. | **P0** (hide links/routes) & **P1** (full Egress + storage + UI) |
| **D5** | Email Verification Gating | **Soft verification gating:** Allow `UNVERIFIED` accounts to log in and use safe read/personal features, while restricting sensitive/external-facing actions until verified. Enforce restrictions strictly in **backend guards/services** (not UI-only). | Reduces onboarding friction while protecting platform reputation, spam abuse, and unauthorized external outreach. | Prevents unverified accounts from spamming meeting/workspace email invites, creating public links, or participating in risky outbound actions; eliminates UI-bypass risk. | **P0** (backend guard + enum usage + resend flow + UI banner) |
| **D6** | Theming (Light & Dark) | Implement **both Light and Dark themes in P0** using shared semantic CSS variables/tokens, `next-themes` preference persistence, and system theme default. Zero duplicate theme-specific components. | Building tokens right from day 1 avoids expensive retrofitting later and satisfies modern SaaS user expectations immediately. | Zero security risk; prevents contrast regressions when validated against WCAG 2.1 AA in both themes. | **P0** (Phase 1 design system) |
| **D7** | Public Marketing Landing Page | Build the public marketing landing page on **`/` in P0** (intro, features, security highlights, clear CTAs, responsive design), linking directly to real authentication routes. | Establishes a credible, product-first SaaS entry point instead of dropping visitors straight onto a login form or spinner. | Public route must expose zero sensitive backend data and use only internal safe links; CSP applies equally. | **P0** (Phase 2) |
| **D8** | Google Account Linking | New Google users may register using a **verified** Google email. Existing accounts matching that email **must explicitly connect Google** from an authenticated session with password reauthentication. **Never** silently clear or replace an existing password. Enforce unique `googleId`. | Prevents pre-account takeover and account hijacking while still enabling frictionless sign-up for genuinely new Google users. | Eliminates unverified-email account takeover, silent credential overwrite, and duplicate/ambiguous OAuth identity bindings. | **P0** (Auth overhaul + Settings connect/disconnect flow) |

---

## 2. Detailed Decision Specifications

### D1 — Git Working Tree Inspection & Preservation Strategy

> Full per-file inspection table is provided in **Section 4** below.

**Approved Rule:** Preserve every existing file; do not reset, discard, overwrite, delete, or commit without explicit approval.

**Recommended Safe Backup & Commit Strategy (Execute ONLY After Approval):**
1. **Create a safety backup branch first** (keeps `main` untouched while snapshotting work):
   - `git checkout -b chore/preserve-task4-task5-wip`
   - *Optional extra safety:* `git stash push -u` is NOT recommended over a branch because stashes are easy to lose.
2. **Split into logical, reviewable commits** so Phase 0 changes stay cleanly auditable:
   - Commit A (`feat(auth): add shared password validator and align DTOs/forms`):
     - `backend/src/auth/validators/password.validator.ts`
     - `backend/src/auth/dto/{register,reset-password,change-password}.dto.ts`
     - `frontend/src/lib/validation/password.ts`
     - `frontend/src/app/auth/reset-password/page.tsx`
     - `frontend/src/components/settings/PasswordSettings.tsx`
     - *(Note: commit the sign-up password validator hunk separately or together with the Google button commit below.)*
   - Commit B (`feat(auth): convert accountStatus to AccountStatus enum`):
     - `backend/prisma/schema.prisma`
     - `backend/src/auth/auth.service.ts`
     - `backend/src/auth/auth.service.spec.ts`
     - `frontend/src/types/account-status.ts`
     - `frontend/src/features/{auth,profile}/types/index.ts`
   - Commit C (`feat(auth-ui): enable Google sign-up button and add Axios refresh interceptor`):
     - `frontend/src/app/auth/sign-up/page.tsx` (Google button hunk)
     - `frontend/src/lib/api/axios.ts`
   - Commit D (`docs: add Meetora product & architecture blueprint`):
     - `docs/*.md` (all 8 planning docs + `ARCHITECTURE_DECISIONS.md`)
   - Leave root draft reports (`ERRORS_FIXED.md`, `TASK_4_PASSWORD_VALIDATION_COMPLETE.md`, `TASK_5_ACCOUNT_STATUS_ENUM_COMPLETE.md`) either uncommitted until reviewed or move later to `docs/archive/` once approved—**do not delete them** and **do not treat inaccurate claims in them as current truth**.
3. **Create a clean Phase 0 branch from the preserved snapshot** (`git checkout -b feat/phase-0-backend-hardening`).

---

### D2 — Cross-Domain Cookies, CORS & CSRF Configuration

#### Production Configuration (Vercel + Render + Custom Domain)
| Setting | Production Value | Notes |
|---|---|---|
| **Frontend URL** | `https://app.<custom-domain>` | Hosted on Vercel |
| **Backend API URL** | `https://api.<custom-domain>/api` | Hosted on Render (`trust proxy = 1`) |
| **Socket.IO URL** | `https://api.<custom-domain>` | Namespace `/meetings` (and `/messages` in P1) |
| **`access_token` Cookie** | `httpOnly: true`, `secure: true`, `sameSite: 'lax'`, `path: '/'`, `maxAge: 15m` | JWT carries `{ sub, email, sid }` |
| **`refresh_token` Cookie** | `httpOnly: true`, `secure: true`, `sameSite: 'lax'`, `path: '/api/auth/refresh'`, `maxAge: 30d` | Opaque random token; DB stores SHA-256 hash |
| **Cookie Domain** | Omit `domain` attribute (host-only to `api.<custom-domain>`) | Minimizes exposure; still **same-site** with `app.<custom-domain>` so browsers send cookies cleanly |
| **CORS `origin`** | Strict exact-origin allowlist: `[https://app.<custom-domain>]` | Zero `localhost` origins in production; zero wildcard `*` |
| **CORS `credentials`** | `true` | Required for cookies across subdomains |
| **CORS Methods / Headers** | `GET,POST,PUT,PATCH,DELETE,OPTIONS` / `Content-Type,Authorization,Accept,X-CSRF-Token` | Clean preflight |
| **CSRF Protection** | **Both:** (1) `SameSite=Lax` + (2) Backend Origin/Referer verification middleware on all non-safe methods (`POST`, `PUT`, `PATCH`, `DELETE`) rejecting requests whose `Origin` is not in the exact allowlist (plus optional double-submit `X-CSRF-Token` header for defense-in-depth — see Open Sub-Decision S3) | Protects cookie-authenticated endpoints even from same-site subdomain attacks or legacy browsers |

> **Important Note on `SameSite=Lax` & Cross-Subdomain `fetch`:** `app.meetora.io` and `api.meetora.io` share the same eTLD+1 (`meetora.io`), so browsers classify requests between them as **same-site** (NOT cross-site). Therefore `SameSite=Lax` cookies are sent on XHR/fetch with `credentials: 'include'` and WebSocket handshakes, and are NOT blocked by Safari ITP or Chrome third-party cookie restrictions. Verify in staging across Safari, Chrome, and Firefox during Phase 3.

#### Local Development Configuration
| Setting | Local Dev Value |
|---|---|
| **Frontend URL** | `http://localhost:3002` |
| **Backend API URL** | `http://localhost:3001/api` |
| **Socket.IO URL** | `http://localhost:3001` |
| **Cookie Flags** | `httpOnly: true`, `secure: false`, `sameSite: 'lax'` |
| **CORS Allowlist** | `['http://localhost:3002']` (driven strictly by `FRONTEND_URL` env var) |
| **Google OAuth Callback** | `http://localhost:3001/api/auth/google/callback` |
| **Frontend `.env.local`** | `NEXT_PUBLIC_API_URL=http://localhost:3001/api`, `NEXT_PUBLIC_SOCKET_URL=http://localhost:3001` |

*(Do NOT use `EMAIL_PROVIDER=console` or `NODE_ENV !== 'production'` flags accidentally on Render.)*

---

### D3 — Real-Time Messaging & In-Meeting Event Architecture

**Layer Responsibilities:**
- **PostgreSQL + Prisma:** Single source of truth for all persisted messages, reactions, participant states, and conversations.
- **REST API (`/api/meetings/*`, `/api/messages/*`):** Authoritative creation/persistence, paginated history loading, read receipts, edits/deletes.
- **Socket.IO (`api.<domain>`):** Low-latency real-time fanout of persisted events, ephemeral presence/typing/reactions, and waiting-room alerts.
- **LiveKit Cloud:** Exclusively audio/video tracks, screen sharing, active speaker events, and WebRTC media connectivity.

**Authentication & Authorization Rules:**
1. On Socket.IO handshake, extract `access_token` from `socket.handshake.headers.cookie` (parsed via `cookie` header parser — **never** `document.cookie` or `js-cookie` on client).
2. Verify JWT signature using `ConfigService.getOrThrow('JWT_SECRET')` (no hardcoded fallback).
3. Load user from DB; reject immediately if missing or `accountStatus === SUSPENDED | DISABLED` (allow `UNVERIFIED` only for authorized non-restricted rooms per D5).
4. Store authenticated `socket.data.user` (`{ id, email, firstName, lastName, profileImage, accountStatus }`).
5. **Every event handler** validates payload with DTO (`ValidationPipe` / Zod / class-validator) and authorizes membership/host role in DB before acting or broadcasting. Never spread raw client payloads (`...data`).

**Canonical Event Contracts:**

| Namespace | Direction | Event Name | Payload | Auth / Persistence |
|---|---|---|---|---|
| `/meetings` | C → S | `meeting:join` | `{ meetingId }` | Verify meeting not cancelled/completed & user is host/accepted participant (or admitted guest in P1); leave previous room if any; update `joinedAt` |
| `/meetings` | S → C | `meeting:user-joined` | `{ userId, displayName, profileImage, role, joinedAt }` | Broadcast to room |
| `/meetings` | C → S | `meeting:leave` | `{ meetingId }` | Update `leftAt`, leave room |
| `/meetings` | S → C | `meeting:user-left` | `{ userId, leftAt }` | Broadcast to room |
| `/meetings` | C → S | `meeting:message:send` | `{ meetingId, clientTempId, message }` | Validate length (1–2000), persist via `MeetingsService` → emit `meeting:message:new` with DB `id` & `clientTempId` |
| `/meetings` | S → C | `meeting:message:new` | `{ id, meetingId, userId, sender, message, createdAt, clientTempId }` | Broadcast to authorized room |
| `/meetings` | C → S | `meeting:reaction:send` | `{ meetingId, emoji }` | Allowlist enum emoji only; persist `MeetingReaction` (rate-limited); broadcast `meeting:reaction:new` |
| `/meetings` | S → C | `meeting:reaction:new` | `{ id, meetingId, userId, displayName, emoji, createdAt }` | Broadcast to room |
| `/meetings` | C → S | `meeting:status:update` | `{ meetingId, isHandRaised?, isMuted?, isCameraOff? }` | Explicit boolean allowlist only (NO `...data`); persist `MeetingParticipant`; broadcast `meeting:status:updated` |
| `/meetings` | S → C | `meeting:waiting:updated` *(P1)* | `{ meetingId, waitingList }` | Emit to host sockets only |
| `/meetings` | S → C | `meeting:ended` *(P1)* | `{ meetingId, endedBy, reason }` | Broadcast to room; client disconnects LiveKit cleanly |
| `/messages` *(P1)* | C → S | `conversation:join` | `{ conversationId }` | Verify active `ConversationParticipant` (`leftAt IS NULL`) |
| `/messages` *(P1)* | C → S | `message:typing` | `{ conversationId, isTyping }` | Ephemeral, rate-limited, no DB write |
| `/messages` *(P1)* | S → C | `message:new` / `message:deleted` | `{ conversationId, message }` | Emitted by `MessagesService` **after** REST persistence commits |
| `/messages` *(P1)* | S → C | `conversation:read` | `{ conversationId, userId, lastReadAt }` | Broadcast after `POST .../read` commits |

**Reconnection & Resync Behavior:**
- Socket.IO client configured with `withCredentials: true`, exponential backoff (`reconnectionDelay: 1000`, `reconnectionDelayMax: 15000`, `reconnectionAttempts: 10`).
- If handshake fails with `UNAUTHORIZED` (expired 15m `access_token`), client calls `apiClient.post('/auth/refresh')` once and reconnects.
- On `connect` after disconnect: client automatically re-emits `meeting:join` / `conversation:join` for active rooms AND triggers REST catch-up (`GET /api/meetings/:id/messages?after=...` or `GET /api/messages/conversations/:id/messages`) to guarantee zero missed messages.
- Store callbacks in refs to avoid stale closures and duplicate event listeners.
- Clean up `socket.on(...)` listeners on unmount.
- Update `leftAt` on `disconnect` in `MeetingsGateway` only when user has no remaining active socket in that meeting room.

---

### D4 — Recordings Strategy (P0 Hidden → P1 LiveKit Egress + S3-Compatible)

- **P0 Behavior:**
  - Hide `/recordings` from sidebar, dashboard, mobile nav, and search UI.
  - Keep existing backend `RecordingsModule` code intact (fix its P0 security flaws: `Math.random()` token → `crypto.randomBytes(32)`, strip `shareToken` for non-owners, filter `deleted`, avoid `BigInt` JSON crash) OR disable public creation until P1 infra is wired.
  - Zero fake storage widgets (`2.4 GB / 5 GB` removed).
- **P1 Architecture:**
  - Trigger: Host calls `POST /api/recordings/start` → backend calls LiveKit `EgressClient.startRoomCompositeEgress()` outputting MP4 to S3-compatible bucket.
  - Completion: LiveKit sends signed webhook → `POST /api/livekit/webhook` verified with `WebhookReceiver` → updates `Recording` (`status: available`, `storageKey`, `duration`, `fileSize`).
  - Playback: Authenticated user calls `GET /api/recordings/:id/playback-url` → backend verifies authorization → returns short-lived presigned GET URL (`15 min` TTL). Never expose raw bucket URLs publicly.
- **Storage Evaluation — Cloudflare R2 vs AWS S3:**

| Criterion | Cloudflare R2 | AWS S3 |
|---|---|---|
| **Egress Cost** | **$0 egress fees** (major win for video replay) | Per-GB egress fees (scales up fast for video) |
| **API Compatibility** | S3-compatible (`@aws-sdk/client-s3` + presigned URLs + LiveKit Egress S3 output) | Native standard |
| **Ecosystem / Lifecycle** | Lifecycle rules supported; simpler pricing | Richest lifecycle tiers (IA/Glacier), KMS, enterprise compliance |
| **Recommendation** | **Strong default candidate for Meetora SaaS** (cost-predictable video playback) | Choose if AWS enterprise/compliance residency is required |

- **Authorization Matrix (P1):**
  - **Host:** Start/stop recording, view, play, edit title/description, generate/revoke share link, soft-delete.
  - **Meeting Participant (registered) & Workspace Member (if workspace meeting):** View & play (read-only); **cannot** see `shareToken`, generate share link, edit, or delete.
  - **External Viewer (`shareToken`):** View metadata & play **only** when `isPublic === true` OR valid active `shareToken` matches (and `status === 'available'`). Revoking sets `shareToken = null` immediately.
  - **Soft Delete & Retention:** Deleted recordings return `404` immediately (`status = 'deleted'`), scheduled job permanently purges object from storage after **30-day** grace window. Default retention policy for failed/abandoned Egress records: clean up after **7 days**. Configurable max recording retention per workspace/plan in P2.

---

### D5 — Soft Email Verification Gating

**Backend Enforcement:**
- New email/password registrations create user with `emailVerified: false` and `accountStatus: AccountStatus.UNVERIFIED`.
- `JwtStrategy.validate()` and `AuthService.login()` / `refresh()` allow `ACTIVE` **and** `UNVERIFIED` (while strictly blocking `SUSPENDED` and `DISABLED`).
- Create a reusable NestJS guard **`@RequireVerifiedEmail()` + `VerifiedEmailGuard`** (plus explicit service-layer checks where needed) returning HTTP `403` with structured code `{ statusCode: 403, code: 'EMAIL_NOT_VERIFIED', message: 'Please verify your email address to perform this action.' }`.
- Frontend displays a persistent dismissible-per-session (or sticky non-intrusive) amber banner for `UNVERIFIED` users with a working **Resend Verification Email** button and gracefully handles `EMAIL_NOT_VERIFIED` responses.

**Action Matrix (Exact Policy):**

| Action | `UNVERIFIED` Allowed? | Enforcement Point | Rationale |
|---|:---:|---|---|
| Register, Log in, Log out, Token refresh | ✅ | Auth flow | Low onboarding friction |
| View/edit own profile, theme, timezone | ✅ | Users | Basic account setup |
| View & revoke active sessions, change password | ✅ | Auth | Account security must always work |
| Request/complete email verification & resend email | ✅ | Auth (rate-limited) | Required path to become `ACTIVE` |
| Accept workspace invitation **for matching email** | ⚠️ Only after verifying email (or verifying via invite link proof) | Workspaces | Wait: better to require email verification before joining orgs if unverified; clicking invite link can keep pending until verified |
| **Join an existing meeting as an invited participant** | ✅ | Meetings | Don't block urgent calls for newly registered invitees |
| **Create / schedule a meeting with external email invites** | ❌ Requires Verified | `MeetingsService` + Guard | Prevents spam/phishing emails from unverified accounts |
| **Create an instant meeting / personal room** | ❌ Requires Verified | `MeetingsService` + Guard | Prevents anonymous abuse rooms |
| **Enable external guest join link** *(P1)* | ❌ Requires Verified | `MeetingsService` + Guard | High-risk public surface |
| **Create a workspace** | ❌ Requires Verified | `WorkspacesService` + Guard | Prevents workspace spam |
| **Invite members to a workspace (outbound email)** | ❌ Requires Verified | `WorkspacesService` + Guard | Prevents spam/phishing emails |
| **Initiate new DMs / group chats / channels** | ❌ Requires Verified | `MessagesService` + Guard | Prevents cold-message spam |
| **Generate public recording share link** *(P1)* | ❌ Requires Verified | `RecordingsService` + Guard | Public sharing abuse guard |

*When a user verifies their email, transition atomically: `emailVerified = true`, `accountStatus = AccountStatus.ACTIVE` (only if currently `UNVERIFIED`; never overwrite `SUSPENDED` or `DISABLED`!).*

---

### D6 — Light & Dark Theming in P0

- Implemented in **Phase 1 (P0)** using `next-themes` (`attribute="class"`, `defaultTheme="system"`, `enableSystem`, persisted in browser storage).
- Single set of semantic CSS variables in `globals.css` (`:root` for light, `.dark` for dark) mapped cleanly in `tailwind.config.ts` (`darkMode: 'class'`).
- **Zero duplicate components** (no `LightCard`/`DarkCard` forks).
- Header toggle supports `Light / Dark / System`; Settings General tab mirrors the exact same preference.
- Meeting room (`/meetings/[id]` and `/join/[token]`) intentionally uses the dark studio canvas scope (`className="dark"`) for distraction-free video contrast regardless of app theme.
- Avoid hydration flicker via `suppressHydrationWarning` on `<html>` (standard `next-themes` setup).

---

### D7 — Public Marketing Landing Page (`/`) in P0

- Root route `/` renders the public marketing landing page inside `(marketing)/layout.tsx` (NO automatic redirect replacing `/` with a login form).
- Required sections:
  1. Sticky top nav (`Meetora`, Features, Security, Sign In `/auth/sign-in`, Get Started `/auth/sign-up`, Theme toggle). If user is already authenticated, swap right CTAs smoothly to **Go to Dashboard** (`/dashboard`).
  2. Hero section with clear headline, concise collaboration value proposition, primary & secondary CTAs, and clean product visual preview frame.
  3. Core capabilities grid (Workspaces, HD LiveKit Meetings, Persistent Messaging, Security First).
  4. Security & trust strip (HTTP-only sessions, RBAC, Active Session Control, Encrypted Media).
  5. Responsive mobile layout (`375px` → `1536px+`) and dark/light theme parity.
  6. Footer with real working links to `/terms`, `/privacy`, `/auth/sign-in`, `/auth/sign-up`.

---

### D8 — Explicit Google Account Linking (Anti-Account-Takeover Policy)

**Schema:**
- Add `googleId String? @unique` and `authProvider String?` (or `providers` relation / simple `passwordHash String?` + `hasPassword Boolean` / `googleLinkedAt DateTime?` so Google-only users don't hold fake random passwords forever — keep `passwordHash String?` nullable or clearly flag `hasPassword`).
  - *Recommended minimal schema change:* `googleId String? @unique`, `googleEmail String?`, `googleLinkedAt DateTime?`, `passwordHash String?` (nullable for Google-only sign-ups; set if user later sets a password).

**Flow Rules:**
1. **New Google User (no matching `googleId`, no matching `email`):**
   - Require `profile.emails[0].verified === true`.
   - Normalize email (`trim().toLowerCase()`).
   - Create `User` with `email`, `googleId`, `googleEmail`, `googleLinkedAt`, `emailVerified: true`, `accountStatus: AccountStatus.ACTIVE`, `passwordHash: null` (or explicit `hasPassword: false` — never generate an unusable random secret masquerading as a password).
   - Issue session cookies and redirect to `/dashboard`.
2. **Existing Google User (matching `googleId`):**
   - Check `accountStatus === ACTIVE` (reject `SUSPENDED` / `DISABLED` with safe error).
   - Issue session cookies and redirect to `/dashboard`.
3. **Existing Account with Same Email, NO `googleId` Linked (CRITICAL SECURITY RULE):**
   - **DO NOT auto-link. DO NOT log in. DO NOT clear, overwrite, or modify the existing password or `emailVerified` status.**
   - Redirect to `/auth/sign-in?error=account_exists_link_required` showing a clear, neutral message: *"An account with this email already exists. Sign in with your password, then connect Google in Settings → Security."*
4. **Explicit Google Connection (Authenticated Flow):**
   - Endpoint pair `[PROPOSED]`:
     - `POST /api/auth/google/link/prepare` (authenticated via `JwtAuthGuard` + **requires recent password reauthentication** via `currentPassword` verified against `user.passwordHash`) → creates a short-lived (`5 min`), single-use, CSRF-bound server-side link intent token (`state`) tied to `user.id`, stored in DB/cookie (`httpOnly`).
     - Redirects to Google OAuth with `state` → callback validates `state` matches authenticated user + `emails[0].verified === true` → checks `googleId` is not already linked to another user (`409` if taken) → sets `googleId`, `googleEmail`, `googleLinkedAt` (keeps existing `passwordHash` completely untouched!).
     - *Email note:* Recommend requiring `googleEmail === user.email` (or warning clearly and displaying both emails in Settings; keeping `googleEmail` separate from primary login email avoids silent email swaps).
5. **Unlinking Google (`DELETE /api/auth/google/link`):**
   - Requires authenticated session + reauthentication (`currentPassword`).
   - **Refuse unlink** if `passwordHash === null` (user must set a password first so they cannot lock themselves out!).
6. **OAuth `state` CSRF Protection:**
   - Generate cryptographically random `state` (`crypto.randomBytes(32).toString('hex')`), store hashed in short-lived `HttpOnly` cookie (`oauth_state`), validate with `crypto.timingSafeEqual` on callback for **both** login and link flows.

---

## 3. Remaining Unresolved Sub-Decisions

| # | Sub-Decision | Options | When Needed |
|---|---|---|---|
| **S1** | Exact custom domain name (e.g., `meetora.io`, `meetora.app`) | User to purchase/provide domain for `app.` and `api.` | Before **Phase 3** production deployment |
| **S2** | Final object storage provider for P1 recordings | **Cloudflare R2** (recommended: $0 egress) vs **AWS S3** | Before **Phase 4** (P1 Recordings) |
| **S3** | CSRF token depth alongside `SameSite=Lax` + Origin check | Origin/Referer check only vs Origin check + double-submit `X-CSRF-Token` cookie/header | Before **Phase 0** implementation |
| **S4** | Multi-instance Socket.IO scaling | Single Render instance (in-memory adapter) for P0/P1 vs Redis adapter later | Only when scaling beyond 1 Render instance |
| **S5** | Google linking email match rule | Require `googleEmail === user.email` vs allow linking a different Google email (displaying both) | Before **Phase 0** Auth overhaul |
| **S6** | Recording soft-delete purge & retention period | Proposed: 30-day soft-delete purge, 7-day failed-egress cleanup | Before **Phase 4** (P1 Recordings) |
| **S7** | Root draft docs (`ERRORS_FIXED.md`, `TASK_4...`, `TASK_5...`) | Move to `docs/archive/` with deprecation banner vs keep ignored/untracked | During **Pre-Phase 0** Git cleanup |

---

## 4. Git Working-Tree Inspection Report (D1 — Read-Only)

> Inspected via `git status -uall` and `git diff` on December 19, 2026. **Zero changes made; zero commits created.**

### 4.1 12 Modified Tracked Files

| # | File | Summary of Diff | Value Assessment | Keep? |
|---|---|---|---|---|
| 1 | `backend/prisma/schema.prisma` | Added `enum AccountStatus` (`ACTIVE`, `UNVERIFIED`, `DISABLED`, `SUSPENDED`) and switched `User.accountStatus` from `String @default("active")` to `AccountStatus @default(ACTIVE)` | **High** — matches D5 & type-safety goal (needs migration baseline + default `UNVERIFIED` update in Phase 0) | ✅ Yes |
| 2 | `backend/src/auth/auth.service.ts` | Imported `AccountStatus`, replaced 3 string literals (`"active"`) with `AccountStatus.ACTIVE` | **High** — required for enum typing | ✅ Yes |
| 3 | `backend/src/auth/auth.service.spec.ts` | Updated test fixture status strings to `AccountStatus` enum values | **Medium** — good alignment, though tests still fail due to missing `ConfigService` mock | ✅ Yes |
| 4 | `backend/src/auth/dto/register.dto.ts` | Replaced weak inline `@Matches` with `@IsStrongPassword()` | **High** — closes weak-password registration bug | ✅ Yes |
| 5 | `backend/src/auth/dto/reset-password.dto.ts` | Replaced inline `@Matches` with `@IsStrongPassword()` | **High** — centralizes validation | ✅ Yes |
| 6 | `backend/src/auth/dto/change-password.dto.ts` | Replaced inline `@Matches` with `@IsStrongPassword()` | **High** — centralizes validation | ✅ Yes |
| 7 | `frontend/src/app/auth/reset-password/page.tsx` | Replaced inline regex with `PASSWORD_VALIDATION_RULES` | **High** — single source of truth (page will still be visually redesigned in Phase 2) | ✅ Yes |
| 8 | `frontend/src/app/auth/sign-up/page.tsx` | Replaced weak inline regex with `PASSWORD_VALIDATION_RULES` **AND** enabled `"Sign up with Google"` button with `NEXT_PUBLIC_API_URL` fallback | **High** — fixes policy drift & enables Google sign-up (will be redesigned in Phase 2) | ✅ Yes |
| 9 | `frontend/src/components/settings/PasswordSettings.tsx` | Added `maxLength` + special char regex/hint/checklist item using `PASSWORD_REQUIREMENTS` | **Medium** — improves consistency, though still omits allowed-char check (fix in Phase 2) | ✅ Yes |
| 10 | `frontend/src/features/auth/types/index.ts` | Changed `User.accountStatus` from `string` to `AccountStatus` enum | **High** — type safety | ✅ Yes |
| 11 | `frontend/src/features/profile/types/index.ts` | Changed `User.accountStatus` from `string` to `AccountStatus` enum | **High** — type safety | ✅ Yes |
| 12 | `frontend/src/lib/api/axios.ts` | Added 401 response interceptor with `isRefreshing` flag, `failedQueue` queuing, and `/auth/refresh` retry | **High** — essential refresh foundation (still needs `_retry = true` on queued retries, expanded skip list, and safe `returnUrl`) | ✅ Yes |

### 4.2 6 Original Untracked Files (Prior to Planning Docs)

| # | File | Summary | Value Assessment | Keep? |
|---|---|---|---|---|
| 13 | `backend/src/auth/validators/password.validator.ts` | Shared `@IsStrongPassword()` decorator, `PASSWORD_REQUIREMENTS`, `validatePasswordStrength`, `validatePasswordWithDetails` | **High** — clean reusable validator (relax restrictive special-char class in Phase 0) | ✅ Yes |
| 14 | `frontend/src/lib/validation/password.ts` | Frontend mirror constants, `PASSWORD_VALIDATION_RULES`, `validatePasswordWithDetails`, `getPasswordStrength` | **High** — clean reusable validation utility (sync relaxed special-char class in Phase 0/1) | ✅ Yes |
| 15 | `frontend/src/types/account-status.ts` | `AccountStatus` enum + `isValidAccountStatus`, `getAccountStatusLabel`, `getAccountStatusColor` | **High** — ready to wire into redesigned UI badges | ✅ Yes |
| 16 | `ERRORS_FIXED.md` | Draft summary log of earlier fixes | **Low / Stale** — contains inaccurate claims (e.g., claims DB migrated, reuse detection active, build passing, login clears lockout) | ⚠️ Archive only (do not treat as truth) |
| 17 | `TASK_4_PASSWORD_VALIDATION_COMPLETE.md` | Draft Task 4 completion report | **Low / Stale** — claims `PasswordSettings` is fully unified and suggests failing test password `Test123!@#` | ⚠️ Archive only |
| 18 | `TASK_5_ACCOUNT_STATUS_ENUM_COMPLETE.md` | Draft Task 5 completion report | **Low / Stale** — falsely claims all tests pass and safe migration exists | ⚠️ Archive only |

*(Additionally, 9 planning documents now exist as untracked files under `docs/`: the 8 blueprint documents + this `ARCHITECTURE_DECISIONS.md`.)*
