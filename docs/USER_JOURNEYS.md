# Meetora — Complete User Journeys

> **Document Status:** Planning Blueprint (v1.0) — December 19, 2026  
> Each journey maps the ideal end-to-end experience, flags **Missing Steps**, and calls out **Edge Cases** uncovered from the codebase audit.

---

## Journey 1 — New Visitor Discovers Meetora *(P0 — D7)*
1. Visitor lands on `/` (public marketing landing page built in P0 — no automatic redirect flash).
2. Visitor explores core value proposition, product preview, feature highlights (Workspaces, Meetings, Messaging, Security), and theme toggle (`Light / Dark / System` — D6).
3. Visitor clicks **Get Started** → `/auth/sign-up`, **Sign In** → `/auth/sign-in`, or opens `/terms` / `/privacy`.
- **Missing steps today:** Public landing page does not exist; `/terms` and `/privacy` are dead `#` links.
- **Edge cases:** Authenticated user visiting `/` sees right-side CTA switch smoothly to **Go to Dashboard** (`/dashboard`).

---

## Journey 2 — User Creates an Account *(P0 — D5)*
1. User navigates to `/auth/sign-up`.
2. User enters First Name, Last Name, Email, Password (live strength meter + checklist synced with backend policy), and accepts Terms/Privacy.
3. Client validates with shared Zod schema; submits `POST /api/auth/register`.
4. Backend normalizes email, checks uniqueness, hashes password (bcrypt 12), creates user (`emailVerified: false`, **`accountStatus: UNVERIFIED`** per D5), stores **hashed** 256-bit verification token, sends verification email.
5. UI displays "Check your email" confirmation screen with masked email, **Resend Verification Email** action (rate-limited, with cooldown), and option to continue to Dashboard in soft-gated mode (banner visible, sensitive actions blocked by backend `VerifiedEmailGuard`).
- **Missing steps today:** No Terms acceptance checkbox; no live password checklist on sign-up; no resend-verification endpoint/UI; `UNVERIFIED` enum status is unused and no backend guard enforces soft gating.
- **Edge cases:** Duplicate email (`409`); password with special chars like `#` or `-` (must be allowed after relaxing regex); unverified user tries creating a meeting/workspace/DM (backend returns `403 EMAIL_NOT_VERIFIED`, UI opens verify prompt + resend); rate limit hit (`429`).

---

## Journey 3 — User Verifies Their Email *(P0 — D5)*
1. User clicks link in email → `/auth/verify-email?token=<rawToken>`.
2. Frontend fires `POST /api/auth/verify-email` **once** (guarded by ref — fixing current infinite `useEffect` loop).
3. Backend hashes incoming token, matches non-expired token in DB, atomically sets `emailVerified: true` and transitions `UNVERIFIED → ACTIVE` (never overwrites `SUSPENDED`/`DISABLED`), clears token fields.
4. UI displays success state and primary CTA to **Go to Dashboard** (if logged in) or **Sign In**.
- **Missing steps today:** Resend verification flow for expired tokens; clean error state with resend button.
- **Edge cases:** Missing token param; expired or already-used token (same generic 400 error); React StrictMode double-mount firing request twice and showing fake failure on the second call.

---

## Journey 4 — User Logs In with Google (and Explicit Linking) *(P0 — D8)*
1. User clicks **Continue with Google** on `/auth/sign-in` or `/auth/sign-up` (links to `${API_URL}/auth/google`).
2. Backend sets short-lived `HttpOnly` `oauth_state` cookie and redirects to Google OAuth consent screen with CSRF `state`.
3. Google returns user to `GET /api/auth/google/callback`.
4. Backend validates `state` (`timingSafeEqual`), checks `email_verified === true`, and normalizes email:
   - **Matching `googleId`:** Checks `accountStatus` (rejects `SUSPENDED`/`DISABLED`), issues session cookies, redirects to `/dashboard`.
   - **No `googleId`, no matching `email`:** Creates new account (`emailVerified: true`, `accountStatus: ACTIVE`, `googleId`, `googleEmail`, `googleLinkedAt`, **`passwordHash: null`**), issues session cookies, redirects to `/dashboard`.
   - **No `googleId`, existing account with matching `email`:** **DOES NOT auto-link, log in, or clear/replace the password.** Redirects to `/auth/sign-in?error=account_exists_link_required` instructing the user to sign in with their password and explicitly connect Google in **Settings → Security**.
