# Phase 1 Design System Report — Meetora ("Calm Precision")

**Date:** 2026-12-19
**Branch:** `feat/phase-0-backend-hardening` (uncommitted working tree)
**Scope:** Foundational design system, light/dark/system theming, typography, accessible UI primitives, Framer Motion primitives, responsive navigation shell, and app-level error/fallback views. Application pages were intentionally **not** rewritten yet.
**References:** `docs/UI_UX_DESIGN_DIRECTION.md`, `docs/INFORMATION_ARCHITECTURE.md`, `docs/PRODUCT_REQUIREMENTS.md`, `docs/TECHNICAL_ARCHITECTURE.md`, `docs/ARCHITECTURE_DECISIONS.md` (`D4`, `D6`, `D7`).

---

## 1. Visual Direction & Token Architecture

Meetora's **Calm Precision** identity replaces the fragmented light-only sky-blue starter configuration with a unified semantic token system defined in `frontend/src/app/globals.css` and mapped in `frontend/tailwind.config.ts` (`darkMode: 'class'`).

- **Brand Anchors:** Midnight navy (`#0F172A` / `#162038`), refined indigo primary (`#4F46E5` light / `#6366F1` dark), muted violet accent (`#7C3AED` light / `#A57DF2` dark), and controlled multi-stop gradients (`--brand-gradient`, `--accent-gradient`, `--surface-glow`).
- **HSL Channel Tokens:** Every surface, border, text, primary, accent, and status token is stored as HSL triplets so Tailwind alpha modifiers (`bg-primary/10`, `ring-ring/40`, `bg-danger-soft/50`) work identically across both themes.
- **Zero Raw Hex Literals in New Components:** Verified via grep — `0` hex literals exist in `frontend/src/components/ui/` or `frontend/src/components/layout/`.
- **Backward Compatibility:** Preserved `primary.50`–`primary.950` as refined indigo inside `tailwind.config.ts` so existing un-redesigned auth pages continue to render cleanly until their dedicated Phase 1 redesign step.
- **Contrast:** Light and dark `--text-primary`, `--text-secondary`, and `--text-muted` tokens were calibrated to exceed WCAG 2.1 AA `4.5:1` contrast against both surface and muted surface backgrounds.

---

## 2. Implemented Capabilities (18 / 18 Requested)

| # | Capability | Implementation |
|---|---|---|
| 1 | Global design tokens | `frontend/src/app/globals.css`, `frontend/tailwind.config.ts` |
| 2 | Light theme | `:root` semantic HSL variables (`color-scheme: light`) |
| 3 | Dark theme | `.dark` semantic HSL overrides (`color-scheme: dark`), hairline-first dark elevation |
| 4 | System theme detection | `next-themes` (`defaultTheme="system"`, `enableSystem`) in `providers.tsx` |
| 5 | Theme persistence | `storageKey="meetora-theme"`, `suppressHydrationWarning` on `<html>`, hydration-safe mounted guard in `ThemeToggle` & `ThemeSelector` |
| 6 | Typography system | `Inter` (`--font-inter`, weights `400/500/600/700`) + `JetBrains Mono` (`--font-jetbrains-mono`, weights `400/500/600`) via `next/font/google`; `.text-display`, `.text-page-title`, `.text-section-title`, `.text-card-title`, `.text-body`, `.text-body-sm`, `.text-caption`, `.text-micro` |
| 7 | Buttons | `src/components/ui/button.tsx` — `primary`, `secondary`, `outline`, `ghost`, `destructive`, `destructive-soft`, `link`, `accent`; sizes `sm`/`md`/`lg`/`icon`/`icon-sm`; width-preserving `isLoading` overlay spinner; `asChild` via Radix Slot |
| 8 | Inputs | `src/components/ui/input.tsx`, `password-input.tsx`, `textarea.tsx`, `label.tsx` — auto `useId()` `htmlFor`/`id`, `aria-invalid`, `aria-describedby`, error icon + `role="alert"`, password show/hide toggle |
| 9 | Selects | `src/components/ui/select.tsx` — Radix Select primitives + `SelectField` labeled form helper with animated popover & keyboard navigation |
| 10 | Dialogs | `src/components/ui/dialog.tsx` — Radix Dialog with Framer Motion overlay/scale transitions, focus trap, Escape close, scroll lock, sizes `sm`–`xl`, plus accessible `ConfirmDialog` |
| 11 | Dropdowns | `src/components/ui/dropdown-menu.tsx` — Radix DropdownMenu with icons, destructive state, checkbox items, submenus, keyboard shortcuts, pop animation |
| 12 | Tooltips | `src/components/ui/tooltip.tsx` — Radix Tooltip + global `TooltipProvider` + `SimpleTooltip` shorthand (used on collapsed sidebar icons) |
| 13 | Toast notifications | `src/components/ui/toaster.tsx` — `sonner` synced to `resolvedTheme` and styled with semantic tokens (bottom-right desktop) |
| 14 | Loading skeletons | `src/components/ui/skeleton.tsx` — GPU-friendly shimmer + `SkeletonText`, `SkeletonAvatar`, `SkeletonCard`, `SkeletonMeetingRow`, `SkeletonPageHeader` |
| 15 | Empty states | `src/components/ui/empty-state.tsx` — icon medallion, headline, concise copy, primary/secondary CTA slots |
| 16 | Error states | `src/components/ui/error-state.tsx` (`ErrorState` & `InlineErrorBanner` with `role="alert"`, retry & safe error code) + `src/app/error.tsx`, `global-error.tsx`, `not-found.tsx` |
| 17 | Responsive navigation | `src/components/layout/` — `SidebarContext` (persisted desktop collapse synchronized with main content padding, fixing the 144px blank gap bug), `AppSidebar` (`248px`/`72px` + `layoutId` active indicator + tooltips), `AppHeader` (`64px` translucent `surface-glass`, dynamic breadcrumbs, `⌘K` search slot, `ThemeToggle`), `MobileNav` (Radix Dialog slide-over drawer at `< lg` containing **all** P0 routes), `PageHeader`, `AppShell` with skip-to-content link |
| 18 | Accessible component states | `:focus-visible` ring tokens, `aria-current="page"`, `aria-invalid`, `aria-describedby`, `aria-busy`, `aria-pressed`, `role="alert"`, `role="radiogroup"`, `sr-only` labels, skip link, color paired with icon/text |

