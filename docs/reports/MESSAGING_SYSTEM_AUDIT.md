# Meetora Messaging System - Complete Audit Report

**Audit date:** 2026-12-22
**Scope:** Current frontend, backend, Prisma schema, migrations, Socket.IO messaging infrastructure, and message-focused tests
**Status:** Audit complete - implementation should proceed in dependency order

## Executive Summary

Meetora currently has a substantial messaging foundation, but it is not yet a complete premium messaging system.

- A premium Next.js messaging workspace is the active page and follows the Meetora brand palette.
- NestJS and Prisma provide conversations, participants, direct/group/channel messages, replies, reactions, pins, forwarding, attachments, and read tracking.
- Socket.IO uses a dedicated `/messages` namespace and authenticated connections.
- Direct text messaging, conversation discovery, pagination, typing, read, presence, deletion, edit, reaction, pin, forward, and attachment APIs have partial or complete implementations.
- Several advertised UI controls are placeholders: attachment, voice, and sticker text behavior are not fully integrated.
- The current UI is not consistently wired to all backend capabilities.
- Reactions and attachments exist in the database and backend, but message history/loading responses do not fully hydrate these relations.
- Forwarding creates text copies and metadata; it does not securely duplicate or reference attachment records.
- Production file storage is deliberately disabled unless a persistent local volume is explicitly configured.
- The existing audit document was stale; this report replaces it with findings based on the current worktree.

## Architecture and Entry Points

### Frontend

- Active route: `frontend/src/app/messages/page.tsx`
- Active UI: `frontend/src/components/messages/v3/premium-messages-workspace.tsx`
- API client: `frontend/src/features/messages/api/messages-api.ts`
- React Query hooks: `frontend/src/features/messages/hooks/use-messages.ts`
- Shared message types: `frontend/src/features/messages/types/index.ts`
- Socket hook: `frontend/src/hooks/use-messages-socket.ts`
- Supporting components exist for:
  - conversation lists
  - emoji and text-sticker pickers
  - reply previews
  - forwarded-message UI
  - attachment UI components
  - voice UI components
  - legacy and v2 messaging workspaces

### Backend

- Controller: `backend/src/messages/messages.controller.ts`
- Service: `backend/src/messages/messages.service.ts`
- Gateway: `backend/src/messages/messages.gateway.ts`
- Module: `backend/src/messages/messages.module.ts`
- Attachment validator: `backend/src/messages/attachment-validator.ts`
- Attachment storage abstraction: `backend/src/messages/attachment-storage.service.ts`
- DTOs cover conversation creation, participant updates, sending, edit/reaction/forward/pin actions.

### Authentication and Realtime

- REST APIs are protected by `JwtAuthGuard`.
- Conversation creation also requires `VerifiedEmailGuard`.
- Socket connections authenticate through the HttpOnly `access_token` cookie or handshake token.
- Account status is checked during socket authentication.
- Conversation room membership is checked for room joins and realtime typing/read events.
- Separate online sockets are tracked per user; personal and conversation rooms are used.

## Database Audit

### Existing and Working

#### Conversation

The schema supports direct, group, and workspace channel conversations:

- `Conversation`
- `ConversationParticipant`
- `Workspace` relation
- participant roles
- mute and pinned participant settings
- `lastReadAt`
- join/leave history
- `lastMessageAt`
- participant, workspace, creator, type, and timestamp indexes

#### Message

The `Message` model supports:

- text/file/image/system types
- parent-message replies
- soft deletion
- edit timestamps
- metadata
- pagination indexes

#### Reactions

`MessageReaction` exists with:

- a unique `(messageId, userId, emoji)` constraint
- message and user relations
- message and user indexes

#### Pins

`PinnedMessage` exists with:

- conversation and message relations
- pinning user relation
- unique `(conversationId, messageId)` constraint
- conversation and message indexes

#### Attachments

`MessageAttachment` exists with:

- message relation
- internal storage key
- sanitized original filename
- file size and MIME type
- kind, dimensions, duration, and thumbnail fields
- message index

### Current Gaps

- No dedicated delivered/read receipt model or per-recipient delivery record exists. The participant `lastReadAt` field is the only persisted read state.
- No `forwardedFrom` relation exists. Forwarding is represented in JSON metadata.
- No search-specific message index or full-text search field/migration exists.
- No dedicated conversation archive field exists.
- No message delivery-state field exists. Delivery is not persisted beyond successful API creation.
- No sticker asset model or sticker catalog is defined. Stickers are implemented as text/kaomoji content only.
- No voice-message-specific model exists. Voice recordings can only use the generic attachment model.
- Message history includes sender and parent-message relations, but does not currently include reactions or attachments.