5. **Explicit Connect Flow (authenticated):** User goes to Settings → Security → **Connect Google** → enters `currentPassword` (reauthentication) → `POST /api/auth/google/link/prepare` creates single-use CSRF-bound intent → completes Google OAuth → saves `googleId` without touching `passwordHash`.
   - **Unlink Flow:** Requires reauthentication; **refused** if `passwordHash === null` to prevent lockout.
- **Missing steps today:** `email_verified`, `accountStatus`, `state`, and `googleId` checks are missing; current code auto-links by email; no explicit connect/unlink UI or reauth endpoints; `sign-in` lacks `NEXT_PUBLIC_API_URL` fallback; errors leak raw `error.message` in URL.
- **Edge cases:** User cancels Google consent screen; suspended user attempts OAuth; `googleId` already linked to another user (`409`); malformed `%` in error query param; unlinking Google without a password set.

---

## Journey 5 — User Creates an Instant Meeting
1. From Dashboard or `/meetings`, user clicks **Start Instant Meeting**.
2. Modal opens: optional Title (defaults to `"<FirstName>'s Meeting"` once user is loaded), optional Workspace selector (actually persisted!), Mic/Camera starting preferences.
3. User clicks **Start Now** → `POST /api/meetings` (`meetingType: 'instant'`).
4. Backend creates meeting with `workspaceId` (if member) and crypto-random link/code, returns meeting object.
5. User is routed directly to `/meetings/[id]?camera=...&microphone=...` (pre-join lobby or direct join per toggle), with an easy **Copy Invite Link** button inside the room.
- **Missing steps today:** Workspace selection is discarded by `InstantMeetingDialog`; query params are ignored by `/meetings/[id]`; no safe copy-link/invite modal inside room.
- **Edge cases:** User's `firstName` not yet loaded (`"undefined's Quick Meeting"`); non-member supplies another workspace's ID (`403`); meeting creation fails offline.

---

## Journey 6 — User Schedules a Meeting
1. From Dashboard, `/meetings`, or `/workspaces/[id]`, user clicks **Schedule Meeting**.
2. Unified RHF+Zod modal collects: Title, Description, Date, Start Time, End Time (or Duration), Timezone (defaulting to browser timezone), optional Workspace, optional Participant Emails (validated chips/tags).
3. Frontend converts local Date + Time + **selected Timezone** into proper UTC ISO timestamps (`startTime`, `endTime`), validating `endTime > startTime` and `startTime > now`.
4. `POST /api/meetings` creates meeting, inserts `MeetingParticipant` rows for registered emails, sends escaped HTML invitation emails, and creates in-app notifications (`[PROPOSED]` wiring).
5. Success toast + Meeting Ready modal (Copy Link, Add to Calendar `.ics` `[PROPOSED]`, View Details, Done).
- **Missing steps today:** `Meeting.workspaceId` missing from DB/DTO; duplicate modals (`ScheduleMeetingDialog` vs `MeetingFormModal`); timezone conversion bug; no `.ics` download; no notifications triggered; no meeting edit/delete UI wired.
- **Edge cases:** Participant email is the host's own email (ignore); unregistered email invited (support sending guest invite email or clearly indicate status); partial update sending only `startTime` or `endTime`; DST boundary transitions.

---

## Journey 7 — User Shares a Meeting Invitation
1. Host opens Meeting Ready modal, Meeting Card menu, or in-meeting **Invite** panel.
2. Host copies the shareable link (canonical `${FRONTEND_URL}/join/<inviteToken>` for external guests `[PROPOSED]` or `${FRONTEND_URL}/meetings/<id>` for invited members) or adds email addresses.
3. Optional host controls `[PROPOSED P1]`: toggle guest access on/off, toggle waiting room ("Require host approval"), or regenerate invite token to revoke leaked links.
4. Invited registered users receive an email + in-app notification with action button.
- **Missing steps today:** Fake `meetora.app/join/...` URLs generated with no route behind them; no canonical share/copy control inside meeting room; no guest-link toggle or token regeneration.
- **Edge cases:** Link shared after meeting is cancelled/completed (show clear status page instead of broken room); leaked invite link revoked by host.

