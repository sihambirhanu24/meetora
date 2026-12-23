# Phase 0 — Business Logic & Authorization Hardening Report

> **Date:** December 19, 2026  
> **Branch:** `feat/phase-0-backend-hardening`  
> **Scope:** Workspaces, workspace members & invitations, meetings & LiveKit, `MeetingsGateway` (Socket.IO), messages & conversations, notifications, recordings ownership/sanitization, and DTO validation.  
> **Safety:** Zero database resets, zero schema changes, zero secrets exposed, zero commits/pushes made.

---

## 1. Executive Summary

All core backend domain modules now enforce server-side authentication, resource ownership, workspace membership, and role-based permissions without trusting frontend role checks. Three **Critical** defects from the initial audit were eliminated:

1. **`MessagesController` (`CRITICAL`):** Fixed `req.user.userId` (`undefined`) → `@CurrentUser() user.id` on **all 12 endpoints** (entire Messages module was non-functional at runtime).
2. **`MeetingsModule` (`CRITICAL`):** Replaced hardcoded `JwtModule.register({ secret: process.env.JWT_SECRET || 'meetora-secret-key' })` (evaluated before `ConfigModule.forRoot()`) with `JwtModule.registerAsync()` + `configService.getOrThrow('JWT_SECRET')`.
3. **`MeetingsService.joinPersonalRoom` (`HIGH/IDOR`):** Prevented non-owners from spinning up active meetings owned by arbitrary users via 6-char UUID prefix guessing; added hex format validation, host `accountStatus` check, and `declined` participant rejection.

---

## 2. Authorization Rules Implemented by Module

### 2.1 Workspaces (`backend/src/workspaces/workspaces.service.ts`)
- **Owner-only admin management:**
  - `inviteMember()`: Admins can no longer invite `admin` users (`403 ForbiddenException`).
  - `updateMemberRole()`: Admins can no longer promote to `admin` OR modify/demote existing `admin`s; owner role remains immutable (`403`).
  - `removeMember()`: Admins can no longer remove other `admin`s; owner cannot be removed (`403`).
- **Cross-workspace IDOR protection:** `updateMemberRole`, `removeMember`, and `cancelInvitation` verify `entity.workspaceId === workspaceId` (`404 NotFoundException`).
- **Invitation security & race safety:**
  - Emails normalized (`toLowerCase().trim()`) across invite, inbox, and accept.
  - Raw token sent **only** by email; DB stores **SHA-256 hash** (`hashToken(rawToken)`).
  - Raw `token` **removed** from `inviteMember()` API response.
  - `respondToInvitation()` wrapped in `prisma.$transaction` with conditional `updateMany({ where: { id, status: 'pending', expiresAt: { gte: now } } })` — eliminates double-accept race (`409 ConflictException`). Checks existing membership before `create`.
  - `cancelInvitation()` rejects cancelling non-pending invitations (`400`).
- **Slug safety:** `generateSlug()` adds `"workspace"` fallback for symbol-only names and recursion cap (`attempt > 25`).
- **Null-safety:** Explicit `NotFoundException` checks on missing `workspace`, `inviter`, or `user`.

### 2.2 Meetings & LiveKit (`backend/src/meetings/`)
- **`MeetingsModule`:** Switched to `JwtModule.registerAsync()` with `getOrThrow('JWT_SECRET')` and zero fallback.
- **`CreateMeetingDto`:** Added `@IsEmail({}, { each: true })`, `@ArrayMaxSize(50)`, and `@MaxLength` guards on `title`, `description`, `timezone`, and `meetingLink`.
- **`MeetingsService`:**
  - `create()`: Validates non-NaN dates and `endTime > startTime`; rejects `javascript:`/`data:`/`vbscript:` in `meetingLink`; generates default room code via `crypto.randomBytes` (`generateOpaqueToken(8)`) instead of `Math.random()`; normalizes/deduplicates `participantEmails` and excludes host email; `skipDuplicates: true` on `createMany`.
  - `findAll()`: Allowlists `status` (`scheduled`, `in_progress`, `completed`, `cancelled`) and `type` (`scheduled`, `instant`, `recurring`) (`400` on invalid values).
  - `update()`: Validates `endTime > startTime` against **merged** existing + incoming dates (blocks single-sided interval inversion); validates `meetingLink` protocol.
  - `cancel()`: Rejects cancelling already `cancelled` or `completed` meetings (`400`).
  - `updateParticipantStatus()`: Verifies meeting is not `cancelled` or `completed` (`400`).
  - `joinPersonalRoom()`: Validates hex prefix format (`/^[a-f0-9]{6,12}$/i`); blocks `SUSPENDED`/`DISABLED` host; blocks `declined` participants; **strictly restricts creating a new personal room meeting to the room owner (`userId === hostUser.id`)**.
  - `getLivekitToken()`: Reads `LIVEKIT_*` from `ConfigService` (throws `503 ServiceUnavailableException` if unconfigured); rejects `cancelled`/`completed` meetings (`400`) and `declined` participants (`403`); uses opaque **`user.id`** as LiveKit `identity` (no email PII leak); sets **`roomAdmin: true` strictly for the host** (`false` for participants).
