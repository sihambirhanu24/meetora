# Phase 0 — Real-Time Meeting Infrastructure Report (Socket.IO & LiveKit)

> **Date:** December 19, 2026  
> **Branch:** `feat/phase-0-backend-hardening`  
> **Scope:** PART A — Socket.IO (`MeetingsGateway`, rate limiting, presence, canonical `D3` events, REST `?after=` catch-up); PART B — LiveKit server-side token generation, media/screen-share grants, identity/role separation, and integration tests.  
> **Safety:** Zero LiveKit secrets exposed in code or frontend, zero database mutations, zero commits/pushes made.

---

## 1. Executive Summary

- **Gateway inventory:** `backend/src/meetings/meetings.gateway.ts` (`/meetings` namespace) is the **only** WebSocket gateway in the backend.
- **LiveKit inventory:** `backend/src/meetings/meetings.service.ts` (`getLivekitToken`) is the **only** LiveKit token generation point; grep confirmed **zero** LiveKit API keys/secrets anywhere in `frontend/`.
- **Key improvements shipped:**
  - **Socket.IO:** HttpOnly cookie auth with structured `UNAUTHORIZED` error signal for token-refresh reconnect, per-socket sliding-window rate limiting (`WsRateLimiter`) with disconnect cleanup, multi-tab/reconnection-safe presence (`meetingId -> userId -> Set<socketId>`), canonical `D3` event names + legacy aliases, `clientTempId` echo, cross-meeting spoofing protection, per-event DB membership re-checks, and REST `?after=` catch-up on `GET /api/meetings/:id/messages`.
  - **LiveKit:** Cryptographically signed tokens verified with LiveKit's real `TokenVerifier`, opaque `user.id` identity (never email PII), explicit `canPublishSources` (`camera`, `microphone`, `screen_share`, `screen_share_audio`), strict host-only `roomAdmin` & `roomCreate`, configurable `LIVEKIT_TOKEN_TTL` (default `2h`), `accountStatus` check, `wss://` enforcement in production, and zero secret exposure in responses.

---

## 2. PART A — Socket.IO Architecture & Event Contracts (`D3`)

### 2.1 Layer Separation
- **LiveKit:** Audio, video, screen-share media tracks & participant connectivity.
- **Socket.IO (`/meetings`):** Real-time event delivery (join/leave presence, chat messages, reactions, status updates, screen-share signals).
- **REST + PostgreSQL:** Durable message persistence & reconnection history catch-up (`GET /api/meetings/:id/messages?after=<ISO>` — capped at `take: 200`, validates timestamp).

### 2.2 Authentication, Authorization & Error Handling
1. **Handshake auth:** Extracts `access_token` from `HttpOnly` cookie first (fallback: `handshake.auth.token` / `Authorization: Bearer`). Verifies JWT using `MeetingsModule`'s `JwtModule.registerAsync()` (`ConfigService.getOrThrow('JWT_SECRET')`). Verifies DB user exists and is `ACTIVE` or `UNVERIFIED` (**D5**). On invalid/expired token, emits `{ code: 'UNAUTHORIZED', message: 'Invalid or expired token' }` before disconnecting so the client can call `POST /api/auth/refresh` and reconnect.
2. **Per-event DB authorization:** Every event re-checks active user status, meeting existence, non-`cancelled`/`completed` state, and host / non-`declined` participant membership before acting or broadcasting.
3. **Cross-meeting spoof protection:** `message`, `reaction`, and `status` handlers reject payloads whose `meetingId` does not match `client.meetingId` (`FORBIDDEN`).
4. **Structured error payload:** `{ code, message, event }` where `code ∈ { UNAUTHORIZED, FORBIDDEN, VALIDATION_ERROR, RATE_LIMITED, NOT_FOUND, INTERNAL_ERROR }`.