---

## Journey 8 — Guest Joins Using an External Link `[PROPOSED — P1]`
1. External guest clicks `/join/[inviteToken]` in any browser (no account required).
2. Frontend calls public `GET /api/meetings/public/:inviteToken` returning minimal non-sensitive info (meeting title, host first name/display name, start time, status, waiting-room flag).
3. Guest enters Display Name, completes pre-join device check/preview (mic, camera, speaker test, mute toggles), and clicks **Ask to Join** (waiting room) or **Join Meeting**.
4. Backend calls `POST /api/meetings/public/:inviteToken/join` (rate-limited, Turnstile/abuse-protected if needed):
   - If waiting room disabled → returns short-lived scoped guest LiveKit token (`role: guest`, `roomAdmin: false`).
   - If waiting room enabled → places guest in waiting queue; notifies host in real time; issues LiveKit token only once admitted.
5. Guest joins the room; when call ends, guest sees a polite "You left the meeting" screen with optional CTA to create a free Meetora account.
- **Missing steps today:** Entire external guest flow is missing (all meeting routes currently require `JwtAuthGuard`).
- **Edge cases:** Invalid/revoked token; meeting not started yet (countdown); meeting cancelled/ended; host never admits guest / guest denied; guest loses connection in waiting room; duplicate display names.

---

## Journey 9 — Participant Enters the Pre-Join Lobby
1. Authenticated participant clicks **Join** from Dashboard, Meetings list, Notification, or `/meetings/[id]`.
2. Page checks auth (redirects to `/auth/sign-in?returnUrl=/meetings/[id]` if unauthenticated).
3. Page fetches meeting metadata via `apiClient` and displays the **Pre-Join Lobby**:
   - Live camera preview (honoring `?camera=false` / `?microphone=false` query params).
   - Audio input / output & camera device dropdowns + live mic level meter.
   - Camera / Mic toggle buttons.
   - Meeting summary (title, host, scheduled time, live participant count).
   - Clear permission-denied recovery banner if browser blocks camera/mic.
4. User clicks **Join Meeting** → requests LiveKit token via `apiClient.post('/meetings/:id/livekit-token')` (using HttpOnly cookie, zero `document.cookie` parsing) → connects to LiveKit room.
- **Missing steps today:** Pre-join lobby does not exist (`meetings/[id]/page.tsx` forces `audio={true} video={true}` immediately); broken HttpOnly auth; no auth guard; no device-denied recovery UI.
- **Edge cases:** User has no webcam (audio-only join); browser denies mic/cam permission; meeting cancelled/completed/user declined; expired `access_token` auto-refreshes transparently before token request; personal room slug invalid.

---

## Journey 10 — Host Manages Participants
1. Inside the LiveKit room, Host opens the **Participants** side drawer.
2. Drawer shows live roster (name, avatar, role badge, mic/cam status, hand-raised indicator, connection quality) and (P1) **Waiting Room** queue with **Admit / Deny / Admit All**.
3. Host can (P1) mute a participant, request unmute, remove a participant (with confirmation), mute all, toggle room lock, or **End Meeting for All** (updates meeting status to `completed` and disconnects room via LiveKit server API).
4. Participants see clear toast/banner notifications when muted, admitted, or removed.
- **Missing steps today:** No host permissions in LiveKit grants; no moderation API endpoints or UI; no "End Meeting for All" distinction vs "Leave Meeting".
- **Edge cases:** Host accidentally closes tab (grace period vs auto-ending meeting — meeting stays alive for reconnect); removed participant tries to rejoin immediately (blocklist for current meeting); network reconnect preserves host role.

---