- **`MeetingsGateway` (Socket.IO `/meetings`):**
  - Authenticates handshake from `HttpOnly` **`access_token` cookie** (fallback: `handshake.auth?.token` or `Authorization` header); loads user from DB and disconnects missing, `SUSPENDED`, or `DISABLED` users.
  - Exact-origin CORS allowlist (zero `localhost` in production).
  - Validates UUID `meetingId`, message length (`1..2000`), emoji allowlist, and strict boolean status allowlist (**removed `...data` spread** that allowed spoofing `userId`/`timestamp`).
  - Re-verifies meeting access in DB on **every** event (`join-meeting`, `send-message`, `send-reaction`, `update-status`, `screen-share-started`, `screen-share-stopped`).
  - Rejects `cancelled`/`completed` meetings and `declined` participants.
  - Cleans up previous room when switching meetings and updates `leftAt` on `disconnect`.
  - Null-safe user lookups (eliminates `TypeError` crashes).

### 2.3 Messages & Conversations (`backend/src/messages/`)
- **`MessagesController`:** Replaced **`req.user.userId`** with **`@CurrentUser() user.id`** on **all 12 endpoints**; added `ParseUUIDPipe({ version: '4' })` on `:id` / `:userId` params; clamped `limit` safely (`1..100`, default `50`, guards `NaN`).
- **`SendMessageDto`:** Added `@MinLength(1)` on `content` and `@IsObject()` on `metadata` (previously stripped by `whitelist: true`).
- **`MessagesService`:**
  - `createConversation()`: Deduplicates `participantIds`, excludes self, verifies all target users exist (`400`), and for **channels** verifies ALL added participants belong to `workspaceId` (`403`).
  - `findExistingDirectConversation()`: Filters strictly to `leftAt === null` and exact active participant count `2`.
  - `getUserConversations()`: Verifies workspace membership when `workspaceId` query is supplied (`403`); excludes `isDeleted: true` from unread counts.
  - `addParticipants()`: Verifies all added users belong to channel workspace (`403`); uses `upsert` so re-adding someone who previously left succeeds cleanly without unique constraint crash.
  - `updateParticipant()`: Forbids changing creator's role; enforces **self-only** updates for `isMuted`, `isPinned`, and `lastReadAt` (prevents admins tampering with other users' personal settings).
  - `getMessages()`: Verifies `before` cursor message belongs to `conversationId` (`400` on cross-conversation IDOR probe).
  - `deleteMessage()`: Verifies sender is still an active participant (`leftAt: null`) in the conversation.

### 2.4 Notifications (`backend/src/notifications/`)
- **`MarkReadDto`:** Added `@ArrayMaxSize(100)` and `@IsUUID("4", { each: true })`.
- **`NotificationsController`:** Added `ParseUUIDPipe({ version: "4" })` on `DELETE :id`.
- **`NotificationsService.remove()`:** Throws `NotFoundException` when `deleteMany` affects `0` rows (previously returned success silently for non-owned/missing IDs).

### 2.5 Recordings (`backend/src/recordings/recordings.service.ts`)
- Replaced `Math.random().toString(36)` share token with `generateOpaqueToken(32)` (crypto-random 256-bit hex).
- Stripped `shareToken` in `sanitizeRecording()` (replaces with `hasShareLink: boolean`) so non-owners never see private share tokens.
- Filtered out `status === 'deleted'` in `findAll`, `findOne`, `update`, `remove`, and `generateShareToken`.
- Added workspace-member access to `findAll` (matching `checkRecordingAccess`) and validated `startDate`/`endDate` query filters (`400` on invalid dates).
- Serialized `BigInt` `fileSize` as `string | null` (eliminates JSON `TypeError` crash).

---

## 3. Files Created, Changed & Deleted

### Created
- `backend/src/common/authorization.spec.ts` (25 authorization & business logic unit tests)
- `docs/reports/PHASE_0_AUTHORIZATION_REPORT.md` (this report)

