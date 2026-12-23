# Meetora Performance Audit - Phase 0

**Audit date:** 2026-12-22
**Scope:** Next.js frontend, NestJS backend, Prisma/PostgreSQL patterns, Socket.IO, LiveKit, build output, and local runtime
**Status:** Audit complete - no source code modified

## Measurement Summary

Measurements below are local observations and do not represent deployed production hardware.

| Check | Result |
|---|---|
| Frontend route count | 22 page routes |
| Frontend source | 33,320 lines in the largest measured `components/features/hooks/app` file set |
| Existing Next.js dev-server memory | About 1.54 GB RSS after route warm-up |
| Existing Next.js `.next` directory | 323 MB |
| Existing frontend `node_modules` | 495 MB |
| Cold dashboard route, dev mode | 23.862 s, 13,687 bytes |
| Warm dashboard route, dev mode | 0.198 s, 13,687 bytes |
| Cold messages route, dev mode | 23.873 s, 14,298 bytes |
| Warm messages route, dev mode | 0.125 s, 14,298 bytes |
| Cold settings route, dev mode | 27.120 s, 13,679 bytes |
| Warm settings route, dev mode | 0.154 s, 13,679 bytes |
| Frontend TypeScript check | 24.77 s, 510 MB max RSS |
| Frontend production build | Failed because Google Fonts was unreachable; build time 52.07 s before font failure |
| Backend production build | 53.67 s, 580 MB max RSS |
| Backend unit tests | 126 tests passed across 7 suites in 31.929 s |
| Backend health endpoint | HTTP 200 in 122 ms |
| Backend CSRF endpoint | HTTP 200 in 55 ms |
| Backend database health | `database: connected` |
| Existing backend uptime at audit | 2,901 s |

Browser Web Vitals could not be measured without a browser session. LCP, INP, CLS, FCP, and TBT are therefore not claimed.

## Top 5 Bottlenecks

1. **Conversation listing performs a database count per conversation**
2. **Meeting and workspace APIs over-fetch nested relations**
3. **The meeting room rerenders at 1-second intervals and maintains a very large client component**
4. **Socket namespaces are instantiated independently by multiple component instances**
5. **Route-level development compilation and very large frontend modules are costly**

## Audit Findings

## CRITICAL

### CR-01: Conversation unread counts use an N+1 query pattern

- **Exact file:** `backend/src/messages/messages.service.ts:423-479`
- **Root cause:** `getUserConversations` loads conversations with one query, then calls `prisma.message.count` once for every conversation inside `Promise.all`.
- **Performance impact:** 1 conversation query plus N unread-count queries. This scales linearly with every conversation and can also increase database round trips and latency.
- **Recommended solution:** Compute counts in the database using a single grouped query or a SQL/Prisma aggregate, or add a denormalized unread count maintained transactionally. Preserve cursor and read-state behavior.
- **Risk of fixing:** Medium. Read semantics must remain correct across concurrent sends and `lastReadAt` updates.

### CR-02: Meeting-room duration timer forces an entire 1,029-line component to rerender every second

- **Exact file:** `frontend/src/components/meetings/room/live-meeting-room.tsx:151-159`
- **Root cause:** `setDurationSeconds(...)` runs every second in the root meeting-room component.
- **Performance impact:** One full React render for the meeting-room tree each second, even when the elapsed-duration display is the only changed value.
- **Recommended solution:** Isolate elapsed time in a small memoized display component or update the existing timer only in the component that renders it. Clean up the interval on unmount.
- **Risk of fixing:** Low if only the duration state is moved.

### CR-03: The active meeting room is a 1,029-line LiveKit client component

- **Exact files:**
  - `frontend/src/components/meetings/room/live-meeting-room.tsx`
  - `frontend/src/app/meetings/[id]/page.tsx`