### 2.3 Canonical Events & Legacy Aliases
| Canonical Event (`D3`) | Legacy Alias | Direction | Validation & Behavior |
|---|---|---|---|
| `meeting:join` | `join-meeting` | C → S | UUID `meetingId`; optional boolean `isMuted`, `isCameraOff`; cleans up previous room if switching |
| `meeting:user-joined` | `participant-joined` | S → C | Emitted **only** on user socket transition `0 → 1` |
| `meeting:leave` | `leave-meeting` | C → S | Updates `leftAt` & broadcasts **only** on `1 → 0` |
| `meeting:user-left` | `participant-left` | S → C | Emitted on full leave or final disconnect |
| `meeting:message:send` | `send-message` | C → S | Trimmed `1..2000` chars; optional `clientTempId` (`<=64` chars); persisted via Prisma |
| `meeting:message:new` | `message-received` | S → C | Broadcasts persisted DB message + echoed `clientTempId` |
| `meeting:reaction:send` | `send-reaction` | C → S | Strict emoji allowlist (`👍 👏 ❤️ 😂 🎉 😮 🔥`); persisted |
| `meeting:reaction:new` | `reaction-received` | S → C | Broadcasts reaction with DB `id` & display name |
| `meeting:status:update` | `update-status` | C → S | Strict boolean allowlist (`isHandRaised`, `isMuted`, `isCameraOff`) — zero `...data` spread |
| `meeting:status:updated` | `status-updated` | S → C | Broadcasts updated fields + `userId` + `timestamp` |
| `screen-share-started` / `stopped` | — | C ↔ S | Re-checks access & rate limit; broadcasts user info |

### 2.4 Per-Socket Rate Limiting (`WsRateLimiter`)
| Bucket | Limit | Window |
|---|---|---|
| `join` | 10 events | 60s |
| `message` | 20 events | 10s |
| `reaction` | 10 events | 5s |
| `status` | 30 events | 10s |
| `screenShare` | 10 events | 10s |

All per-socket buckets are deleted in `handleDisconnect` (`clearPrefix('${client.id}:')`) to prevent unbounded memory growth.

### 2.5 Multi-Tab & Reconnection Presence
- Tracks `activeMeetings: Map<meetingId, Map<userId, Set<socketId>>>`.
- Opening tab #2 does **not** emit a duplicate `meeting:user-joined`.
- Closing tab #1 while tab #2 stays open does **not** write `leftAt` or emit `meeting:user-left`.
- `meeting-state.activeParticipantCount` reports **unique online users** (not raw socket count) plus per-participant `isOnline`.

---

## 3. PART B — LiveKit Server-Side Token & Permissions

| Property | Host | Participant |
|---|---|---|
| `identity` (`sub`) | `user.id` (opaque UUID, never email) | `user.id` (opaque UUID, never email) |
| `name` | Trimmed full name (max 100 chars) | Trimmed full name (max 100 chars) |
| `room` | `meetingId` | `meetingId` |
| `roomJoin` | `true` | `true` |
| `roomCreate` | `true` | `false` |
| `roomAdmin` | `true` | `false` |
| `canPublish` / `canSubscribe` / `canPublishData` | `true` | `true` |
| `canPublishSources` | `camera`, `microphone`, `screen_share`, `screen_share_audio` | `camera`, `microphone`, `screen_share`, `screen_share_audio` |
| `metadata` | `{"role":"host"}` | `{"role":"participant"}` |
| `ttl` | `LIVEKIT_TOKEN_TTL` (default `2h`) | `LIVEKIT_TOKEN_TTL` (default `2h`) |

- **Access restrictions enforced:** Non-participants (`403`), `declined` participants (`403`), `SUSPENDED`/`DISABLED` users (`403`), `cancelled`/`completed` meetings (`400`), missing `LIVEKIT_API_KEY`/`LIVEKIT_API_SECRET`/`LIVEKIT_URL` (`503`), non-`wss://` URL in production (`503`).
- **Response payload:** `{ token, roomName, livekitUrl, role, expiresIn }` (no secrets/API keys returned).

---

## 4. Files Created, Changed & Deleted

### Created
- `backend/src/meetings/ws-rate-limiter.ts`
- `backend/src/meetings/realtime.integration.spec.ts`
- `docs/reports/PHASE_0_REALTIME_REPORT.md` (this report)