### Changed
- `backend/src/workspaces/workspaces.service.ts`
- `backend/src/meetings/meetings.module.ts`
- `backend/src/meetings/meetings.service.ts`
- `backend/src/meetings/meetings.gateway.ts`
- `backend/src/meetings/dto/create-meeting.dto.ts`
- `backend/src/messages/messages.controller.ts`
- `backend/src/messages/messages.service.ts`
- `backend/src/messages/dto/send-message.dto.ts`
- `backend/src/notifications/notifications.controller.ts`
- `backend/src/notifications/notifications.service.ts`
- `backend/src/notifications/dto/mark-read.dto.ts`
- `backend/src/recordings/recordings.service.ts`

### Deleted
- None.

---

## 4. Test & Build Results

| Check | Result |
|---|---|
| `npx tsc --noEmit` | ✅ **0 errors** |
| `npm run build` (`nest build`) | ✅ **0 errors** |
| `npx jest --no-cache` | ✅ **2/2 suites passed, 75/75 tests passed** (`auth.service.spec.ts`: 50, `authorization.spec.ts`: 25) |

### Test Coverage Matrix (`authorization.spec.ts`)
- **Unauthorized requests:** Unauthenticated socket disconnect; suspended user cookie socket disconnect.
- **Forbidden requests:** Admin inviting admin; admin demoting/removing admin; participant editing/cancelling meeting; non-owner editing/deleting/sharing recording; admin modifying another user's mute/pin/read cursor.
- **Cross-workspace access:** Cross-workspace member removal (`404`); creating channel with non-workspace member (`403`); listing recordings for non-member workspace (`403`).
- **Non-member access:** Viewing non-member workspace (`403`); viewing private meeting (`403`); viewing non-participant conversation (`403`); cross-conversation pagination cursor (`400`); non-owner starting someone else's personal room (`403`).
- **Resource ownership:** Deleting another user's notification (`404`); deleting another user's message (`403`); responding to another email's invite (`403`); stripping `shareToken` & serializing `BigInt`; double-accept invitation race (`409`).
- **Host & participant permissions:** LiveKit token `identity = user.id` & host-only `roomAdmin`; blocking `declined` participant and `cancelled` meeting; single-sided date inversion (`400`); gateway rejecting unsupported emoji & non-member join.

---

## 5. Known Issues & Remaining Phase 0 Backend Items

1. **`UsersService.getPersonalRoom()`** still returns an 8-char prefix and nonexistent URL `/meetings/room/${roomId}` — align with `MeetingsService` (and add unique `personalRoomSlug` column) when updating Meetings/Users API contracts.
2. **`EmailService`:** Still lacks HTML escaping in invitation templates and derives `secure: false` unconditionally on SMTP (next backend security hardening task).
3. **Global infra hardening:** `helmet`, `AllExceptionsFilter` 5xx message redaction in production, `LoggingInterceptor` query redaction, `enableShutdownHooks()`, and `GET /api/health` are still queued for the remaining Phase 0 infra/security pass.
4. **Missing P0 APIs (tracked in roadmap):** `DELETE /api/meetings/:id`, `Meeting.workspaceId`, `GET /api/workspaces/invitations/:token`, `POST /api/workspaces/:id/leave`, `GET /api/users/search`.
5. **Local DB migrations:** 4 verified migrations remain pending on local `meetora` (`public`) awaiting approval to apply.

---

## 6. Manual Testing Instructions (After Approval / Migrations)

1. Verify Messages fix: as User A, call `POST /api/messages/conversations` with User B's UUID → confirm `201` (no longer `undefined` userId error).
2. As User C (outsider), call `GET /api/messages/conversations/<id>` → confirm `403`.
3. As Workspace Admin (non-owner), call `POST /api/workspaces/<id>/members/invite` with `{ role: "admin" }` → confirm `403`.
4. As Participant (non-host), call `PATCH /api/meetings/<id>` or `PATCH /api/meetings/<id>/cancel` → confirm `403`.
5. As non-owner, call `POST /api/meetings/personal/personal-host-abcdef/join` before host starts it → confirm `403`.
6. Call `DELETE /api/notifications/<other-users-uuid>` → confirm `404`.
7. Call `POST /api/meetings/<id>/livekit-token` as host vs participant → decode JWT and confirm `sub` is `user.id` (not email) and `video.roomAdmin` is `true` only for host.
8. Attempt Socket.IO connection to `/meetings` without `access_token` cookie → confirm immediate disconnect.

---

*Stopping here as requested. Waiting for your approval before continuing to the next Phase 0 task (remaining backend security/infra hardening: Helmet, `EmailService` HTML escaping, `AllExceptionsFilter`, `/api/health`, missing P0 APIs).*
