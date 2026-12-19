# Meetora — Feature Specifications

> **Document Status:** Planning Blueprint (v1.0) — December 19, 2026  
> **Convention:** `[EXISTING]` = verified endpoint/model; `[REPAIR]` = exists with defects; `[PROPOSED]` = net-new requirement.

---

## 1. Authentication & Session Management (`P0`)

### Description
Secure, HTTP-only cookie-based authentication supporting email/password registration & login, email verification, Google OAuth 2.0, password reset/change, automatic token rotation with reuse detection, account lockout protection, and full multi-device session management.

### User Actions
- Register, verify email, resend verification email.
- Sign in with email/password or Google OAuth.
- Request password reset & reset password.
- Change password while authenticated.
- View active sessions, revoke individual session, sign out current device, sign out all devices.

### Backend Requirements
- `[EXISTING / REPAIR]` `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/refresh`, `POST /api/auth/logout-all`, `GET /api/auth/sessions`, `DELETE /api/auth/sessions/:sessionId`, `GET /api/auth/me`, `POST /api/auth/verify-email`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `POST /api/auth/change-password`, `GET /api/auth/google`, `GET /api/auth/google/callback`.
- `[PROPOSED]` `POST /api/auth/resend-verification` (rate-limited, non-enumerating response).
- **Mandatory Repairs:**
  - Replace bcrypt refresh token storage with indexed **SHA-256 hash** (`@unique`) for O(1) lookup (eliminates global O(N) scan & 72-byte bcrypt truncation).
  - Atomic `prisma.$transaction` token rotation + conditional `updateMany({ where: { id, isRevoked: false } })`.
  - Reuse detection queries **including** `isRevoked: true`; revoked rotated token immediately revokes entire token `family`.
  - Embed session ID (`sid`) in access token JWT so `POST /api/auth/logout` revokes the exact session row even though `refresh_token` cookie has `path: '/api/auth/refresh'`.
  - `POST /api/auth/refresh` checks `user.accountStatus` is `ACTIVE` or `UNVERIFIED` (blocks `SUSPENDED` and `DISABLED`).
  - `resetPassword()` revokes all refresh tokens in the same `$transaction`.
  - **Soft Email Verification Gating (`D5`):** Create reusable `@RequireVerifiedEmail()` + `VerifiedEmailGuard` (plus service-layer checks) returning `403 { code: 'EMAIL_NOT_VERIFIED' }`. Restrict creating/scheduling meetings, instant/personal rooms, workspaces, workspace outbound email invites, new DMs/groups/channels, guest links (P1), and public recording share links (P1) until verified.
  - **Explicit Google Account Linking (`D8`):**
    - `googleLogin()`: check `profile.emails[0].verified === true`, normalize email, validate CSRF `oauth_state` cookie (`timingSafeEqual`).
    - Matching `googleId` → log in (if `ACTIVE`/`UNVERIFIED`).
    - New `googleId` + new `email` → register with `googleId`, `googleEmail`, `googleLinkedAt`, `emailVerified: true`, `accountStatus: ACTIVE`, `passwordHash: null`.
    - New `googleId` + **existing `email`** → **NEVER auto-link, log in, or clear/replace password**; redirect to `/auth/sign-in?error=account_exists_link_required`.
    - `[PROPOSED]` `POST /api/auth/google/link/prepare` (authenticated + `currentPassword` reauth) & `DELETE /api/auth/google/link` (reauth; refuse if `passwordHash === null`).
  - Hash `emailVerificationToken` and `passwordResetToken` with SHA-256 in DB.
  - Implement `clearFailedLoginAttempts()` on successful login; replace 30s `setTimeout` lockout delay with immediate `429`/timed lock timestamp (`lockedUntil`).
  - Bind `ThrottlerGuard` globally via `APP_GUARD`.
  - Add `isCurrent: boolean` to `GET /api/auth/sessions` and `@IsUUID()` param validation on `DELETE /api/auth/sessions/:sessionId`.