### Changed
- `backend/src/meetings/meetings.gateway.ts`
- `backend/src/meetings/meetings.service.ts` (`getMessages` `?after=` catch-up + `getLivekitToken` explicit `TrackSource` grants, `roomCreate`, `accountStatus`, `LIVEKIT_TOKEN_TTL`, prod `wss://` enforcement)
- `backend/src/meetings/meetings.controller.ts` (`@Query('after')` on `GET :id/messages`)
- `backend/src/common/authorization.spec.ts` (updated `MeetingsGateway` mock assertions for structured errors)

### Deleted
- None.

---

## 5. Verification & Build Results

| Check | Result |
|---|---|
| `npx tsc --noEmit` | ✅ **0 errors** |
| `npm run build` (`nest build`) | ✅ **0 errors** |
| `src/auth/auth.service.spec.ts` | ✅ **50 / 50 passed** |
| `src/common/authorization.spec.ts` | ✅ **25 / 25 passed** |
| `src/meetings/realtime.integration.spec.ts` | ✅ **8 / 8 passed** (including real LiveKit `TokenVerifier` signature check + wrong-secret rejection) |
| **Total Backend Suite** | ✅ **3 / 3 suites, 83 / 83 tests passed** |

---

## 6. Known Issues & Next Steps

1. **Frontend client still broken (queued for Frontend Phase 1/2):** `frontend/src/app/meetings/[id]/page.tsx` still parses `document.cookie`, and `frontend/src/hooks/use-meeting-socket.ts` still uses `Cookies.get('access_token')` + wrong `/api/meetings` namespace URL. Both will be replaced cleanly during the frontend redesign to use `apiClient` + `withCredentials: true` + `NEXT_PUBLIC_SOCKET_URL`.
2. **Single-instance in-memory state:** `activeMeetings` and `WsRateLimiter` are in-process (fine for single Render instance in P0/P1; add Redis adapter per **S4** when scaling horizontally).
3. **Host LiveKit moderation endpoints** (mute/remove participant, lock room, end meeting for all) and **LiveKit `WebhookReceiver` / Egress** are scoped for **P1** (`P1-01`, `P1-03`).
4. **Live LiveKit Cloud test:** Integration tests verified real cryptographic signing/verification using `livekit-server-sdk`'s `TokenVerifier` offline; run a live 2-browser WebRTC call once the frontend meeting room is wired in Phase 2.
5. **Remaining Phase 0 backend items:** `EmailService` HTML escaping & SMTP TLS fix, `helmet`, `AllExceptionsFilter` 5xx message redaction, `enableShutdownHooks()`, `GET /api/health`, `UsersService.getPersonalRoom()` alignment, and applying the 4 pending local DB migrations.

---

## 7. Manual Testing Instructions

1. Connect Socket.IO client to `http://localhost:3001/meetings` **with** `withCredentials: true` (after login) → emit `meeting:join` with `{ meetingId }` → confirm `meeting-state` includes `activeParticipantCount` and `isOnline: true`.
2. Open a second browser tab for the same user → confirm `activeParticipantCount` stays `1`; close tab 1 → confirm `leftAt` remains `null`.
3. Send `meeting:message:send` with `{ meetingId, clientTempId: "c1", message: "hello" }` → confirm `meeting:message:new` echoes `clientTempId: "c1"` and row exists in `meeting_messages`.
4. Send 11 `meeting:reaction:send` events within 5s → confirm `error` with `{ code: "RATE_LIMITED" }`.
5. Call `GET /api/meetings/<id>/messages?after=<iso>` → confirm only newer messages return (and invalid date returns `400`).
6. Call `POST /api/meetings/<id>/livekit-token` as host vs participant → verify `role: "host"` (`roomAdmin: true`, `roomCreate: true`) vs `role: "participant"` (`false`), `sub` = `user.id`, and `canPublishSources` contains `camera`, `microphone`, `screen_share`, `screen_share_audio`.

---

*Stopping here and waiting for your approval before continuing Phase 0.*