- **Root cause:** Participant, media, chat, socket, permissions, screen sharing, dialogs, timers, and exit logic are combined in one large component.
- **Performance impact:** Increased rerender cost, slower reconciliation, larger route maintenance surface, and more difficult media-state isolation.
- **Recommended solution:** Split media grid, participant rail, chat drawer, controls, and status hooks into focused components. Preserve LiveKit dynamic route loading and code splitting.
- **Risk of fixing:** High if media lifecycle ownership is changed incorrectly. Use separate, tested hooks and preserve room/device cleanup.

## HIGH

### HI-01: Meeting list endpoints load every participant and nested user

- **Exact files:**
  - `backend/src/meetings/meetings.service.ts:180-315`
  - `backend/src/meetings/meetings.service.ts:318-385`
- **Root cause:** `findAll`, `findUpcoming`, `findPendingInvites`, and `findPrevious` include complete participant lists and nested user records.
- **Performance impact:** Large API responses and expensive relation hydration for list views that need only a subset of participants.
- **Recommended solution:** Use `select`, add a bounded participant preview or participant count, and paginate list results. The detail endpoint can continue to return full participant data.
- **Risk of fixing:** Medium. Frontend fields and participant avatars must be preserved.

### HI-02: Workspace list/detail activity responses over-fetch nested records

- **Exact files:**
  - `backend/src/workspaces/workspaces.service.ts:82-145`
  - `backend/src/workspaces/workspaces.service.ts:887-925`
- **Root cause:** Workspace queries return nested members, owners, counts, invitations, and activity records; activity queries also combine multiple lists.
- **Performance impact:** Response size grows with workspace membership and historical activity.
- **Recommended solution:** Split list, detail, member, invitation, and activity endpoints or use field projections. Paginate members and activity.
- **Risk of fixing:** Medium. API response shapes used by current workspace pages must be retained or migrated consistently.

### HI-03: Notification socket can be opened by the shell and notifications page simultaneously

- **Exact files:**
  - `frontend/src/features/notifications/components/NotificationBell.tsx`
  - `frontend/src/features/notifications/hooks/use-notifications.ts:15-20`
  - `frontend/src/app/notifications/page.tsx:64`
- **Root cause:** `NotificationBell` calls `useNotifications(false)`, which enables a notification socket by default, and the notifications page calls `useNotifications(false)` again, also enabling a socket.
- **Performance impact:** Duplicate namespace connections/listeners in the notifications route and duplicate cache invalidations.
- **Recommended solution:** Establish one app-level notification socket provider or make page/bell hooks explicitly `enableSocket` false except for a single owner.
- **Risk of fixing:** Low if invalidation keys remain unchanged.

### HI-04: Messages socket is connected whenever the premium workspace is enabled

- **Exact files:**
  - `frontend/src/hooks/use-messages-socket.ts:55-140`
  - `frontend/src/components/messages/v3/premium-messages-workspace.tsx:222-297`
- **Root cause:** Each active premium workspace instance opens and subscribes to its namespace, with reconnection and room join/listener lifecycle managed inside the component hook.
- **Performance impact:** A reconnection can trigger cache invalidation and conversation/message updates; duplicate tab mounts or legacy workspace mounts can create extra listeners.
- **Recommended solution:** Centralize socket ownership in a provider or keep one stable hook instance per application route. Add explicit listener and room cleanup tests.
- **Risk of fixing:** Medium if StrictMode or route transitions produce extra room joins.

### HI-05: Meeting socket state callbacks are recreated and trigger component rerenders

- **Exact file:** `frontend/src/components/meetings/room/live-meeting-room.tsx:220-355`
- **Root cause:** Inline callbacks passed to `useMeetingSocket` update several separate React states (`participantStatuses`, `messages`, `reactions`, `permissions`) on one event.
- **Performance impact:** Participant join/message/reaction events can cause multiple reconciliations and broad meeting-room renders.
- **Recommended solution:** Stabilize callbacks with `useCallback`, batch independent state updates where appropriate, and isolate chat/participant subtrees.
- **Risk of fixing:** Medium. Event ordering and optimistic reconciliation must remain correct.

### HI-06: Backend reminder processing is a fixed 5-minute global interval

