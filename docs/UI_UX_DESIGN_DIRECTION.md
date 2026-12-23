# Meetora — UI/UX Design Direction

> **Document Status:** Planning Blueprint (v1.0) — December 19, 2026  
> **Goal:** Replace the fragmented, hex-hardcoded current UI with an original, cohesive, premium, accessible SaaS design system built on Tailwind CSS variables and Radix primitives.

---

## 1. Design Philosophy

**Aesthetic: "Calm Precision"** — Executive clarity meets modern creative-tech warmth.
- Confident **deep midnight navy** structural anchors balanced with crisp neutral surfaces.
- Refined **indigo-violet → cobalt** accents used sparingly for primary intent, active states, and live presence—never garish or noisy.
- Generous whitespace, sharp typographic hierarchy, hairline borders over heavy drop shadows, and purposeful micro-interactions.
- **Original identity:** Build on the strongest qualities already hinted at in Meetora's `/auth/sign-in` split screen while elevating every surface into a unified system. Do not clone Zoom, Slack, Teams, or Linear layouts.

### Non-Negotiable Principles
1. **Zero fake UI:** No hardcoded storage bars, fake session cards, fake device readiness checks, or non-functional toggles.
2. **One visual language everywhere:** Auth, Marketing, Dashboard, Workspaces, Meetings, Messages, and Settings share the exact same tokens, spacing scale, typography, and component primitives.
3. **Distraction-free meetings:** The LiveKit room shifts cleanly into a calm dark studio canvas so human faces and shared screens always take priority.
4. **Mobile-first integrity:** Every page is genuinely usable at `375px` width with zero clipping, overlap, or hidden essential actions.
5. **Accessible by default:** WCAG 2.1 AA contrast, full keyboard navigation, visible focus rings, proper ARIA semantics, and `prefers-reduced-motion`.

---

## 2. Color System & Design Tokens (CSS Variables)

All colors defined as semantic HSL/RGB CSS variables in `globals.css` and mapped in `tailwind.config.ts` (`darkMode: 'class'`). Zero raw hex literals inside component files.

### 2.1 Brand & Accent Tokens

| Token | Value (Reference) | Usage |
|---|---|---|
| `--brand-navy` | `#0F172A` (Midnight Navy) | Auth brand panel, dark surfaces, high-contrast headers |
| `--brand-navy-elevated` | `#162038` | Elevated dark cards, meeting toolbar surface |
| `--primary` | `#4F46E5` (Refined Indigo) | Primary buttons, active links, focus rings |
| `--primary-hover` | `#4338CA` | Primary hover state |
| `--accent` | `#7C3AED` (Muted Violet) | Subtle brand gradients, live highlights, secondary badges |
| `--accent-soft` | `#EEF2FF` (Light) / `#1E1B4B` (Dark) | Active sidebar pill, selected items, subtle tinted cards |
| **Brand Gradient** | `linear-gradient(135deg, #0F172A 0%, #1E2952 55%, #3730A3 100%)` | Auth hero panel, subtle landing accents, personal room banner |

### 2.2 Semantic Surfaces & Text (Light / Dark)

| Token | Light Mode | Dark Mode | Usage |
|---|---|---|---|
| `--bg-canvas` | `#F8FAFC` | `#090D16` | Page background canvas |
| `--bg-surface` | `#FFFFFF` | `#0F172A` | Cards, panels, modals, header |
| `--bg-surface-muted` | `#F1F5F9` | `#162038` | Inputs, secondary containers, table headers |
| `--border-subtle` | `#E2E8F0` | `#1E293B` | Hairline dividers, card borders |
| `--border-strong` | `#CBD5E1` | `#334155` | Input hover, focused dividers |
| `--text-primary` | `#0F172A` | `#F8FAFC` | Headings, body copy |
| `--text-secondary` | `#475569` | `#94A3B8` | Descriptions, metadata, secondary labels |
| `--text-muted` | `#64748B` | `#64748B` | Placeholders, timestamps (ensure >= 4.5:1 on surfaces) |

### 2.3 Status Colors

| Status | Color | Soft Background (Light / Dark) | Usage |
|---|---|---|---|
| **Success / Active / Ready** | `#10B981` (Emerald) | `#ECFDF5` / `#064E3B` | Verified, active account, mic/cam ready, connected |
| **Live / Recording** | `#EF4444` (Crimson) | `#FEF2F2` / `#450A0A` | Live badge, recording dot, destructive actions, errors |
| **Warning / Pending / Tentative** | `#F59E0B` (Amber) | `#FFFBEB` / `#451A03` | Unverified email, pending invites, poor network |
| **Info / Scheduled** | `#3B82F6` (Blue) | `#EFF6FF` / `#172554` | Upcoming meetings, system notices, tips |

---

## 3. Typography

- **Primary Sans:** **`Inter`** loaded cleanly via `next/font/google` (re-enabled in root `layout.tsx`, weights `400`, `500`, `600`, `700`, `variable: '--font-inter'`).
- **Monospace:** **`JetBrains Mono`** (or `font-mono` fallback) strictly for room codes, invite slugs, and timestamps inside meeting timers (`tabular-nums`).

