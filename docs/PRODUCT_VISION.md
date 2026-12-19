# Meetora — Product Vision & Strategy

> **Document Status:** Planning Blueprint (v1.0) — December 19, 2026  
> **Project Location:** `/home/sunlit24/Desktop/liveproject`  
> **Scope:** Product definition, positioning, and strategic boundaries.  
> **Source Baseline:** Verified against the read-only discovery audit of the existing NestJS + Next.js 14 + Prisma + LiveKit repository.

---

## 1. Product Vision

**Meetora is a unified, workspace-centric video conferencing and collaboration SaaS platform built for modern teams that want meetings, conversations, people, and meeting outcomes to live in one calm, fast, and secure workspace.**

Unlike standalone video calling tools that isolate calls from the context where teams work, Meetora connects:
- **Workspaces** — persistent team hubs with role-based membership and invitations.
- **Meetings** — instant rooms, personal rooms, and timezone-aware scheduled meetings powered by LiveKit.
- **Real-time Collaboration** — pre-join lobbies, in-meeting chat/reactions, and persistent direct/group/channel messaging.
- **Continuity & Security** — searchable meeting history, notifications, recordings (phased), and enterprise-grade session/account security.

---

## 2. Target Users

| Persona | Profile | Primary Needs |
|---|---|---|
| **Startup & Product Teams (5–100 people)** | Distributed engineering, design, and product squads working remotely or hybrid. | Fast instant calls, scheduled standups, workspace channels, reliable links without bloat. |
| **Client-Facing Consultants & Agencies** | Freelancers, designers, agencies, and account managers meeting external clients. | Frictionless guest join links (no forced signup), personal meeting rooms, clean professional branding, sharable recaps/recordings. |
| **Team Leads & Operations Managers** | Hosts and workspace owners running recurring rituals and managing team access. | Role-based workspace administration, participant moderation, invite workflows, clear meeting schedules and history. |
| **External Guests** | Clients, interviewees, stakeholders joining one-off calls. | Instant browser-based join via invite link, clear device check/lobby, reliable audio/video, zero friction. |

---

## 3. Main Problems Solved

1. **Fragmented Collaboration Context:** Teams currently schedule calls in one app, hold them in a second, chat before/after in a third, and lose history in a fourth. Meetora binds meetings, messages, members, and notifications around workspaces.
2. **Clunky, Dated Meeting UX:** Many conferencing platforms overwhelm users with noisy chrome, poor mobile layouts, and confusing room states. Meetora delivers a cohesive, high-craft SaaS interface with a distraction-free pre-join lobby and meeting room.
3. **Friction for External Participants:** Requiring every client or interviewee to create an account kills call momentum. Meetora supports controlled external guest links (proposed P1) while keeping authenticated workspace collaboration locked down.
4. **Weak Security Defaults in Early-Stage Tools:** Meetora treats HTTP-only session management, real token rotation, account lockout, rate limiting, CSRF protection, and strict tenant/workspace authorization as core product features—not afterthoughts.
5. **Broken Continuity Between Calls and Work:** Links to previous meetings, participant lists, notifications, and (in P1/P2) recordings remain organized and searchable in one place.

---

## 4. Core Value Proposition

> **"One workspace for every meeting, message, and decision — with premium video quality, effortless guest access, and security built in from day one."**

| Pillar | What It Means for Users |
|---|---|
| **Unified** | Workspaces, scheduled/instant/personal meetings, DMs, channels, and notifications connect natively. |
| **Frictionless** | Pre-join device checks, instant room links, timezone-accurate scheduling, and browser-based LiveKit meetings. |
| **Professional & Calm** | Refined dark-navy/indigo-violet SaaS design system with consistent light/dark support, accessible interactions, and full mobile responsiveness. |
| **Trustworthy & Secure** | Strong auth (email/password + Google OAuth), active session control, strict RBAC, encrypted transport, and audited API boundaries. |

---

## 5. Main Product Capabilities