## Backend API Audit

### Conversations and Participants

Implemented:

- privacy-safe contact search
- direct conversation deduplication
- group/channel creation
- workspace channel membership validation
- conversation listing and detail
- participant add/remove/update
- conversation update/delete
- mute/pin participant settings
- unread count calculation

Main concerns:

- Conversation delete is a hard database delete for a conversation and all related messages/attachments because of cascading relations.
- Some channel authorization rules should be validated against workspace and conversation roles consistently.
- Participant update only partially represents the more advanced settings required by the desired UX.

### Messages

Implemented:

- send text messages
- reply to a parent message
- cursor pagination by `before` and `after`
- edit own message
- soft delete own message
- toggle emoji reactions
- forward to multiple accessible conversations
- pin/unpin in a conversation
- mark conversation read

Main gaps:

- Copy message text has no dedicated backend requirement.
- `getMessages` excludes attachment and reaction relations.
- Message delete removes the record from normal UI by setting `isDeleted`, but history does not include deleted rows in a way that preserves a visible tombstone in all clients.
- Forwarded attachments are not created or copied.
- Forwarded messages do not emit a user-room `conversation:updated` event, only a room `message:new` event.
- No message-search endpoint exists.
- No server-side list endpoint for pinned messages or reactions exists.
- No idempotency key is persisted or validated for duplicate HTTP sends.

### Attachments

Implemented:

- multipart upload of up to five files
- server-side extension allowlist
- magic-byte validation
- blocked executable, script, and SVG formats
- 15 MB size limit
- private local filesystem storage
- path traversal protection
- unique UUID filenames
- conversation membership verification
- attachment download through a guarded NestJS endpoint
- inline, private response headers
- production disabling unless `MESSAGES_STORAGE_PERSISTENT=true`

Missing or incomplete:

- No image dimension or video/audio duration extraction.
- No thumbnail generation.
- No upload cancellation support.
- No upload progress socket or HTTP progress integration.
- No isolated provider implementation beyond local filesystem.
- No background cleanup or orphan cleanup.
- Forwarding does not preserve attachment records or references.
- Deleting a message may leave storage objects if message cascades do not trigger storage cleanup.
- The endpoint can be enabled on a persistent local volume, but this is not a scalable object-storage abstraction.

## Socket.IO Audit

### Implemented Events

Server-side:

- `conversation:join`
- `conversation:leave`
- `message:typing`
- `message:read`
- `message:new`
- `message:deleted`
- `message:edited`
- `message:reaction:added`
- `message:reaction:removed`
- `conversation:created`
- `conversation:updated`
- `presence:updated`

Frontend listens for:

- `message:new`
- `message:deleted`
- `message:read`
- `message:typing`
- `conversation:created`
- `conversation:updated`
- `presence:updated`

### Realtime Gaps

- The frontend does not handle `message:edited`, `message:reaction:added`, or `message:reaction:removed`.
- No dedicated `message:delivered` event exists.
- The `message:send` contract is not used on the socket; text sends use HTTP POST.
- Attachment-upload broadcasts are not implemented.
- Reactions and edits require REST refresh or local UI action to become visible.
- Reconnection performs history synchronization by timestamp, but the UI should verify whether the cursor can cover an entire offline gap.
- There is no explicit per-message idempotency key at the socket or database level.
- Duplicate socket subscriptions are partially controlled; room switching leaves old rooms before joining a new one.
- Personal-room sidebar updates are emitted for senders and participants, but create/update flows are inconsistent across mutations.

## Frontend Audit

### What Works

- Active premium messaging page is responsive and uses the specified brand colors.
- Conversation search, direct/group filters, unread counts, timestamps, avatars, and selected state are represented.
- Mobile sidebar/panel behavior exists.
- Real text sending uses optimistic messages with temporary IDs.
- Failed optimistic messages remain marked failed.
- Incoming messages are merged and deduplicated by temporary and server IDs.
- Pagination is implemented with an `after` cursor on reconnect and initial 50-message history loading.
- Typing indicators are displayed and stop after inactivity.
- Read events update participant state and conversation state.
- Reply UI stores parent ID and sends it with text messages.
- Forward dialog lists destination conversations and calls the forwarding API.
- Emoji and kaomoji sticker pickers exist.
- Empty-state and loading patterns exist.