- **Exact file:** `backend/src/notifications/notifications.service.ts:30-51`
- **Root cause:** Each application instance starts an interval and repeatedly scans meetings for upcoming reminders.
- **Performance impact:** Multiple replicas can duplicate reminder work, database load grows with meeting count, and the interval creates future scaling pressure.
- **Recommended solution:** Add a scheduled job abstraction/queue or database-level due-time index and distributed locking where deployment replicas are introduced.
- **Risk of fixing:** High. Reminder delivery, idempotency, and replica coordination must be tested.

## MEDIUM

### ME-01: Settings route dynamically loads large panels but some oversized panels remain monolithic

- **Exact files:**
  - `frontend/src/app/settings/page.tsx:20-62`
  - `frontend/src/components/settings/v2/security-settings-panel.tsx` (836 lines)
  - `frontend/src/components/settings/v2/workspace-settings-panel.tsx` (1,041 lines)
- **Root cause:** Dynamic loading handles route bundle separation, but the workspace and security panels are large stateful client components.
- **Performance impact:** Higher memory use and slower tab interactions, especially on lower-end devices.
- **Recommended solution:** Split workspace members, invitations, transfer, security methods, and session list into isolated panels.
- **Risk of fixing:** Medium. State and mutation invalidation must stay synchronized.

### ME-02: Premium messages workspace is 1,293 lines

- **Exact file:** `frontend/src/components/messages/v3/premium-messages-workspace.tsx`
- **Root cause:** Conversation sidebar, message stream, composer, replies, forwards, pickers, socket state, optimistic sending, mobile layout, and filters are in one client component.
- **Performance impact:** Text typing, filter changes, and socket events can rerender the entire conversation page.
- **Recommended solution:** Split into sidebar, header, message list, composer, typing, and picker components with stable callbacks. Memoize only measured expensive subtrees.
- **Risk of fixing:** Medium. Socket reconciliation and optimistic message IDs are sensitive.

### ME-03: First route compilation in development mode is very slow

- **Exact observations:** Cold dashboard 23.862 s, cold messages 23.873 s, cold settings 27.120 s.
- **Root cause:** Next.js development route compilation, with large route trees and 495 MB of dependencies. This is a development-first measurement, not a production server baseline.
- **Performance impact:** Slow developer and repeated navigation experience in development.
- **Recommended solution:** Keep route code splitting, lazy-load LiveKit and oversized dialogs/panels, and test the production bundle after resolving external font fetching.
- **Risk of fixing:** Medium. Incorrectly splitting auth or security-sensitive routes can cause loading regressions.

### ME-04: Next.js production build depends on Google Fonts network access

- **Exact file:** `frontend/src/app/layout.tsx`
- **Root cause:** `next/font/google` fetches Inter and JetBrains Mono during build.
- **Performance impact:** Production build fails in the audited network environment and adds a build-time external dependency.
- **Recommended solution:** Verify whether the local font setup already exists; otherwise self-host fonts or use system font stacks. Do not remove typography without design approval.
- **Risk of fixing:** Low to medium. Font metrics and layout shift must be reviewed.

### ME-05: React Query uses a single 60-second default stale time

- **Exact file:** `frontend/src/app/providers.tsx:12-30`
- **Root cause:** A global default stale time is applied to all queries without domain-specific policy.
- **Performance impact:** Security-sensitive or rapidly changing data can refetch too slowly or cache too aggressively, while static data can refetch unnecessarily.
- **Recommended solution:** Define query policies per feature: short-lived auth/meeting/billing data, medium-lived workspaces, and longer-lived static configuration.
- **Risk of fixing:** Medium. Auth, authorization, and payment status must never be aggressively cached.

### ME-06: Message history response is reverse/paginate-efficient but conversation unread state is not

- **Exact file:** `backend/src/messages/messages.service.ts:915-984`
- **Root cause:** Message history is cursor-paginated and bounded, but conversation loading performs separate counts.
- **Performance impact:** A list with multiple conversations combines a well-bounded message query with N unread queries.
- **Recommended solution:** Replace unread counts with grouped query/denormalized state.
- **Risk of fixing:** Medium. Duplicate sends and reconnect reconciliation must remain stable.

