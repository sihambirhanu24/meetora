# Meetora — Information Architecture & Route Map

> **Document Status:** Planning Blueprint (v1.0) — December 19, 2026  
> **App Router Strategy:** Next.js 14 route groups isolate layout shells cleanly so public, auth, authenticated app, and distraction-free meeting experiences never bleed into one another.

---

## 1. Navigation Architecture

### 1.1 Authenticated Desktop Shell (`(app)/layout.tsx`)
- **Collapsible Left Sidebar** (lifted context so main content margin syncs smoothly — fixing the existing 144px blank gap bug):
  - Brand mark (`Meetora`)
  - Primary nav:
    - **Dashboard** (`/dashboard`)
    - **Meetings** (`/meetings`)
    - **Workspaces** (`/workspaces`)
    - **Messages** (`/messages`) — with unread count badge
    - **Recordings** (`/recordings`) — **hidden in P0 per D4**; enabled in P1 when LiveKit Egress + storage ship!
  - Divider + secondary nav:
    - **Notifications** (`/notifications`) — *P1 (bell popover works in P0)*
    - **Settings** (`/settings`)
    - **Profile** (`/profile`)
  - Collapse toggle + User quick-menu (avatar, name, status, Sign Out)
  - *Removed:* Fake hardcoded Storage widget (`2.4 GB / 5 GB`).
- **Top Header Bar:**
  - Dynamic route-derived Breadcrumbs (fixing hardcoded `Meetora > Workspace`).
  - Global Search trigger (`Cmd+K` / button — available on both desktop AND mobile!).
  - Theme toggle (`Light / Dark / System` — wired properly to `next-themes`).
  - Notification Bell popover.
  - User avatar menu.
- **Mobile Navigation (`< lg`):**
  - Clean top bar with hamburger trigger, brand mark, search button, and Notification Bell.
  - Accessible slide-over Drawer containing **all** primary & secondary links (fixing omitted Workspaces/Profile/Recordings).

---

## 2. Complete Route Map

### Legend
- **Status:** `[EXISTING]` = route exists (may need redesign/fix); `[PROPOSED]` = new route to create.
- **Phase:** `P0` / `P1` / `P2`.

### 2.1 Public Routes (`(marketing)` & legal)

| Route | Status / Phase | Access | Purpose & Main Components | API Dependencies | Key Interactions |
|---|---|---|---|---|---|
| `/` | `[EXISTING]` (currently redirect) → **P0 redesign (D7)** | Public | Modern marketing landing page (Hero, Features, Security, Live preview visual, CTAs). Authenticated users see "Go to Dashboard" CTA (no forced redirect flash). | Optional non-blocking `GET /api/auth/me` | Navigate to `/auth/sign-up`, `/auth/sign-in`, `/dashboard`, `/terms`, `/privacy` |
| `/terms` | `[PROPOSED]` P0 | Public | Terms of Service page | None | Back/nav links |
| `/privacy` | `[PROPOSED]` P0 | Public | Privacy Policy page | None | Back/nav links |
| `/recordings/shared/[token]` | `[PROPOSED]` P1 | Public (token) | External shared recording player page | `GET /api/recordings/shared/:token` `[EXISTING]` | Play video, view metadata, error state for invalid/revoked token |

### 2.2 Authentication Routes (`(auth)/layout.tsx`)

Unified split-screen brand layout (left: refined navy/indigo Meetora panel; right: clean accessible form card). Redirects authenticated users to `/dashboard`.

| Route | Status / Phase | Access | Purpose & Main Components | API Dependencies | Key Interactions |
|---|---|---|---|---|---|
| `/auth/sign-in` | `[EXISTING]` P0 | Public | Email/password login + Google OAuth button + `?returnUrl=` handling | `POST /api/auth/login` `[EXISTING]`, `GET /api/auth/google` `[EXISTING]` | Password toggle, OAuth error banner (safe decoding), link to Forgot/Sign Up |
| `/auth/sign-up` | `[EXISTING]` P0 | Public | Account creation + live password strength meter + Terms checkbox + Google OAuth | `POST /api/auth/register` `[EXISTING]`, `GET /api/auth/google` `[EXISTING]` | Inline Zod validation, check-email success view with resend button |
| `/auth/verify-email` | `[EXISTING]` P0 *(bug fix)* | Public | Consumes `?token=` once via ref guard; shows verifying/success/error + resend | `POST /api/auth/verify-email` `[EXISTING]`, `POST /api/auth/resend-verification` `[PROPOSED]` | Auto-verify on mount, resend expired link |
| `/auth/forgot-password` | `[EXISTING]` P0 | Public | Request reset email | `POST /api/auth/forgot-password` `[EXISTING]` | Generic non-enumerating confirmation |
| `/auth/reset-password` | `[EXISTING]` P0 | Public | Set new password via `?token=` (no premature invalid-token flash) | `POST /api/auth/reset-password` `[EXISTING]` | Live password checklist, redirect to sign-in |