| Role | Size / Line-Height | Weight | Tracking | Usage |
|---|---|---|---|---|
| **Display / Hero** | `40–48px / 1.1` | 700 | `-0.03em` | Marketing landing hero, auth panel headline |
| **Page Title (H1)** | `24–28px / 1.25` | 600–700 | `-0.02em` | Top of Dashboard, Meetings, Workspaces, Settings |
| **Section Heading (H2)** | `18px / 1.35` | 600 | `-0.015em` | Panel titles, modal titles |
| **Card Title (H3)** | `15–16px / 1.4` | 600 | `-0.01em` | Meeting cards, workspace cards |
| **Body** | `14px / 1.55` | 400 | `0` | Primary UI copy, messages, form labels |
| **Caption / Meta** | `12–13px / 1.4` | 400–500 | `0` | Timestamps, role badges, helper text |
| **Micro / Badge** | `11px / 1.2` | 600 | `+0.02em` | Status pills, counters, keyboard hints (`⌘K`) |

*Use `tabular-nums` on timers, clocks, counts, and stat cards so numbers never jitter when updating.*

---

## 4. Spacing, Layout Grid, Radii & Elevation

- **Spacing Scale:** Strict 4px/8px grid (`4, 8, 12, 16, 20, 24, 32, 40, 48, 64px`).
- **App Shell Dimensions:**
  - Sidebar: `248px` expanded / `72px` collapsed (icon + tooltip) — synced via `SidebarContext`.
  - Top Header: `64px` fixed height (`backdrop-blur-md` translucent surface with subtle bottom border).
  - Main Content Container: `max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6`.
  - Messages Split View: Full-height pane (`h-[calc(100vh-4rem)]`), `320px` conversation rail + fluid thread view; master-detail toggle on `< md`.
- **Border Radii:**
  - Badges / Chips: `rounded-full`
  - Inputs / Buttons / Nav Items: `rounded-lg` (`8px`)
  - Cards / Panels / Dropdowns: `rounded-xl` (`12px`)
  - Modals / Large Hero Panels / Video Tiles: `rounded-2xl` (`16px`)
- **Elevation (Hairline-First):**
  - Default cards: `border border-subtle` + subtle `shadow-xs` (`0 1px 2px rgba(15,23,42,0.04)`).
  - Hoverable cards: `border-strong` + soft lift (`shadow-md`).
  - Popovers / Dropdowns / Command Palette: `shadow-lg` + crisp `1px` border.
  - Modals: `shadow-2xl` + `bg-black/50 backdrop-blur-sm` scrim.

---

## 5. Core Component Patterns & UI Library

Standardize in `frontend/src/components/ui/` (Radix + Tailwind + CVA):

- **Buttons:** `primary` (indigo fill), `secondary` (surface + border), `ghost` (minimal), `destructive` (crimson), `link`, `icon` (square, required `aria-label`). Loading state with inline spinner preserving button width.
- **Inputs & Forms:** Consistent `40px` height, explicit `<Label htmlFor>`, inline helper text, crisp field-level error message (red border + icon + text), clear focus ring (`ring-2 ring-primary/30`).
- **Dialogs & Confirmations:** Radix Dialog with focus trap, Escape close, backdrop close, scroll lock, `aria-labelledby`/`aria-describedby`. Dedicated `<ConfirmDialog>` replaces all `confirm()`/`prompt()`.
- **Toasts (`sonner`):** Bottom-right (desktop) / top-center (mobile), semantic icons, undo actions where relevant, replaces all `alert()` and uncleaned `setTimeout` banners.
- **Skeleton Loaders:** Shape-matched pulsing skeletons for Dashboard cards, Meeting rows, Workspace grid, Message thread, and Profile form (no generic blank spinners on data pages).
- **Empty States:** Clean icon medallion + clear headline + 1-line explanation + single primary CTA (e.g., *"No upcoming meetings — Schedule your first call"*).
- **Status Badges:** Reusable `<AccountStatusBadge>`, `<MeetingStatusBadge>`, `<RoleBadge>` mapped strictly from shared enums.
- **Command Palette (`Cmd+K`):** Keyboard-navigable search dialog across Meetings, Workspaces, People, and quick actions (e.g., "Start Instant Meeting", "New Workspace", "Toggle Theme").

---

## 6. Key Page Experience Concepts

### 6.1 Public Landing (`/`) — *P0 (`D7`)*
- Crisp sticky top nav (`Meetora`, Features, Security, Theme Toggle, Sign In `/auth/sign-in`, Get Started `/auth/sign-up`; switches right CTAs to **Go to Dashboard** when authenticated).
- Focused Hero with subtle navy-to-indigo gradient mesh, crisp value proposition, primary/secondary CTAs, and realistic product preview frame.
- 3–4 clean capability bento cards (Unified Workspaces, Crystal-Clear Meetings, Persistent Messaging, Security First).
- Security & trust strip (HTTP-only sessions, RBAC, Active Session Control, Encrypted Media).
- Minimal footer with real `/terms` and `/privacy` links and full responsive parity (`375px` → `1536px+`) across Light & Dark themes (`D6`).