### ME-07: The meeting list endpoints have fixed limits without cursor pagination

- **Exact files:**
  - `backend/src/meetings/meetings.service.ts:180-385`
- **Root cause:** `take: 100/200` limits data but uses no cursor and can exclude or change large datasets over time.
- **Performance impact:** Large list scans and unpredictable result boundaries.
- **Recommended solution:** Add cursor pagination and stable sort keys for meeting lists.
- **Risk of fixing:** Medium. Existing frontend list assumptions need migration.

### ME-08: Notification and workspace activity histories are not cursor-paginated

- **Exact files:**
  - `backend/src/notifications/notifications.service.ts:187-205`
  - `backend/src/workspaces/workspaces.service.ts:887-925`
- **Root cause:** Notification and activity methods may fetch unbounded or fixed-size history depending on the current query.
- **Performance impact:** Response and render cost grow as data accumulates.
- **Recommended solution:** Cursor paginate notifications/activity and virtualize only genuinely large notification lists.
- **Risk of fixing:** Medium. Existing read/delete mutation behavior must remain correct.

### ME-09: Missing composite indexes for frequent query shapes

- **Exact file:** `backend/prisma/schema.prisma`
- **Root cause:** Existing indexes cover individual fields, but several frequent filters combine fields.
- **Measured or code-evidenced query patterns include:**
  - unread messages: `conversationId + isDeleted + createdAt + senderId`
  - conversation membership: `conversationId + userId + leftAt`
  - notification unread: `userId + isRead + createdAt`
  - meeting participant invitation: `userId + status + createdAt`
  - meeting upcoming: `hostId/participant relation + startTime + status`
- **Performance impact:** Potential table/heap scans as tables grow. Database cardinality and `EXPLAIN ANALYZE` were not available in the audit environment.
- **Recommended solution:** Measure query plans first, then add only validated composite indexes and confirm migration impact.
- **Risk of fixing:** Medium. Index maintenance cost and migration lock risk must be reviewed.

### ME-10: Logging interceptor writes a log for every HTTP response

- **Exact file:** `backend/src/common/interceptors/logging.interceptor.ts`
- **Root cause:** Every HTTP request creates timing and logger work even for successful health/read operations.
- **Performance impact:** Usually low, but log volume and I/O can become significant at high request volume.
- **Recommended solution:** Add log sampling for health checks and high-volume endpoints; preserve low-rate operational logging.
- **Risk of fixing:** Low. Avoid removing security or error logs.

## LOW

### LO-01: Legacy and v2 messaging components remain alongside the premium v3 workspace

- **Exact paths:**
  - `frontend/src/components/messages/v2/`
  - `frontend/src/components/messages/`
  - `frontend/src/components/messages/v3/`
- **Root cause:** Multiple messaging implementations are retained in the frontend source tree.
- **Performance impact:** Potential route bundle/import confusion and maintenance overhead. Most legacy components are not necessarily imported by the active route.
- **Recommended solution:** Verify transitive imports, then remove or archive unreferenced legacy implementations after behavior verification.
- **Risk of fixing:** Medium if legacy routes or backups are still used.

### LO-02: Multiple timers exist for UI copy feedback, cooldowns, and typing

- **Exact files:** The frontend contains timers in auth, meeting, settings, workspace, and message components.
- **Root cause:** Local timers are duplicated across independent components.
- **Performance impact:** Low per timer, but uncleaned timers can hold component closures or update unmounted components.
- **Recommended solution:** Audit cleanup in each `useEffect` and convert repeated UI feedback where a shared hook is justified.
- **Risk of fixing:** Low.

### LO-03: Frontend dependency footprint is large

- **Exact file:** `frontend/package.json`
- **Root cause:** LiveKit, Framer Motion, React Query, Radix components, date-fns, and a broad UI stack are all present.
- **Performance impact:** Package install, cold build, and route bundles may remain heavy. The exact package bundle impact was not measured because the production build could not complete.
- **Recommended solution:** Use route-level analysis and Next bundle analysis before removing dependencies. Keep packages required for real functionality.
- **Risk of fixing:** Medium. Removing a package used by hidden routes or legacy components can break builds.