## Journey 11 — Participants Use Chat and Reactions *(P0 — D3)*
1. Inside the meeting room, participant clicks **Chat** drawer or **Reactions** tray.
2. Sending a message validates non-empty length limit and emits `meeting:message:send` over **Socket.IO** (authenticated via HttpOnly cookie + authorized per meeting). Backend persists in PostgreSQL (`MeetingMessage`) and broadcasts `meeting:message:new` with DB `id` & `clientTempId`.
3. Message history loads via REST (`GET /api/meetings/:id/messages`) on drawer open and after any Socket.IO reconnect.
4. Sending a reaction (allowlisted emoji) emits `meeting:reaction:send` → persisted & broadcast via `meeting:reaction:new` with floating animation (respecting `prefers-reduced-motion`); **Raise Hand** emits `meeting:status:update` → persisted in `MeetingParticipant` & broadcast to roster.
- **Missing steps today:** Active LiveKit `page.tsx` does not integrate persistent chat/reactions or hand-raise (`MeetingsGateway` is dead/flawed in current app).
- **Edge cases:** Long message spam (rate limit + max length); XSS in chat message (render as plain text); reconnect after brief drop (auto re-join + REST catch-up); guest users sending chat/reactions (P1).

---

## Journey 12 — User Creates a Workspace
1. User navigates to `/workspaces` (or clicks **New Workspace** quick action on Dashboard).
2. Modal collects Name (1–100 chars), optional URL Slug (auto-generated with validation, falls back cleanly on symbol-only names), optional Description (max 500 chars), Visibility toggle (Private / Discoverable).
3. `POST /api/workspaces` creates workspace + adds creator as `owner` in `WorkspaceMember` inside a transaction.
4. Redirects to `/workspaces/[id]` with welcome empty state prompting "Invite your team" and "Schedule first workspace meeting".
- **Missing steps today:** Duplicate workspace modal; no transactional create; empty-slug bug on symbol-only names.
- **Edge cases:** Slug collision (auto-suffix `-2` cleanly); user exceeds reasonable workspace limit (optional soft limit).

---

## Journey 13 — Owner Invites Workspace Members
1. Owner (or Admin for `member` role only) opens `/workspaces/[id]` → clicks **Invite Member**.
2. Modal collects Email and Role (`member` always; `admin` only visible/allowed for `owner`).
3. `POST /api/workspaces/:id/members/invite` validates role permission, normalizes email case-insensitively, checks existing membership/pending invite, stores **hashed** invite token (never returned in API response!), sends escaped HTML invite email, creates in-app notification if user exists.
4. Invitee clicks email link → `/workspaces/invitations/[token]` (or views Pending Invitations in `/notifications` / `/workspaces`).
   - If not logged in → prompt sign-in / sign-up with `?returnUrl=...`.
   - User clicks **Accept** or **Decline** → transactional `POST /api/workspaces/invitations/:invitationId/respond` (or token-based endpoint `[PROPOSED]`).
5. Member joins workspace; pending list updates; inviter receives confirmation notification `[PROPOSED]`.
- **Missing steps today:** No invite-accept page; admins can invite/demote admins; raw token returned in API; non-transactional accept; no email normalization; no notifications wired.
- **Edge cases:** Inviting wrong email then signing in with a different account (show clear mismatch error); expired/cancelled invitation; user already a member.

---

## Journey 14 — Members Communicate Through Direct & Group Messages
1. User opens `/messages`.
2. Left pane lists Direct Messages, Group Chats, and Workspace Channels (`[P1]`) with search filter, unread badge, pinned/muted state, and **other participant's** name/avatar (comparing against `currentUser.id`, NOT `createdById`).
3. User clicks **New Conversation** → searches real registered users / workspace members (no mock data!) → selects 1 user (DM) or 2+ users + group name (Group) → submits with synced RHF state.
4. Selecting a conversation loads paginated messages, marks conversation read (excluding deleted messages), and displays a composer supporting Enter-to-send, Shift+Enter newline, and inline reply/delete.
5. Real-time updates arrive via WebSocket (`[PROPOSED P1]`; P0 uses clean React Query refetch/short polling if WS deferred).
- **Missing steps today:** Backend controller passes `req.user.userId` (`undefined`) on every call; `messages-api.ts` bypasses token refresh; `NewConversationModal` cannot submit and uses mock users; `createdById` bug shows own name; missing `<Suspense>`, auth guard, and mobile layout; no real-time delivery.
- **Edge cases:** Existing DM between same 2 users reopens existing conversation; user removed/left channel cannot send or read new messages; re-adding a user who previously left (upsert instead of unique crash); unbounded `limit` query; empty/deleted message unread count accuracy; mobile master-detail navigation (back arrow from thread to list).