### 6.2 Auth Experience (`(auth)`)
- Desktop: 50/50 split — Left: deep midnight navy gradient panel with calm geometric motif, Meetora wordmark, concise value prop, and trust badges. Right: clean centered form with generous breathing room.
- Mobile: Compact brand header above clean full-width form.
- All 5 auth pages (`sign-in`, `sign-up`, `verify-email`, `forgot-password`, `reset-password`) use the exact same shell.

### 6.3 Dashboard (`/dashboard`)
- Compact greeting header + 3 high-signal Quick Action buttons (`Start Instant`, `Schedule`, `New Workspace`).
- 3–4 real KPI summary cards (Today's Meetings, Upcoming, Pending Invites, Workspaces) with `tabular-nums`.
- 2-column main grid:
  - Left (wider): **Upcoming Meetings** timeline with one-click Join & RSVP + **Recent Activity**.
  - Right: **Personal Room Card** (copy link, open room) + **Quick Workspace Card** + **Real Device Readiness** compact widget (opens real `getUserMedia` test on click).

### 6.4 Pre-Join Lobby & Meeting Room (`/meetings/[id]` & `/join/[token]`)
- **Studio Dark Theme** regardless of app theme (`#090D16` canvas, `#162038` floating controls).
- **Pre-Join Lobby:** Centered 16:9 live camera preview (with avatar fallback when cam off), floating pill mic/cam toggles inside preview, live audio ring indicator, compact right panel with meeting title/time, device selectors, and prominent **Join Meeting** button.
- **Active Room:**
  - Adaptive grid (`1`, `2`, `4`, `6+` tiles) or Speaker Spotlight layout with crisp rounded-2xl tiles, subtle speaking glow border (`#4F46E5`), name/mute/hand-raise overlay pill.
  - Bottom floating pill toolbar (`backdrop-blur-md`): Mic, Camera, Screen Share, Reactions/Raise Hand, Chat, Participants, More/Invite, Leave/End (crimson).
  - Slide-over right drawer for **Chat**, **Participants**, or **Waiting Room (P1)** — never crushes video awkwardly on desktop; bottom sheet / overlay on mobile.

### 6.5 Workspaces, Messages & Settings
- **Workspaces:** Clean 3-column card grid with initials/accent avatar, role badge, member count, quick actions; tabbed detail view (`Overview`, `Members`, `Meetings`, `Invitations`, `Channels [P1]`).
- **Messages:** Airy Slack/Linear-calm split view — crisp avatar stacks, grouped consecutive sender messages, date separators, subtle hover actions, clean rounded composer.
- **Settings:** Vertical tab rail (desktop) / scrollable pills (mobile) with clear cards: **Theme (`Light / Dark / System`, `D6`)**, Email verification banner/resend (`D5`), **Connect / Unlink Google (`D8`)**, real Active Sessions table with device/browser icons & instant revoke, and clean Danger Zone card.
- **Zero theme-specific duplicate components (`D6`):** Every component reads solely from semantic CSS variables (`bg-surface`, `text-primary`, `border-subtle`); `next-themes` applies `.dark` to `<html>` with system default and persistence. Meeting room roots scope `.dark` for studio contrast.

---

## 7. Motion & Animation Principles

- **Purposeful & subtle:** Motion clarifies spatial state (drawer slides, modal fades, active tab pills, floating reactions) — never decorative clutter.
- **Timing Tokens:**
  - Micro-interactions (hover, toggle, focus): `150ms cubic-bezier(0.16, 1, 0.3, 1)`
  - Drawers / Modals / Popovers: `200–250ms ease-out`
  - Page/content fade-in: `180ms ease-out` (subtle `translateY(4px) → 0`)
  - Floating meeting reactions: `1.8s ease-out` rise + fade
- **Performance:** Animate only `transform` and `opacity`.
- **Accessibility:** Wrap global transitions in `motion-safe:` / `@media (prefers-reduced-motion: reduce)` disabling non-essential movement.

---

## 8. Accessibility Checklist (Mandatory for Every Page/Component)

- Proper landmarks (`<header>`, `<nav>`, `<main>`, `<aside>`, `<footer>`).
- Single `<h1>` per page; logical heading hierarchy.
- Every icon-only button has descriptive `aria-label`; toggles use `aria-expanded` / `role="switch"` / `aria-checked`.
- Every form control has `<label htmlFor>` + `id` + `aria-invalid` + `aria-describedby` pointing to error text.
- Keyboard-only walkthrough passes for login, creating a meeting, inviting a member, sending a message, revoking a session, and controlling the meeting room.
- Color is never the sole indicator of status (pair with icon or text label).
- Minimum contrast `4.5:1` for body text, `3:1` for large text & UI borders in **both** light and dark themes.