## Backend Query Audit

### Confirmed N+1/High-Fanout Patterns

- Unread counts per conversation.
- Meeting participant and nested user loading on list endpoints.
- Workspace activity loaded by multiple separate relation queries.
- `Promise.all` in workspace and message methods can cause concurrent database load but does not eliminate round trips.

### Confirmed Positive Patterns

- Message history uses bounded `take: limit` and cursor filtering.
- Conversation history is descending for recent messages and reversed for chronological response.
- Auth, CSRF, and account checks are centralized in guards/strategies.
- The backend has graceful shutdown hooks.
- The backend health endpoint returned database connectivity successfully.
- Production build completed successfully.
- 126 backend unit tests passed.

### Missing Runtime Measurements

The audit could not safely produce authenticated p50/p95/p99 API timings because no valid test account token was used. It also could not run PostgreSQL `EXPLAIN ANALYZE` without database-specific credentials and a representative record set.

No sensitive credentials or user data were read or modified.

## Database Audit

### Existing Indexes

The schema has individual indexes for:

- meeting host, start time, status
- meeting participants by meeting/user
- workspace owner/member/workspace
- conversation workspace/creator/type/last message time
- conversation participant by user/conversation
- message conversation/sender/parent/created time
- notification user/read/created/type

### Recommended Validation-Driven Additions

Do not add indexes from this audit without `EXPLAIN ANALYZE` and representative data:

- message unread composite: `conversationId`, `isDeleted`, `createdAt`, `senderId`
- conversation membership composite: `conversationId`, `userId`, `leftAt`
- notification inbox composite: `userId`, `isRead`, `createdAt`
- meeting invitations composite: `userId`, `status`, `createdAt`
- meeting host/status/time composite: `hostId`, `status`, `startTime`

These are candidate indexes for measured query plans, not an applied migration.

## Real-Time Audit

### Socket.IO

- Three namespace hooks exist: meetings, messages, and notifications.
- Meeting socket creation is delayed by a 0 ms timer to protect React 18 StrictMode from a wasted handshake.
- Meeting socket cleanup disconnects and emits leave only if the room was joined.
- Messages socket joins/leaves active conversation rooms and reconnects with history cursor synchronization.
- Notifications socket invalidates React Query cache on each event.
- The notifications shell and page can open duplicate notification listeners.
- The meeting room is the largest real-time client and has a 1-second duration timer plus media/socket/chat state.

### LiveKit

- Meeting room LiveKit bundle is already dynamically imported after pre-join.
- The room route requests a LiveKit token only after pre-join configuration.
- Personal-room joining and meeting metadata are separate requests.
- The 1,029-line LiveKit component combines media and UI state and is the largest meeting-room rendering risk.
- Camera, microphone, screen sharing, track subscriptions, and room cleanup need profiling under real network/device conditions.

No LiveKit network or media quality measurements were available in this audit.

## Frontend Rendering Audit

### Oversized Components

| File | Lines | Risk |
|---|---:|---|
| `premium-messages-workspace.tsx` | 1,293 | HIGH |
| `live-meeting-room.tsx` | 1,029 | CRITICAL |
| `workspace-settings-panel.tsx` | 1,041 | MEDIUM |
| `security-settings-panel.tsx` | 836 | MEDIUM |
| `EnhancedPreJoinScreen.tsx` | 1,107 | MEDIUM |
| `new-conversation-dialog.tsx` | 1,007 | MEDIUM |
| `use-meeting-socket.ts` | 353 | MEDIUM |

### Existing Positive Frontend Patterns

- 22 routes exist and React route-level code splitting is used for LiveKit and settings panels.
- React Query request deduplication and shared keys are used.
- Several route and large-component loading states are present.
- The meeting list uses `useMemo` for filtered lists.
- Meetings and messages use cursor or bounded history patterns.
- Reduced-motion support is configured globally.
- Message and meeting socket hooks clean up on unmount.