### Partial UI

- Attachment button is visible but does not open a file chooser or upload files in the premium workspace.
- Voice button is visible but has no recording implementation.
- Sticker picker sends a sticker as plain text. This is a text-based fallback, not a sticker asset system.
- Reply preview stores and renders text only; attachment previews and "navigate to original" are incomplete.
- No visible edit or delete action workflow is implemented in the premium workspace.
- No reactions UI is implemented in the premium message rendering.
- No pin/unpin UI is implemented in the premium workspace.
- No download or inline attachment rendering is wired to the premium message stream.
- No message copy action is implemented.
- No in-conversation search UI is implemented.
- No sender/date search filters are implemented.
- No in-app delivery state is rendered.
- No persistent read/delivery receipt UI is implemented.
- No conversation archive UI exists.
- No conversation mute UI in the active workspace, despite backend participant settings.
- No group settings or member management panel is complete in the active workspace.
- No call controls are implemented; the visible phone/video buttons are not integrated.
- Conversation "online indicator" areas are placeholders or derived from contact data rather than complete per-message presence state.

### Legacy and Duplicate Surfaces

- `frontend/src/components/messages/v2/` contains a separate messaging workspace and message panel.
- Several older components remain under `frontend/src/components/messages/`.
- The premium v3 workspace is active, but legacy components can create divergent behavior and increase maintenance risk.
- `NewConversationModal.tsx` contains a mock-user comment; the active v2 dialog appears to use live contact APIs, but this should be removed or verified before future UI work.

## Storage and Security Audit

### Authentication and Authorization

Positive findings:

- REST endpoints use JWT and user identity from server context.
- Socket authentication verifies a JWT and active account status.
- Conversation membership is verified for reads, sends, typing, reads, joins, attachments, and forwarding targets.
- Original message ownership is enforced for edit/delete.
- Direct-contact discovery masks emails for non-teammates and exact-match searches.

Remaining concerns:

- Message search must preserve membership checks in any future implementation.
- Pin/unpin currently allows any conversation participant, while UX may require admin/moderator policy.
- Forwarded target validation is correct but does not attach source files safely.
- Attachment download verifies that the attachment belongs to a conversation and that the user is a current member.

### Attachment Security

- MIME types are not trusted alone.
- Magic bytes are checked for supported formats.
- Filenames are sanitized.
- Storage keys are resolved inside the private root.
- Production storage is disabled unless a persistent volume is explicitly approved/configured.
- Private file access is mediated through the backend.
- The implementation does not expose private storage paths.

Known limitations:

- Office and ZIP-based formats verify container signatures but do not perform deeper malware or macro scanning.
- Image/video/audio metadata is not fully inspected.
- No antivirus or malware engine exists.
- No signed URLs or CDN are used.
- No file retention or cleanup policy is implemented.
- Deployment persistence must be verified operationally; local `MESSAGES_STORAGE_PERSISTENT=true` alone does not prove durability.

## Test Audit

### Existing Tests

The repository has:

- `backend/src/messages/messages.gateway.spec.ts`
- other backend unit/security specifications outside the messaging module

The gateway test suite includes authentication, membership, connection, room, and contact-discovery scenarios.

### Missing Test Coverage

- No comprehensive two-account end-to-end messaging suite was found for all requested flows.
- No attachment integration tests for all allowed types and MIME mismatch cases.
- No forward-with-attachments test.
- No voice recording test.
- No sticker asset test.
- No edit/reaction socket broadcast integration test for the frontend.
- No reconnection history-gap test for active UI state.
- No mobile browser/responsive test suite.
- No message pagination performance test.
- No database migration validation for attachment, reaction, and pin tables.
- No production-storage behavior test for disabled and persistent modes.

## Migration Audit

The worktree includes standalone SQL migrations:

- `20250102_add_message_attachments.sql`
- `20250102_add_message_reactions_and_pins.sql`

They predate the core migration set and should be checked before implementation:

- schema state may have been created through out-of-band SQL or manual repair
- migration order and dependency on the core `conversations/messages` tables must be verified
- Prisma migration status and shadow database behavior should be measured
- migrations must not reset or mutate production data

No production database reset or destructive migration should be run.

## Feature Status Matrix