### 2.3 Guest Invitation & Join Routes

| Route | Status / Phase | Access | Purpose & Main Components | API Dependencies | Key Interactions |
|---|---|---|---|---|---|
| `/join/[inviteToken]` | `[PROPOSED]` P1 | Public (Guest) / Auth | External guest meeting landing + pre-join device check + waiting room + LiveKit room | `GET /api/meetings/public/:token` `[PROPOSED]`, `POST /api/meetings/public/:token/join` `[PROPOSED]` | Display name entry, mic/cam test, ask-to-join, LiveKit session, post-call screen |
| `/workspaces/invitations/[token]` | `[PROPOSED]` P0 | Auth (redirect w/ returnUrl) | Workspace invitation accept/decline landing page | `GET /api/workspaces/invitations/:token` `[PROPOSED]`, `POST /api/workspaces/invitations/:invitationId/respond` `[EXISTING]` | Preview workspace/inviter/role, Accept/Decline, email mismatch handling |

### 2.4 Protected Application Routes (`(app)/layout.tsx`)

Protected by `src/middleware.ts` (cookie-presence redirect with `?returnUrl=`) AND layout-level `useAuthQuery()` check (real server validation).

| Route | Status / Phase | Access | Purpose & Main Components | API Dependencies | Key Interactions |
|---|---|---|---|---|---|
| `/dashboard` | `[EXISTING]` P0 | Registered User | Overview hub: Greeting, Quick Actions (Instant, Schedule, New Workspace), Stats, Upcoming Meetings, Personal Room Card, Workspace Summary, Recent Activity | `GET /api/meetings/upcoming`, `GET /api/meetings/today-count`, `GET /api/meetings/previous`, `GET /api/workspaces`, `GET /api/users/me/personal-room` `[EXISTING]` | Create/join instant meeting, schedule modal, copy personal room link, navigate to cards |
| `/meetings` | `[EXISTING]` P0 | Registered User | Meetings hub: Tabs (`Upcoming`, `Invitations`, `Previous`, `Personal Room`), Search & Date filters (actually wired!), List/Grid view switcher | `GET /api/meetings`, `upcoming`, `pending-invites`, `previous`, `POST /api/meetings`, `PATCH /api/meetings/:id`, `PATCH /api/meetings/:id/cancel`, `DELETE /api/meetings/:id` `[PROPOSED]`, `PATCH /api/meetings/:id/status` | Create, edit, copy link, cancel/delete, RSVP (accept/decline/tentative), join |
| `/workspaces` | `[EXISTING]` P0 | Registered User | Workspace directory + pending invitations banner + Create Workspace button | `GET /api/workspaces`, `GET /api/workspaces/invitations/me`, `POST /api/workspaces` `[EXISTING]` | Search/filter workspaces, respond to pending invites, create workspace |
| `/workspaces/[id]` | `[EXISTING]` P0 | Workspace Member+ | Workspace detail: Overview, Members list, Pending Invites (Admin+), Workspace Meetings, Workspace Channels (`[P1]`) | `GET /api/workspaces/:id`, `GET /api/workspaces/:id/members`, `GET /api/workspaces/:id/invitations`, `POST /api/workspaces/:id/members/invite`, `PATCH/DELETE members` `[EXISTING]`, `POST /api/workspaces/:id/leave` `[PROPOSED]` | Invite member, manage roles, copy invite state, schedule workspace meeting, leave workspace |
| `/workspaces/[id]/settings` | `[EXISTING]` P0 | Workspace Admin / Owner | Workspace name/slug/description/visibility editing; Danger Zone (delete workspace — Owner only; transfer ownership `[P1]`) | `PATCH /api/workspaces/:id`, `DELETE /api/workspaces/:id` `[EXISTING]` | Form save, confirmation dialog (no `confirm()`/`prompt()`) |
| `/messages` | `[EXISTING]` P0 *(bug fix)* | Registered User | Split master-detail messaging view (desktop side-by-side, mobile drill-down); wrapped in `<Suspense>` | `GET/POST/PUT/DELETE /api/messages/conversations*`, `GET/POST /api/messages/conversations/:id/messages`, `DELETE /api/messages/messages/:id`, `POST .../read` `[EXISTING — broken]`, `GET /api/users/search` `[PROPOSED]` | New DM/Group/Channel modal, search threads, send/reply/delete, unread badges |
| `/notifications` | `[PROPOSED]` P1 | Registered User | Full notifications inbox with All / Unread filters, grouped by date, bulk actions | `GET /api/notifications`, `POST mark-read`, `POST mark-all-read`, `DELETE :id`, `DELETE read/all` `[EXISTING]` | Filter, mark read, delete, navigate safely via `actionUrl` |
| `/recordings` | `[PROPOSED]` P1 | Registered User | Recordings library (Hosted, Shared with me, Workspace), search/status filter, player modal, share link manager | `GET /api/recordings`, `PATCH/DELETE /api/recordings/:id`, `POST /api/recordings/:id/share` `[EXISTING]`, `DELETE /api/recordings/:id/share` `[PROPOSED]` | Play recording, copy/revoke share link, edit metadata, soft-delete |
| `/profile` | `[EXISTING]` P0 | Registered User | User profile editor (avatar, name, job title, bio), account status badge, personal room summary, recent activity | `GET /api/users/me`, `PATCH /api/users/me`, `GET /api/users/me/activity`, `GET /api/users/me/personal-room` `[EXISTING]` | Edit profile, save toast, avatar fallback (upload `[P1]`) |
| `/settings` | `[EXISTING]` P0 | Registered User | Tabbed settings (`?tab=general\|security\|notifications\|danger`): General (theme `Light/Dark/System` **D6**, timezone, status badge), Security (email verification + resend **D5**, password change, **Connect/Unlink Google with reauth D8**, active sessions), Notifications (`[P1]`), Danger Zone (`[P1]`) | `POST /api/auth/change-password`, `GET /api/auth/sessions`, `DELETE /api/auth/sessions/:id`, `POST /api/auth/logout-all` `[EXISTING]`, `POST /api/auth/resend-verification`, `POST /api/auth/google/link/prepare`, `DELETE /api/auth/google/link` `[PROPOSED]` | Revoke session, sign out all devices, connect/unlink Google, change password, switch theme |