### Frontend Requirements
- Unified `(auth)` layout for all 5 auth screens.
- Fix `verify-email` infinite `useEffect` loop using a ref guard.
- Fix `reset-password` premature invalid-token flash.
- Remove fake `rememberMe` checkbox on sign-in.
- Add `NEXT_PUBLIC_API_URL` safety check / helper and safe `error` decoding on sign-in.
- Call `queryClient.clear()` on logout and failed refresh.
- Build real **Active Sessions** panel + **Connect / Unlink Google** UI (with password reauth prompt) in `/settings?tab=security`.
- Persistent `UNVERIFIED` email banner with working **Resend Verification Email** button and cooldown timer; handle `EMAIL_NOT_VERIFIED` gracefully on restricted actions.

### Database Requirements
- `User`: add `googleId String? @unique`, `googleEmail String?`, `googleLinkedAt DateTime?`, `passwordHash String?` (nullable for Google-only accounts), `passwordChangedAt DateTime?`, `personalRoomSlug String @unique`, optional `lockedUntil DateTime?`. Default `accountStatus` to `AccountStatus.UNVERIFIED` for email/password sign-ups.
- `RefreshToken`: indexed SHA-256 `tokenHash @unique`, drop redundant `@@index([tokenHash])`.
- `LoginAttempt`: scheduled retention cleanup (`@nestjs/schedule`).

### Validation Rules
- Email: normalized (`trim().toLowerCase()`), valid email format.
- Password: 8–100 chars, at least 1 uppercase, 1 lowercase, 1 number, 1 special char — **broaden allowed special-char class** beyond `@$!%*?&` (e.g., allow standard ASCII printable symbols) consistently across `backend/src/auth/validators/password.validator.ts` and `frontend/src/lib/validation/password.ts` + Zod schemas.
- `firstName` / `lastName`: trimmed, non-empty, length-capped.

### Error States
- Generic `"Invalid credentials"` for login (constant-time dummy bcrypt on unknown user).
- Generic success message on `forgot-password` and `resend-verification` (anti-enumeration).
- Generic `400` for invalid or expired verification/reset tokens.
- Clear `429` feedback with retry guidance when rate-limited or locked out.
- Clean banner for suspended/disabled accounts (after password verification, or neutral failure).

### Security Considerations
- `HttpOnly`, `Secure` (prod), `SameSite=Lax` (preferred with same-site custom domain) or `None` + CSRF protection.
- Zero tokens in `localStorage`, `sessionStorage`, or URL fragments.
- Block `EMAIL_PROVIDER=console` in production.

### Acceptance Criteria
- Register → email contains hashed-matched link → verify once (no loop) → login → wait/simulate 15m expiry → auto-refresh rotates cookie → presenting old refresh token revokes family → logout revokes DB session row → password reset kills all sessions → Google OAuth rejects unverified/suspended accounts.

---

## 2. Meetings Management (`P0`)

### Description
Full lifecycle management for instant meetings, timezone-accurate scheduled meetings (optionally linked to a workspace), personal meeting rooms, invitations/RSVP, and meeting history.

### User Actions
- Start instant meeting (with optional title, workspace, starting mic/cam toggles).
- Schedule meeting (title, description, date/time, timezone, optional workspace, participant emails).
- View tabs: Upcoming, Pending Invitations, Previous, Personal Room.
- Filter by search query and date range; toggle List vs Grid view.
- Edit, cancel, delete meeting (Host only).
- RSVP Accept / Decline / Tentative (Participant).
- Copy canonical meeting link / personal room link.

### Backend Requirements
- `[EXISTING / REPAIR]` `POST /api/meetings`, `GET /api/meetings`, `GET /api/meetings/upcoming`, `GET /api/meetings/pending-invites`, `GET /api/meetings/previous`, `GET /api/meetings/today-count`, `POST /api/meetings/personal/:roomId/join`, `GET /api/meetings/:id`, `PATCH /api/meetings/:id`, `PATCH /api/meetings/:id/cancel`, `PATCH /api/meetings/:id/status`.
- `[PROPOSED]` `DELETE /api/meetings/:id` (host-only delete/soft-cancel cleanup).
- `[PROPOSED P1]` `GET /api/meetings/public/:inviteToken`, `POST /api/meetings/public/:inviteToken/join`, `POST /api/meetings/:id/invite-link/rotate`.
- **Mandatory Repairs:**
  - Add `workspaceId` (optional FK to `Workspace`) to `Meeting` model & `CreateMeetingDto` (verify caller is workspace member).
  - Validate `participantEmails` with `@IsEmail({}, { each: true })`, normalize, skip host's email.
  - Validate `meetingLink` scheme/format (or generate internally with `crypto.randomBytes` — never `Math.random()`).
  - Fix partial date update validation (compare merged `nextStart < nextEnd` against DB record).
  - Replace raw `@Query()` object with validated DTO.
  - Replace prefix-based `personal-<name>-<6chars>` lookup with unique unguessable `User.personalRoomSlug` (fixing IDOR & 6-vs-8-char mismatch with `UsersService`).
  - Trigger `NotificationsService` producers on invite/update/cancel.