Additional supporting primitives included:
- `src/components/ui/card.tsx` (flat/default/elevated + interactive hover)
- `src/components/ui/badge.tsx` (semantic variants + `AccountStatusBadge`, `MeetingStatusBadge`, `RoleBadge`)
- `src/components/ui/avatar.tsx` (image fallback to deterministic initials + optional presence indicator)
- `src/components/layout/brand-logo.tsx` (refined SVG mark + wordmark)
- `src/lib/utils/cn.ts` (`clsx` + `tailwind-merge`)
- `src/lib/security/url.ts` (`isSafeInternalPath`, `safeInternalPath`, `isSafeExternalUrl`)

---

## 3. Motion System (Framer Motion)

Wrapped globally in `<MotionConfig reducedMotion="user">` inside `frontend/src/app/providers.tsx`, paired with a CSS `@media (prefers-reduced-motion: reduce)` safeguard in `globals.css`.

- **Tokens & Variants (`frontend/src/lib/motion.ts`):** `MOTION_EASE`, `MOTION_DURATION` (`150ms`–`280ms`), `TRANSITION_MICRO`, `TRANSITION_PAGE`, `TRANSITION_MODAL`, `TRANSITION_SPRING`, plus `pageTransitionVariants`, `fadeUpVariants`, `staggerContainerVariants`, `modalOverlayVariants`, `modalContentVariants`, `drawerSlideVariants`, `dropdownVariants`.
- **Reusable Wrappers (`frontend/src/components/ui/motion.tsx`):** `PageTransition`, `FadeIn`, `StaggerGroup`, `StaggerItem`, `HoverLift`.
- **Disciplined Performance:** Animates strictly `transform` and `opacity`; avoids bouncy or decorative animations.

---

## 4. Server vs Client Component Boundaries

`'use client'` was restricted strictly to interactive components using hooks, Radix portals, Framer Motion, or theme/storage APIs:

- **Server-compatible (no `'use client'`):** `button.tsx`, `input.tsx`, `textarea.tsx`, `card.tsx`, `badge.tsx`, `skeleton.tsx`, `empty-state.tsx`, `error-state.tsx`, `brand-logo.tsx`, `navigation-config.ts`, `page-header.tsx`, `not-found.tsx`.
- **Client components:** `avatar.tsx`, `dialog.tsx`, `dropdown-menu.tsx`, `label.tsx`, `motion.tsx`, `password-input.tsx`, `select.tsx`, `theme-toggle.tsx`, `toaster.tsx`, `tooltip.tsx`, `sidebar-context.tsx`, `app-sidebar.tsx`, `app-header.tsx`, `mobile-nav.tsx`, `app-shell.tsx`, `providers.tsx`, `error.tsx`, `global-error.tsx`.

---

## 5. Dependencies Added (`frontend/package.json`)

Aligned with `docs/TECHNICAL_ARCHITECTURE.md` §2 and the Framer Motion requirement (`45 packages added`, zero peer errors):
- `framer-motion@^11.18.2`
- `next-themes@^0.4.6`
- `sonner@^1.7.4`
- `clsx@^2.1.1`
- `tailwind-merge@^3.7.3`
- `class-variance-authority@^0.7.1`
- `@radix-ui/react-dialog@^1.3.6`
- `@radix-ui/react-dropdown-menu@^2.3.1`
- `@radix-ui/react-select@^2.5.1`
- `@radix-ui/react-tooltip@^1.5.1`
- `@radix-ui/react-label@^2.1.21`
- `@radix-ui/react-slot@^1.5.4`

