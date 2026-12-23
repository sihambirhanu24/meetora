# Meetora — People Discovery & Team Messaging Implementation Report

**Date:** 2026-12-20  
**Branch:** `feat/phase-0-backend-hardening` (uncommitted working tree; **not** pushed or deployed)  
**Outcome:** **Complete & Unit-Verified** (zero new migrations, zero fake users, zero exposed private emails).

---

## 1. Initial Audit Findings

- **Database counts (read-only check):**
  - `users`: **`4`** real registered accounts
  - `workspaces`: **`2`**
  - `workspace_members`: **`2`** (1 member per workspace — zero shared workspaces)
  - `workspace_invitations` (pending): **`4`**
  - `conversations`: **`0`**
- **Root cause of `"No teammates available yet"`:** `MessagesService.searchContacts()` previously filtered exclusively to users sharing a workspace or active conversation with the caller. Because no two accounts shared a workspace yet, the modal returned `[]` even though 3 other real registered users and 4 pending workspace invitations already existed in PostgreSQL.
- **Additional gaps identified:**
  - `MessagesGateway` did not track online user presence (`isOnline`).
  - `MessagesService.createConversation()` enforced workspace membership for `channel` conversations, but not for `group` conversations with a `workspaceId`.
  - `InviteMemberDto` required an unmasked `email`, which would have forced leaking private email addresses of non-teammates in the directory.
  - `NewConversationDialog` had no tabs distinguishing **People**, **Teammates**, **Existing conversations**, and **Pending invitations**, and provided no way to send/accept/decline/cancel/resend workspace invitations.

---

## 2. Architecture & Privacy Safeguards

### Backend (Reusing Existing Models — Zero New Migrations)
- **`backend/src/messages/messages.gateway.ts`**
  - Added multi-tab online presence map (`onlineSockets: Map<string, Set<string>>`), `isUserOnline(userId)`, and `getOnlineUserIds()`.
  - Emits `presence:updated` (`{ userId, isOnline, timestamp }`) only on `0 → 1` and `1 → 0` socket transitions (prevents false offline when closing a second tab).
  - Stored `authPromise` and emitted `auth:ready` after async cookie authentication finishes.
  - Used safe `typeof this.server?.emit === "function"` and `client.connected === false` guards for clean test compatibility.
- **`backend/src/messages/messages.service.ts`**
  - Upgraded `searchContacts(userId, rawQuery, scope)` (`scope`: `'all' | 'teammates' | 'people'`, max 30 results, excludes self and suspended/deleted accounts).
  - **Privacy rule enforced server-side:**
    - Mutual workspace teammates, active DM peers, and exact-email searches receive the full `email`.
    - Other discoverable Meetora users receive a **masked email** (`ca***@example.com`, `emailMasked: true`).
  - Enriches every returned person with:
    - `isOnline` (live from `MessagesGateway`)
    - `relationship` (`'teammate' | 'discoverable'`)
    - `mutualWorkspaces` (`Array<{ id, name }>`)
    - `existingDirectConversationId` (`string | null`)
    - `pendingInvitation` (`{ id, workspaceId, workspaceName, direction: 'sent' | 'received' } | null`)
  - Hardened `createConversation()` so **both** `channel` and `workspaceId`-scoped `group` chats require creator AND all participants to belong to that workspace.
- **`backend/src/messages/messages.controller.ts`**
  - Added optional `@Query('scope')` parameter on `GET /api/messages/users` (sanitized strictly to `'all' | 'teammates' | 'people'`; keeps `30/min` throttle & `JwtAuthGuard`).
- **`backend/src/workspaces/dto/invite-member.dto.ts` & `backend/src/workspaces/workspaces.service.ts`**
  - Added optional `userId` (`@IsUUID()`) to `InviteMemberDto` (`@ValidateIf((o) => !o.userId)` on `email`).
  - Server resolves the target user's email internally when inviting by `userId` — allowing workspace invitations straight from the People directory **without ever exposing private unmasked emails to the browser**.