| Area | Status | Evidence |
|---|---|---|
| Conversation sidebar | Partial | Premium UI exists; not all settings/actions are wired |
| Direct/group/channel conversations | Implemented backend | CRUD and participant APIs exist |
| Text send/receive | Implemented | HTTP send plus Socket.IO new-message events |
| Optimistic send/rollback | Partial | UI marks failed; no explicit retry/remove action |
| Reconnection deduplication | Partial | Temp/server merge and timestamp cursor exist |
| Edit/delete own messages | Backend implemented; UI partial | APIs and socket events exist |
| Copy/forward | Forward partial; copy missing | Forward API exists; attachment forwarding missing |
| Reactions | Backend partial; UI missing | DB/API/socket emit exist; frontend listener missing |
| Pins | Backend partial; UI missing | DB/API/socket update exist |
| Emoji | Implemented | Searchable picker and recent emojis exist |
| Sticker | Partial text-only | Kaomoji/localStorage, no real sticker asset delivery |
| Attachment upload/download | Backend implemented; UI partial | Guarded API/storage/validation exist |
| Voice recording | Missing UI | Attachment supports audio and voice MIME families, but premium UI does not record |
| Reply | Partial | Text parent IDs/previews exist; attachment and navigation gaps remain |
| Forward attachments | Missing | Forward creates text and metadata only |
| Typing | Implemented | Authenticated membership-checked Socket.IO event |
| Presence | Implemented backend/UI partial | Socket presence exists; UI rendering is incomplete |
| Read receipts | Partial | Persisted `lastReadAt`; no delivery model or polished UI |
| Message search | Missing | No backend or frontend implementation found |
| Mute/archive | Backend participant mute partial; archive missing | Mute field exists; no archive model/UI |
| Pagination | Implemented backend/UI initial load | 50-message load and before/after cursors |
| Infinite scroll | Partial | Reconnect cursor exists; no user-triggered older-history UI |
| Group member management | Backend partial; UI partial | APIs exist; active premium panel incomplete |
| Notifications | Separate subsystem present | Existing notification module is outside this audit |
| Storage | Protected local storage; production gated | No paid provider or persistent provider verification |

## Priority Implementation Plan

### 1. Stabilize Backend Contracts

- Hydrate attachments and reactions in message-history responses.
- Define and document one canonical socket event contract.
- Add delivered and per-recipient read state if required by product scope.
- Add message search with conversation membership and cursor support.
- Decide and implement archive behavior.
- Add attachment cleanup and forwarding behavior.
- Add idempotency for message send and reaction toggles.

### 2. Unify the Premium UI

- Keep `premium-messages-workspace.tsx` as the active surface.
- Avoid parallel v2/v3 behavior changes unless a shared component is extracted.
- Implement a real file picker and upload progress/cancellation.
- Implement voice recording, preview, send, and playback.
- Add edit, delete, copy, pin, reaction, and reply action menus.
- Replace text-only stickers with a licensed/open-source sticker catalog or clearly keep stickers as text stickers.
- Add attachment previews/download/lightbox/video playback.
- Add conversation settings, mute/archive, and member management.

### 3. Complete Realtime Synchronization

- Add frontend handlers for edit and reaction events.
- Add attachment upload events only after API and storage contracts are finalized.
- Add acknowledged sends and stable client/server ID reconciliation.
- Synchronize offline/reconnected state from the cursor and no more than bounded history.
- Prevent duplicate event listeners and room subscriptions.
- Add visible reconnect/offline states.

### 4. Add Focused Tests

- Two-account direct and group messaging.
- Unauthorized join/read/send/edit/delete/attachment tests.
- Reactions and edit socket synchronization.
- Attachment MIME/extension/size and production-storage tests.
- Forward text and attachment tests.
- Pagination and reconnect gap tests.
- Mobile and responsive interaction tests.
- Build, typecheck, lint, and production build verification.

## Recommended Dependencies

The implementation should proceed in this order:

1. Database response shapes and migrations
2. Attachments and storage UI
3. Reply and forwarding with attachment support
4. Reactions and pinning UI
5. Message edit/delete/copy/search
6. Voice recording
7. Sticker catalog decision
8. Group settings and archive/mute
9. Delivered receipt model and read UI
10. Final tests, performance validation, and report

## Audit Conclusion

Meetora should not be described as complete messaging yet. The backend has a strong foundation and substantial feature work already in place, while the premium frontend remains a mix of real integrations and explicit placeholders. The first implementation step should be to stabilize the active UI and API contracts, then add attachment, voice, sticker, and advanced interaction behavior without creating another messaging subsystem or changing unrelated modules.