| Capability | Existing Baseline (Verified) | Target Product State |
|---|---|---|
| **Identity & Session Security** | Email/password auth, Google OAuth, JWT + refresh tokens, password reset, email verification, lockout, session list/revoke APIs (with bugs flagged in audit). | Hardened HTTP-only same-site session lifecycle (`SameSite=Lax`), real reuse detection, `sid` logout revocation, soft email verification gating, explicit Google linking (no silent password clearing), active sessions UI. |
| **Workspaces & Team Access** | Workspace CRUD, slugs, invitations, member role updates/removal APIs. | Polished workspace hub, invite-accept landing page, strict RBAC (owner/admin/member), leave workspace, and workspace-linked meetings/channels. |
| **Meetings & LiveKit Video** | Scheduled/instant meeting CRUD, personal rooms (broken), LiveKit token endpoint, Socket.IO gateway (unused/flawed). | Unified scheduling (with timezone + workspace support), secure personal rooms, pre-join lobby, LiveKit A/V room, host moderation, Socket.IO-backed live chat & reactions (REST persistence). |
| **Guest Join Experience** | Not implemented (all meeting endpoints require `JwtAuthGuard`). | Proposed signed external join links with waiting-room/host-approval option and restricted guest LiveKit tokens (P1). |
| **Messaging & Channels** | Schema + REST module for direct/group/channel conversations (currently broken by `req.user.userId` bug); frontend modal broken with mock data. | Working DMs & group chats in P0 (REST persistence + PostgreSQL); workspace channels + real-time Socket.IO delivery in P1. |
| **Notifications** | Read/list/delete APIs + bell dropdown (no producers wired; `/notifications` route missing). | Event-driven notifications for meeting invites, reminders, workspace invites, and messages + dedicated inbox page (P1). |
| **Search** | Basic REST search across meetings, workspaces, and people. | Global Cmd+K command palette (desktop + mobile) across meetings, workspaces, people (P0), and messages/recordings (P1). |
| **Recordings & History** | Meeting history lists; `Recording` metadata CRUD only (no Egress or storage). | Meeting history in P0 (**recording UI/links hidden in P0**); LiveKit Egress + S3-compatible storage (evaluating Cloudflare R2 vs AWS S3) + playback/share controls in P1. |

---

## 6. Competitive Positioning

| Dimension | Zoom / Meet (Call-First) | Slack / Teams (Chat-First) | **Meetora (Balanced Workspace + Video)** |
|---|---|---|---|
| **Primary Mental Model** | Ephemeral calls + calendar links | Heavy persistent chat with bolted-on calls | **Clean, equal balance of workspaces, meetings, and messaging** |
| **Guest Access** | Mature | Often friction-heavy for externals | **Planned one-click signed guest links + waiting room** |
| **UI Craft & Complexity** | Cluttered legacy settings | Dense, high cognitive load | **Calm, modern, focused SaaS experience** |
| **Self-Host / Stack Ownership** | Closed SaaS | Closed SaaS | **Modern open-standard stack (LiveKit, NestJS, Next.js, Postgres)** |

**Positioning Principle:** Do not try to out-build enterprise Slack or Zoom feature-for-feature in v1. Win on **cohesion, speed, visual craft, guest simplicity, and reliability** for small-to-midsize teams and client-facing professionals.

---

## 7. Essential Features (v1) vs. Future Features

### Essential — P0 / MVP Release (Working, Secure SaaS)
- Public Marketing Landing Page on `/` (`D7`) with clear CTAs connected to real auth routes.
- Hardened Authentication (register, **soft email verification gating + backend guards** (`D5`), resend verification, login, Google OAuth with **explicit authenticated linking** (`D8`), forgot/reset/change password, real refresh rotation, `sid` logout revocation, active session management UI).
- Clean Database Migrations & Neon/Render/Vercel Deployment Foundation (`app.`/`api.` custom subdomains, `SameSite=Lax`, CSRF, `D2`).
- Complete Frontend Redesign & Design System (unified CSS variable tokens, **Light + Dark themes persisted with system default** (`D6`), accessible Radix primitives, responsive app shell).
- Dashboard (real metrics, upcoming meetings, activity, quick actions — zero fake widgets).
- Meetings Core (instant, scheduled with timezone & workspace, personal room with secure slug, edit/cancel/delete, meeting history).
- LiveKit Pre-Join Lobby & Video Room (device selection, mic/cam toggles, screen share, participant list, leave/end, **Socket.IO + REST persistent chat & reactions** (`D3`)).
- Workspaces Core (create/edit/delete, invite members + accept page, role management, member list, leave workspace).
- Direct & Group Messaging (fix backend, real user lookup, working REST persistence + PostgreSQL).
- Legal & Resilience Pages (`/terms`, `/privacy`, `404`, `error`, `loading`, `/api/health`).
- **Explicitly Hidden in P0:** Recording UI, navigation links, and metadata creation (`D4`).