### Frontend Requirements
- Delete duplicate `ScheduleMeetingDialog.tsx`; consolidate on one RHF+Zod `MeetingModal` supporting Create (Instant/Scheduled) and Edit modes.
- Convert `date + time + selected timezone` accurately to UTC ISO strings (using `date-fns` / `Intl` / timezone offset helper).
- Wire all dead controls: `Edit Meeting`, `dateFilter`, `personal` tab, empty-state CTAs, list/grid view toggle.
- Replace `window.open(meeting.meetingLink)` with `router.push('/meetings/' + meeting.id)` for internal meetings and validated `noopener,noreferrer` for external URLs.
- Remove fake `MeetingsOverview` device check — reuse real `DeviceCheckPanel`.

### Database Requirements
- `Meeting`: add `workspaceId String?` (FK → `Workspace`, `onDelete: SetNull`), optional `inviteTokenHash String? @unique`, `guestAccessEnabled Boolean @default(false)`, `waitingRoomEnabled Boolean @default(true)`.
- Convert `meetingType`, `status`, `MeetingParticipant.status`, `MeetingParticipant.role` to Prisma enums.

### Validation Rules
- `title`: 1–120 chars; `description`: max 2,000 chars.
- `startTime` / `endTime`: valid ISO-8601 UTC; `endTime > startTime`; `startTime >= now - 5m` for new scheduled meetings.
- `participantEmails`: max 50 valid emails per request.

### Error States
- `400` invalid date range/workspace/emails mapped to exact form fields (`error.response.data.errors`).
- `403` non-host edit/cancel/delete or non-member workspace meeting.
- `404` meeting not found / cancelled room message.

### Security Considerations
- Strict host/participant authorization on all meeting endpoints.
- Personal room access requires valid unguessable slug + host `accountStatus === ACTIVE` (+ waiting room / admission in P1).
- HTML-escaped meeting invitation emails.

### Acceptance Criteria
- Scheduled meeting in non-UTC timezone stores exact UTC instant and displays in user's local timezone.
- Selecting a workspace succeeds (no 400).
- Personal room link matches identically across Dashboard, Profile, and Meetings, and cannot be hijacked by guessing UUID prefixes.

---

## 3. LiveKit Video Conferencing & In-Meeting Real-Time (`P0` Core / `P1` Guest & Moderation)

### Description
High-quality browser-based audio/video conferencing powered by LiveKit, featuring a real pre-join lobby, clean responsive video grid/speaker stage, screen sharing, persistent chat, emoji reactions, hand-raise, and host moderation.

### User Actions
- Test mic/camera/speaker and choose devices in Pre-Join Lobby.
- Toggle mic/camera, share screen, switch grid/speaker layout.
- Open Participants roster, Chat drawer, send reactions, raise/lower hand.
- Copy invite link.
- Leave meeting (or **End Meeting for All** as host in P1).