### Potential Duplicate API Requests

React Query deduplicates identical query keys and in-flight requests. Duplicate component hooks do not always create duplicate network calls, but they can create duplicate socket listeners and cache subscriptions.

High-confidence candidates:

- notification socket: shell and notifications page
- dashboard: `MeetoraShell`/dashboard workspace/conversation/workspace hooks share some keys
- meetings page: upcoming, previous, and pending lists are loaded together, although each is a separate required API

## Build and Infrastructure Audit

### Frontend

- Development route cold compilation is slow due to cold Next.js route/module compilation.
- Warm route responses were 125-198 ms.
- The existing Next dev process held about 1.54 GB RSS after warm-up.
- `.next` used 323 MB.
- Production build was blocked by external Google Fonts network access.

### Backend

- Nest production build succeeded in 53.67 s.
- 126 tests passed in 31.929 s.
- Existing backend health and CSRF endpoints responded in 55-122 ms locally.
- Backend process startup and route initialization completed before health checks.

### Database and Infrastructure

- PostgreSQL is accessible in the local runtime.
- Prisma connection lifecycle is module-managed.
- No Prisma query logging, slow-query log, connection pool metrics, or `EXPLAIN ANALYZE` evidence was available.
- No Redis/cache layer is present or required by the audit evidence.
- Local and production filesystem differences for attachments were not treated as a performance optimization because persistence is a separate security/reliability issue.

## Priority Fix Order

### Phase 1: Lowest-risk, highest-confidence fixes

1. Replace conversation unread-count N+1 queries with one grouped query or denormalized read count.
2. Move the one-second meeting-duration timer out of the live-room root.
3. Remove duplicate notification socket ownership.
4. Add cursor pagination to message/conversation and notification history where missing.
5. Add and validate only the composite indexes proven by query plans.

### Phase 2: Route and component isolation

1. Split the 1,029-line LiveKit room.
2. Split the 1,293-line premium messages workspace.
3. Split workspace settings and security settings.
4. Centralize socket ownership and callback stability.

### Phase 3: Backend and database validation

1. Add Prisma query logging in a development-only diagnostic environment.
2. Capture `EXPLAIN ANALYZE` for conversation, meeting, workspace, notification, and message queries.
3. Apply measured indexes.
4. Measure p50/p95/p99 on representative authenticated endpoints.

### Phase 4: Browser and production measurement

1. Run Lighthouse or Web Vitals on warm production routes.
2. Measure route bundle sizes.
3. Profile the meeting room with real camera/microphone/network conditions.
4. Measure list and message rendering with representative large datasets.

## Implementation Risk Estimates

| Fix | Risk | Reason |
|---|---|---|
| Conversation count query | Medium | Read semantics and concurrent updates |
| Meeting duration timer isolation | Low | Local state extraction |
| Notification socket deduplication | Low | Explicit listener ownership |
| Meeting room split | High | LiveKit track and exit lifecycle complexity |
| Message workspace split | Medium | Socket and optimistic send reconciliation |
| Composite database indexes | Medium | Migration lock and cardinality |
| Production font self-hosting | Low-Medium | Layout/metric verification |
| Reminder distributed scheduling | High | Delivery exactly-once behavior |

## Audit Conclusion

The system is not slow uniformly because of one root cause. The strongest measured problems are:

- expensive development route compilation
- Next/Node memory usage
- database fan-out on conversation unread counts
- oversized real-time client components
- possible duplicate notification socket ownership
- broad nested API responses

The app has positive foundations: bounded message history, React Query deduplication, dynamic LiveKit loading, route skeletons, socket cleanup, successful backend build/tests, and a working local database health endpoint.

Before implementation, approval is requested for optimization scope and the following measurement additions:

- representative authenticated browser session for Web Vitals
- PostgreSQL read-only query-plan access
- representative test dataset for large conversation, meeting, and notification scenarios
- production build environment with font network access or local font assets
- deployed production metrics or a production-like runtime