---

## 6. Files Created, Changed, and Deleted

### Created
- `frontend/src/lib/utils/cn.ts`
- `frontend/src/lib/security/url.ts`
- `frontend/src/lib/motion.ts`
- `frontend/src/components/ui/{button,input,password-input,textarea,label,select,dialog,dropdown-menu,tooltip,toaster,skeleton,card,badge,avatar,empty-state,error-state,theme-toggle,motion,index}.tsx/.ts` (19 files)
- `frontend/src/components/layout/{brand-logo,navigation-config,sidebar-context,app-sidebar,app-header,mobile-nav,page-header,app-shell,index}.tsx/.ts` (9 files)
- `frontend/src/app/{error,global-error,not-found}.tsx`
- `docs/reports/PHASE_1_DESIGN_SYSTEM_REPORT.md`

### Modified
- `frontend/package.json` & `frontend/package-lock.json`
- `frontend/tailwind.config.ts`
- `frontend/src/app/globals.css`
- `frontend/src/app/layout.tsx`
- `frontend/src/app/providers.tsx`

### Deleted
- None (legacy backup files in `src/app/meetings/[id]/` and old `src/components/*` modules will be cleaned up during page migrations).

---

## 7. Verification Results

Executed in `/home/sunlit24/Desktop/liveproject/frontend`:

1. `npx tsc --noEmit` — **PASSED** (`0` errors)
2. `npm run build` (`next build`):
   - `next/font/google` (`Inter` & `JetBrains Mono`) — **LOADED**
   - Compilation — **`✓ Compiled successfully`**
   - Linting & type validity — **`✓ Linting and checking validity of types`** (`0` errors)
   - Static generation (`15/15` pages) — **14/15 passed**; **1 pre-existing failure on `/messages`**: `useSearchParams() should be wrapped in a suspense boundary` (tracked under `P0-12`, intentionally untouched in this foundation-only step).
3. Hex literal audit on `src/components/ui/` & `src/components/layout/` — **CLEAN (`0` matches)**.

---

## 8. Known Issues & Next Steps

1. **Pre-existing `/messages` `<Suspense>` build error (`P0-12`):** Must wrap `useSearchParams()` in `<Suspense>` when migrating `/messages`.
2. **Existing npm audit advisories:** `npm install` reported pre-existing vulnerabilities (`18 vulnerabilities`, largely tied to `next@14.1.0` — upgrading to `next@14.2.x` is tracked under `P0-05`).
3. **Frontend–Backend Security Sync (next step before/with auth pages):**
   - Update `frontend/src/lib/api/axios.ts` (and unify `messages-api.ts`) to read `csrf_token` cookie and attach `X-CSRF-Token` on mutating requests (`D2`, `S3`).
   - Remove `document.cookie` / `js-cookie` reads of `HttpOnly` auth cookies in `meetings/[id]/page.tsx` and `use-meeting-socket.ts`.
   - Sync `frontend/src/lib/validation/password.ts` with backend policy.
   - Add `queryClient.clear()` on logout and unrecoverable refresh failure.
4. **Legacy UI Replacement Order:**
   - Route-group shells (`(marketing)`, `(auth)`, `(app)`, `(meeting)`) + `src/middleware.ts`
   - Public Landing Page `/` (`D7`) + `/terms` + `/privacy`
   - Unified Auth screens (`sign-in`, `sign-up`, `verify-email` loop fix, `forgot-password`, `reset-password`)
   - Dashboard (`P0-08`), Meetings (`P0-09`), LiveKit Pre-Join & Room (`P0-10`), Workspaces + `/workspaces/invitations/[token]` (`P0-11`), Messages (`P0-12`), Profile & Settings (`P0-13`, `D5`, `D6`, `D8`).

---

## 9. Manual Testing Instructions

1. Once routes adopt `AppShell` (or in a temporary local import), verify `ThemeToggle` switches **Light → Dark → System** and persists across full page reload via `localStorage['meetora-theme']` with zero hydration warnings.
2. Verify keyboard focus visibility (`Tab` across buttons, inputs, selects, dropdowns, dialogs, and mobile drawer trigger) and `Escape` closing for `Dialog`, `Select`, `DropdownMenu`, and `MobileNav`.
3. Verify OS **Reduce Motion** preference disables non-essential slide/scale animations and skeleton shimmer.
4. Confirm `Sidebar` collapse toggle (`248px` ↔ `72px`) smoothly shifts `<main>` left padding with no gap and shows tooltips on collapsed icons.
5. Visit a non-existent route (e.g., `/this-route-does-not-exist`) in dev mode (`npm run dev`) to preview the redesigned `not-found.tsx` (`EmptyState` + `BrandLogo` + `Button`).

---

**Stopped after Phase 1 Design System Report — awaiting approval before migrating route groups, syncing API/CSRF client, and redesigning pages.**