### Backend Requirements
- `[EXISTING / REPAIR]` `POST /api/meetings/:id/livekit-token`, `GET /api/meetings/:id/messages`, `GET /api/meetings/:id/participants-status`.
- `[EXISTING / REPAIR]` `MeetingsModule` `JwtModule.registerAsync()` with `getOrThrow('JWT_SECRET')` (fixes critical hardcoded fallback).
- `[EXISTING / REPAIR]` `MeetingsGateway` (`/meetings` namespace): extract JWT from `access_token` HttpOnly cookie on handshake, verify user `accountStatus === ACTIVE`, validate WS payloads with DTOs (`ValidationPipe`), remove `...data` spread, clean up rooms on switch/disconnect (`leftAt`), match CORS allowlist.
- **LiveKit Token Repairs:**
  - Read `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `LIVEKIT_URL` from `ConfigService` (throw `503` if unconfigured, not `400`).
  - Use **`user.id`** (or `${user.id}:${sessionSuffix}`) as LiveKit `identity` — NEVER `user.email`.
  - Reject cancelled/completed meetings and `declined` participants.
  - Set `roomAdmin: true` only for Host; restrict guest tokens appropriately (P1).
  - Prefix room names by environment (e.g., `prod_<meetingId>` / `dev_<meetingId>`) if sharing a LiveKit project.
- `[PROPOSED P1]` `POST /api/meetings/:id/participants/:participantId/mute|remove`, `POST /api/meetings/:id/end`, `POST /api/livekit/webhook` (verified with `WebhookReceiver`).

### Frontend Requirements
- Delete backup meeting files (`page-backup.tsx`, `page-full-backup.tsx`, `page.tsx.backup`, `meeting-room-with-livekit.tsx`).
- Build two-stage `/meetings/[id]`:
  1. **Pre-Join Lobby:** Live preview, device pickers, mic level indicator, `?camera`/`?microphone` honored, permission recovery banner, Join CTA.
  2. **LiveKit Room:** Dark studio aesthetic, custom responsive control bar, Grid/Speaker switch, Participants drawer, Chat drawer, floating Reactions, Raise Hand badge, Invite popover, Leave/End menu.
- Fetch token exclusively via `apiClient.post()` (HttpOnly cookie — zero `document.cookie` parsing).
- Explicitly notify backend/socket on leave; clean up tracks on unmount.

### Database Requirements
- `MeetingParticipant`: `isHandRaised`, `isMuted`, `isCameraOff`, `joinedAt`, `leftAt` (already in schema; missing from migrations!).
- `MeetingMessage`, `MeetingReaction` (already in schema; add clean migration).

### Security Considerations
- LiveKit API secret stays strictly server-side.
- WS/DataChannel messages capped in length and rendered as plain text (no HTML).
- Guest tokens scoped to single room, short TTL, no admin grants (P1).
- LiveKit webhooks verified cryptographically via `WebhookReceiver` (P1).

### Acceptance Criteria
- Authenticated user opens `/meetings/[id]` → sees Pre-Join Lobby (camera/mic respect query params) → clicks Join → connects to LiveKit with zero `document.cookie` errors → two tabs/users see & hear each other, share screen, exchange chat messages & reactions → leaving cleans up media tracks.

---

## 4. Workspaces (`P0`)

### Description
Persistent team containers with URL slugs, role-based access control (Owner, Admin, Member), email/in-app invitations, member management, and workspace-scoped meetings & channels.

### User Actions
- Create workspace, browse workspaces, view workspace overview.
- Edit name, slug, description, visibility (Admin/Owner).
- Invite members by email (Admin invites `member`; Owner invites `member` or `admin`).
- View/cancel pending invitations; accept/decline received invitations via landing page or list.
- Update member role (Owner only for `admin` promotions/demotions); remove member; leave workspace (`[PROPOSED]`).
- Delete workspace (Owner only, typed confirmation dialog).

### Backend Requirements
- `[EXISTING / REPAIR]` All 13 `/api/workspaces*` routes.
- `[PROPOSED]` `GET /api/workspaces/invitations/:token` (preview invite for landing page), `POST /api/workspaces/:id/leave`, `POST /api/workspaces/:id/transfer-ownership` (P1).
- **Mandatory Repairs:**
  - Enforce RBAC: only `owner` can invite `admin`, promote/demote `admin`, or remove `admin`.
  - Never return plaintext `token` in `inviteMember` API response; store SHA-256 hash in DB.
  - Normalize invite emails case-insensitively.
  - Wrap `create`, `respondToInvitation` (conditional status update), and ownership transfer in `prisma.$transaction`.
  - Fix `generateSlug` empty-slug fallback & max iteration cap.
  - Call `NotificationsService.createWorkspaceInvitation()` when invitee is a registered user.

### Frontend Requirements
- Delete `CreateWorkspaceDialog.tsx`; keep consolidated RHF+Zod `CreateWorkspaceModal.tsx`.
- Build `/workspaces/invitations/[token]` landing page.
- Convert `WorkspaceCard` to semantic `<Link>`.
- Replace native `confirm()`/`prompt()`/`alert()` with accessible Confirmation Dialog.
- Fix render-time `router.push()` and blank `null` on 404/500 errors.
- Fix cache invalidations in `use-workspaces.ts` (`useRemoveMember`, `useInviteMember`, `useDeleteWorkspace`).

### Database Requirements
- Convert `WorkspaceMember.role` and `WorkspaceInvitation.role`/`status` to Prisma enums (`WorkspaceRole`, `InvitationStatus`).
- Remove redundant `@@index([slug])` and `@@index([token])`.

### Acceptance Criteria
- Admin cannot invite/demote/remove another Admin or Owner (`403`).
- Accepting an invite twice fails gracefully (`400`/`409`).
- Deleting a workspace requires typed name confirmation in custom dialog and cascades cleanly.

---

## 5. Messaging & Channels (`P0` DMs/Groups / `P1` Channels & Real-Time)

### Description
Clean, fast direct messages, group chats, and (P1) workspace channels with unread counts, search, replies, and message deletion.

### User Actions
- Start a new DM or Group chat by searching real users / workspace members.
- List and search conversations with unread badges, pin/mute toggles.
- Send, reply to, and delete own messages; mark conversation as read.
- (P1) Create & manage workspace channels; receive messages in real time via WebSocket.

### Backend Requirements
- `[EXISTING / REPAIR]` All 12 `/api/messages*` routes.
- `[PROPOSED]` `GET /api/users/search?q=` (minimal safe directory: `id`, `firstName`, `lastName`, `profileImage`, `jobTitle` — scoped cleanly to workspace peers or exact email match to prevent scraping!).
- **Mandatory Repairs:**
  - Fix **`req.user.userId` → `@CurrentUser() user.id`** on all 12 endpoints in `MessagesController`.
  - Verify all participants added to a workspace channel are actual members of `workspaceId`.
  - Handle re-adding a previously left participant via upsert (`leftAt: null`).
  - Cap pagination `limit` (default `50`, max `100`), validate `before` message belongs to `conversationId`.
  - Fix unread count query (exclude `isDeleted: true`, eliminate N+1).
  - Fix `findExistingDirectConversation` to check `leftAt: null` and exact participant count `2`.
  - Add `@IsOptional() @IsObject()` to `SendMessageDto.metadata`.
  - Verify sender is still an active participant in `deleteMessage`.

### Frontend Requirements
- Migrate `messages-api.ts` to shared `apiClient` (fixes bypassed token refresh).
- Wrap `messages/page.tsx` in `<Suspense>` + auth guard + mobile master-detail navigation.
- Rebuild `NewConversationModal` using real user search API and proper RHF state binding.
- Fix `createdById` bug in `ConversationHeader` & `ConversationList` (use `currentUser.id`).
- Fix `markAsRead` effect dependencies in `ConversationPanel`.
- Delete unused `MessageComposer.tsx`, `MessageList.tsx`, `SearchBar.tsx`.
- Hide unimplemented Attach/Emoji/Voice/Video buttons (or implement only when scoped).

### Database Requirements
- Add FK `Conversation.workspaceId` → `Workspace` (`onDelete: Cascade`).
- Convert `Conversation.type`, `ConversationParticipant.role`, `Message.type` to Prisma enums.

### Acceptance Criteria
- Two real users create a DM, exchange messages, refresh page, see accurate unread count & correct other-user name/avatar, delete a message, and reopen existing DM without duplication.

---

## 6. Notifications (`P0` Bell Hardening / `P1` Producers & Inbox)

### Description
Unified in-app notification center for meeting invitations/reminders/updates, workspace invitations, and message mentions.

### Backend Requirements
- `[EXISTING / REPAIR]` `GET /api/notifications`, `GET /api/notifications/unread-count`, `POST /api/notifications/mark-read`, `POST /api/notifications/mark-all-read`, `DELETE /api/notifications/:id`, `DELETE /api/notifications/read/all`.
- **Repairs:** Validate `MarkReadDto` (`@IsUUID('4', { each: true })`, `@ArrayMaxSize(100)`); return `404` when `remove` deletes 0 rows; wire existing producers (`createMeetingInvitation`, `createWorkspaceInvitation`, `createMeetingReminder`) from `MeetingsService` & `WorkspacesService` in P1.

### Frontend Requirements
- Harden `NotificationBell`: validate `actionUrl` with `isSafeInternalPath()` and use `router.push()`, fix mobile width (`max-w-[calc(100vw-2rem)]`), add ARIA labels/Escape close, show inside `MobileNav`.
- Build `/notifications` page (P1) with All/Unread tabs and bulk actions.

---

## 7. Recordings (`P1` — Hidden in `P0`, `D4`)

### Description
**Hidden in P0.** Implemented in P1 as cloud meeting recordings triggered by the host via **LiveKit Egress**, stored in **S3-compatible object storage** (evaluating **Cloudflare R2** vs **AWS S3** — see [ARCHITECTURE_DECISIONS.md §D4](file:///home/sunlit24/Desktop/liveproject/docs/ARCHITECTURE_DECISIONS.md)), playable via short-lived presigned URLs, and shareable externally via revocable crypto-random links.

### Backend Requirements
- `[EXISTING / REPAIR]` `POST /api/recordings`, `GET /api/recordings`, `GET /api/recordings/shared/:token`, `GET /api/recordings/:id`, `PATCH /api/recordings/:id`, `DELETE /api/recordings/:id`, `POST /api/recordings/:id/share`.
- `[PROPOSED P1]` `DELETE /api/recordings/:id/share` (revoke), `POST /api/recordings/start` & `stop` (LiveKit `EgressClient`), `POST /api/livekit/webhook` (verified via `WebhookReceiver`), `GET /api/recordings/:id/playback-url` (15m presigned GET URL).
- **Mandatory Repairs:**
  - Replace `Math.random()` share token with `crypto.randomBytes(32).toString('hex')` (store hash or strip `shareToken` in `sanitizeRecording()` for non-owners!).
  - Enforce access control: Host manages/shares/deletes; registered participants & workspace members have read-only playback; external viewers require `isPublic` or valid active `shareToken` on `status === 'available'`.
  - Soft-delete returns `404` immediately; retention job purges storage objects after **30 days** (failed Egress cleaned up after **7 days**).
  - Validate `startDate`/`endDate` query filters; include workspace recordings consistently.
  - Fix `BigInt` JSON serialization crash (serialize `fileSize` as string/number).

### Frontend Requirements
- **P0:** Hide `/recordings` from sidebar, dashboard, mobile nav, and search UI (`D4`).
- **P1:** Build `/recordings` library + `/recordings/shared/[token]` player.

### Database Requirements
- Add FKs `Recording.hostId → User` and `Recording.workspaceId → Workspace`.
- Add `storageKey String?`, `egressId String?`.
- Convert `Recording.status` to Prisma enum.

---

## 8. Global Search (`P0` Hardening / `P1` Command Palette)

### Description
Fast keyboard-accessible (`Cmd+K`) global search across meetings, workspaces, people, and (P1) messages/recordings.

### Backend Requirements
- `[EXISTING / REPAIR]` `GET /api/search?q=`.
- **Repairs:** Validate `q` via DTO (`@MinLength(2)`, `@MaxLength(100)`); remove unused variable; restrict `people` results to avoid leaking arbitrary user emails outside shared workspaces/meetings.
- `[PROPOSED P1]` Extend search to accessible `messages` and `recordings`.

### Frontend Requirements
- `Cmd+K` Command Dialog accessible from both desktop header and mobile top bar.
- Validate returned `result.url` with `isSafeInternalPath()` before `router.push()`.
- Match placeholder text to actually searched entity types.

---

## 9. Settings & Profile (`P0`)

### Description
Clean, truthful account management across Profile, General Settings (theme, timezone), Security (email verification, password change, active sessions), and (P1) persisted Notification Preferences & Danger Zone.

### Mandatory Repairs
- Display `AccountStatus` via `getAccountStatusLabel()` / `getAccountStatusColor()` (remove hardcoded `"Active"` badge).
- Replace fake static Active Sessions card with real `/auth/sessions` UI.
- Add **Connect / Unlink Google Account** section with password reauthentication (`D8`).
- Replace `profile.updatedAt` under "Password Last changed" with real `user.passwordChangedAt`.
- Wire real **Resend Verification Email** button (`D5`).
- Remove unpersisted notification toggles in P0 (back with DB JSON/table in P1).
- Implement real theme switching (`Light / Dark / System` via `next-themes` + CSS variables, `D6`).