### Frontend (Midnight Navy Design System — Zero Mock Users)
- **`frontend/src/features/messages/types/index.ts`, `api/messages-api.ts`, `hooks/use-messages.ts`**
  - Expanded `ContactUser` type, added `ContactSearchScope`, and passed optional `scope` param cleanly through React Query keys (`['messages', 'contacts', scope, query]`).
- **`frontend/src/features/workspaces/api/workspaces-api.ts`**
  - Updated `InviteMemberData` to accept optional `userId` or `email`.
- **`frontend/src/hooks/use-messages-socket.ts` & `frontend/src/components/messages/v2/messages-workspace.tsx`**
  - Subscribed to `auth:ready` (re-joins active room if connect raced async auth) and `presence:updated` (invalidates contacts query so online dots update in real time).
- **`frontend/src/components/messages/v2/new-conversation-dialog.tsx`**
  - Complete 4-tab modal clearly distinguishing:
    1. **People** — All discoverable registered Meetora users with search (name/email/role), profile avatar, **live online dot**, masked/full email, mutual workspace badges, inline **Invite to workspace** selector (uses `userId`), and **Message / Open** button.
    2. **Teammates** — Mutual workspace & conversation peers with **Direct Message** and **multi-select Group Chat** builder (optional group name).
    3. **Existing** — Caller's active conversations with last message preview, timestamp, unread count badge, and 1-click open.
    4. **Invitations** — Invite by email form (admin/owner workspaces), **Received pending invitations** with **Accept** / **Decline**, and **Sent pending invitations** with **Resend** / **Cancel**.
  - Includes complete loading, empty (with explicit guidance on how to invite teammates), inline error, and toast success states; responsive on desktop and mobile.

---

## 3. Files Modified

### Backend
- `backend/src/messages/messages.gateway.ts`
- `backend/src/messages/messages.service.ts`
- `backend/src/messages/messages.controller.ts`
- `backend/src/messages/messages.gateway.spec.ts`
- `backend/src/workspaces/dto/invite-member.dto.ts`
- `backend/src/workspaces/workspaces.service.ts`

### Frontend
- `frontend/src/features/messages/types/index.ts`
- `frontend/src/features/messages/api/messages-api.ts`
- `frontend/src/features/messages/hooks/use-messages.ts`
- `frontend/src/features/workspaces/api/workspaces-api.ts`
- `frontend/src/hooks/use-messages-socket.ts`
- `frontend/src/components/messages/v2/messages-workspace.tsx`
- `frontend/src/components/messages/v2/new-conversation-dialog.tsx`

---

## 4. Verification Results

- **Backend `npx tsc --noEmit`:** Passed (`0` errors)
- **Backend `npm run build` (`nest build`):** Passed (Exit `0`)
- **Backend `npx jest --no-cache src/messages/messages.gateway.spec.ts`:** **`1/1` suite passed, `10/10` tests passed** (covering Socket.IO cookie auth, unauthorized room/typing/read blocking, 2-user DM & 3-user group fanout + `clientTempId` echo, typing rate limits, read receipts, sender-only delete, `?after=` catch-up, **multi-tab online presence**, **privacy-safe email masking & teammate enrichment**, and **cross-workspace group blocking**).
- **Frontend `npx tsc --noEmit`:** Passed (`0` errors)
- **No push, no deploy, no migrations, no fake users.**

---

## 5. Two-Account Manual Test Checklist

After restarting your backend terminal (`3001`) and frontend dev server (`3002`):
1. Sign in as **Account A** and open **Messages → New**.
2. Open the **People** tab — confirm real registered accounts appear with masked emails (for non-teammates), live online indicator, and **Invite** / **Message** actions.
3. Click **Invite** on **Account B**, pick a workspace + role, click **Send invite** → confirm toast feedback and pending entry in **Invitations → Sent**.
4. In a second browser/incognito window, sign in as **Account B**, open **Messages → New → Invitations → Received** → click **Accept**.
5. Confirm **Account A** and **Account B** now appear under **Teammates** with mutual workspace badge and full email.
6. Click **Message** on Account B, send messages both ways — confirm real-time delivery, unread counts, and live online dots.
7. With 3+ mutual teammates, toggle **New group chat** under **Teammates**, select 2+ peers, create the group, and confirm real-time group delivery.