### 2.5 Meeting Room Route (`(meeting)` — Distraction-Free Fullscreen Shell)

No sidebar or marketing chrome. Pure focused video experience.

| Route | Status / Phase | Access | Purpose & Main Components | API Dependencies | Key Interactions |
|---|---|---|---|---|---|
| `/meetings/[id]` | `[EXISTING]` P0 *(major rebuild)* | Meeting Host / Participant *(or Personal Room)* | **Two-stage view:** (1) Pre-Join Lobby (camera preview, device pickers, mic/cam toggles, meeting info); (2) Active LiveKit Meeting Room (grid/speaker stage, toolbar, screen share, Participants drawer, Chat drawer, Reactions/Raise Hand, Invite popover, Leave/End menu) | `GET /api/meetings/:id`, `POST /api/meetings/personal/:roomId/join`, `POST /api/meetings/:id/livekit-token`, `GET /api/meetings/:id/messages`, `GET /api/meetings/:id/participants-status` `[EXISTING]`, host moderation endpoints `[PROPOSED P1]` | Device test, join, A/V toggle, screen share, chat, reactions, raise hand, copy invite link, leave/end |

### 2.6 Error & Fallback Routes

| Route / File | Status / Phase | Purpose |
|---|---|---|
| `src/app/not-found.tsx` | `[PROPOSED]` P0 | Polished 404 page with navigation back to Dashboard or Home |
| `src/app/error.tsx` | `[PROPOSED]` P0 | Route-level error boundary with Retry button and safe error ID |
| `src/app/global-error.tsx` | `[PROPOSED]` P0 | Root layout fatal error fallback |
| `src/app/(app)/loading.tsx` | `[PROPOSED]` P0 | Cohesive skeleton loader for authenticated route transitions |
| `src/middleware.ts` | `[PROPOSED]` P0 | Soft cookie-presence check redirecting unauthenticated app routes to `/auth/sign-in?returnUrl=...` (note: real auth remains verified server-side on NestJS API) |

---

## 3. Navigation & Link Hygiene Rules
1. **Zero 404 links:** Do not render sidebar/dashboard links to `/recordings` or `/notifications` until those routes ship (or hide behind build/feature flags).
2. **Zero `#` dead links:** Implement real `/terms` and `/privacy` before launch.
3. **Active nav state:** Use `pathname === href || pathname.startsWith(href + '/')` so `/meetings/[id]` and `/workspaces/[id]` keep parent nav highlighted.
4. **Safe redirects:** All `returnUrl`, `actionUrl`, and search result navigation must pass an `isSafeInternalPath(url)` helper (`url.startsWith('/') && !url.startsWith('//')`).
5. **Cleanup:** Delete legacy backup files in `src/app/meetings/[id]/` (`page-backup.tsx`, `page-full-backup.tsx`, `page.tsx.backup`, `meeting-room-with-livekit.tsx`).