### Important — P1 (Complete Collaboration Platform)
- Recordings Pipeline v1 (`D4`): LiveKit Egress + S3-compatible storage (evaluating Cloudflare R2 vs AWS S3) + `WebhookReceiver` + `/recordings` page + presigned playback + revocable share links.
- External Guest Meeting Join Links (no account required, host admission/lobby toggle, scoped guest LiveKit tokens).
- Host Moderation Controls (mute participant, remove participant, lock room, end meeting for all).
- Workspace Channels (workspace-scoped member verification) & real-time Socket.IO delivery for DMs/channels (`D3`).
- Event-driven Notifications (meeting invites/updates/reminders, workspace invites, mentions) + `/notifications` page.
- Global Command Search (`Cmd+K`) expanded to messages & recordings.
- Notification Preferences (persisted in DB) & User Account Deletion / Soft Delete.

### Future — P2 (Advanced & Scale)
- AI Meeting Summaries, Transcripts & Action Items.
- Calendar Integrations (Google Calendar / Outlook two-way sync).
- Recurring Meetings & Scheduling Links (Calendly-style availability).
- Waiting Room Queues, Breakout Rooms, Live Polls & Q&A.
- Custom Virtual Backgrounds / Noise Suppression.
- Two-Factor Authentication (TOTP / Passkeys) & SSO / SAML.
- Billing, Usage Quotas & Plan Tiers (real storage/minutes metering).
- Audit Logs & Workspace Analytics.

---

## 8. Cross-Document Map

| Document | Purpose |
|---|---|
| [ARCHITECTURE_DECISIONS.md](file:///home/sunlit24/Desktop/liveproject/docs/ARCHITECTURE_DECISIONS.md) | **Authoritative** approved decisions (D1–D8), security implications, Git working-tree report |
| [PRODUCT_VISION.md](file:///home/sunlit24/Desktop/liveproject/docs/PRODUCT_VISION.md) | Vision, personas, positioning, scope boundaries (this document) |
| [PRODUCT_REQUIREMENTS.md](file:///home/sunlit24/Desktop/liveproject/docs/PRODUCT_REQUIREMENTS.md) | Roles, permissions matrix, P0/P1/P2 requirements, dependencies |
| [USER_JOURNEYS.md](file:///home/sunlit24/Desktop/liveproject/docs/USER_JOURNEYS.md) | 17 step-by-step journeys with edge cases and missing steps |
| [INFORMATION_ARCHITECTURE.md](file:///home/sunlit24/Desktop/liveproject/docs/INFORMATION_ARCHITECTURE.md) | Complete route map, navigation, components, API dependencies |
| [FEATURE_SPECIFICATIONS.md](file:///home/sunlit24/Desktop/liveproject/docs/FEATURE_SPECIFICATIONS.md) | Detailed specs for Auth, Meetings, LiveKit, Workspaces, Messaging, Notifications, Recordings, Search, Settings |
| [TECHNICAL_ARCHITECTURE.md](file:///home/sunlit24/Desktop/liveproject/docs/TECHNICAL_ARCHITECTURE.md) | Target frontend/backend/DB/WS/LiveKit/security architecture vs. existing code |
| [UI_UX_DESIGN_DIRECTION.md](file:///home/sunlit24/Desktop/liveproject/docs/UI_UX_DESIGN_DIRECTION.md) | Brand aesthetic, design tokens, typography, components, animation, a11y |
| [IMPLEMENTATION_ROADMAP.md](file:///home/sunlit24/Desktop/liveproject/docs/IMPLEMENTATION_ROADMAP.md) | Phased execution plan connecting blueprint to existing audit findings |