---

## Journey 15 — User Manages Notifications & Settings
1. User clicks **Notification Bell** (desktop header & mobile nav) to preview recent unread items, mark single/all read, or click **View all** → `/notifications`.
2. Clicking a notification validates `actionUrl` as a safe relative internal route, marks it read, and navigates smoothly with `router.push`.
3. User opens `/settings` with clear tabs:
   - **General:** Profile/account info, accurate `AccountStatus` badge (using shared enum label helper), theme preference (Light / Dark / System), timezone.
   - **Security:** Email verification status + working **Resend Verification** button, Change Password (unified schema + live checklist), real last-password-changed date `[PROPOSED]`, Active Sessions (Journey 16).
   - **Notifications:** Persisted preferences (`[PROPOSED P1]` — or explicitly omitted in P0 instead of fake unpersisted toggles).
   - **Danger Zone:** Account disable/delete flow (`[PROPOSED P1]`).
- **Missing steps today:** `/notifications` route is 404; backend notification producers never called; fake dark mode toggle; dead Resend button; hardcoded `"Active"` badge; wrong password-changed date; unpersisted notification toggles.
- **Edge cases:** Malicious/external `actionUrl` blocked; notification bell on 375px mobile (popover width must not overflow).

---

## Journey 16 — User Manages Active Sessions
1. User opens `/settings?tab=security` → **Active Sessions** section.
2. Frontend calls `GET /api/auth/sessions` (already exists on backend!).
3. UI displays each active session: parsed browser/OS icon & friendly name, masked/approx IP, last active timestamp, created date, and **Current session** badge `[PROPOSED backend flag]`.
4. User clicks **Revoke** on another session → confirmation dialog → `DELETE /api/auth/sessions/:sessionId` → session removed immediately and toast shown.
5. User clicks **Sign Out of All Devices** → confirmation dialog → `POST /api/auth/logout-all` → all DB refresh tokens revoked, current cookies cleared, `queryClient.clear()`, redirect to `/auth/sign-in`.
- **Missing steps today:** Entire frontend UI is a hardcoded static card; backend lacks `isCurrent` flag on session objects; `sessionId` param lacks UUID validation; expired sessions aren't cleaned up on a schedule.
- **Edge cases:** User revokes their *own* current session (treat like logout); invalid `sessionId` (`400`/`404`); trying to revoke another user's session (`403`/`404`).

---

## Journey 17 — User Accesses Meeting History & Recordings *(History: P0 / Recordings: P1 — D4)*
1. User opens `/meetings` → **Previous** tab (with date/search filters and pagination). *(Available in P0.)*
2. Clicking a past meeting opens details: title, duration, participants, and chat recap. *(Recordings UI/links are **hidden in P0** per D4.)*
3. *(P1)* User opens `/recordings`:
   - Grid/list of recordings user hosted or has workspace/participant access to (never showing `deleted` rows or leaking `shareToken` to non-owners).
   - Host can play recording (short-lived presigned URL from Cloudflare R2 or AWS S3), toggle visibility, generate/copy/revoke share link (`crypto.randomBytes(32)`), edit title/description, or soft-delete (30-day purge retention).
4. *(P1)* External viewer opens `/recordings/shared/[token]` → views player via public `GET /api/recordings/shared/:token`.
- **Missing steps today:** `/recordings` route is 404; no LiveKit Egress or object storage backend; `BigInt` JSON hazard on `fileSize`; weak `shareToken` leaked via `sanitizeRecording()`.
- **Edge cases:** Recording still `processing` or `failed` (show accurate status badge + retry/delete); revoked share link (`404`); deleted recording accessed via old link (`404`); large file size serialized as string/number (never `BigInt`).
