# Meetora Subscription and Billing System - Phase 0 Audit

**Audit date:** 2026-12-22
**Scope:** Frontend, backend, Prisma schema, authentication, workspaces, meetings, messaging storage, dashboard, and environment configuration
**Status:** Audit complete - source implementation not started

## Executive Summary

Meetora currently has no functional subscription or billing system. There is no subscription database model, billing API, payment provider integration, centralized plan configuration, or entitlement enforcement service.

The application does have reusable foundations:

- JWT/HTTP-only-cookie authentication
- workspace owner/admin/member role enforcement
- meeting creation and participant APIs
- workspace management
- private local message attachment storage
- actual recording metadata and storage fields
- settings and dashboard pages
- provider-independent NestJS module structure

The audit also identified several areas that must be repaired or completed before billing can be trusted:

- dashboard storage is hardcoded to 2.4 GB used and 5 GB total
- `/users/me/storage` returns hardcoded zero usage and a 1 GB limit
- no real storage-usage aggregation exists
- no platform-level administrator role exists
- attachment upload creates an attachment record with `messageId: ''` before a message is associated
- no billing migration or billing environment variables exist
- no payment provider SDK or payment abstraction exists

## 1. EXISTING

### Authentication and User Model

- JWT authentication is implemented with HTTP-only access and refresh cookies.
- `JwtStrategy` resolves the current user from the access token.
- Email verification is enforced for sensitive meeting and workspace creation routes.
- `User` contains account status, profile, refresh token, workspace, meeting, messaging, and notification relationships.
- No raw card data or existing payment fields exist.
- No platform administrator role or audit role currently exists.

Relevant files:

- `backend/src/auth/strategies/jwt.strategy.ts`
- `backend/src/auth/decorators/current-user.decorator.ts`
- `backend/prisma/schema.prisma`

### Workspace Relationships

- Workspaces have owner, member, role, member count, invitation, conversation, and recording relationships.
- Workspace roles are `owner`, `admin`, `member`, and `guest`.
- Backend workspace methods enforce owner/admin permissions.
- Workspace owners and admins can manage workspace settings and invitations.
- Only the workspace owner can perform some sensitive operations, such as transferring ownership.

Workspace subscriptions should be associated with the `Workspace` entity, not individual members.

Relevant files:

- `backend/src/workspaces/workspaces.service.ts`
- `backend/src/workspaces/workspaces.controller.ts`
- `backend/prisma/schema.prisma`

### Meeting Enforcement and Limits

- Meetings are created by authenticated, verified users.
- Meeting DTO limits the initial participant email list to 50 entries.
- Additional participant additions require the caller to be the host.
- The backend already prevents adding more than 50 participants in one participant-add request.
- There is no centralized participant-limit check across the host entitlement.
- Meeting duration is not centrally limited.
- Meeting creation does not inspect a subscription or workspace plan.
- Personal room and LiveKit authorization logic are separate from subscription logic.

Relevant files:

- `backend/src/meetings/meetings.service.ts`
- `backend/src/meetings/meetings.controller.ts`
- `backend/src/meetings/dto/create-meeting.dto.ts`

### Storage Implementation

- Message attachments use a private local filesystem provider.
- Attachment storage is disabled in production unless `MESSAGES_STORAGE_PERSISTENT=true` is configured explicitly.
- The implementation validates file extensions and magic bytes and generates UUID storage filenames.
- Attachment records include file size and storage key.
- Recording records include `fileSize`, `storageKey`, `storageBucket`, and expiration metadata.
- Storage usage is not aggregated from these tables.
- There is no object-storage provider abstraction for recordings or a complete object-storage abstraction for message attachments.

Relevant files:

- `backend/src/messages/attachment-storage.service.ts`
- `backend/src/messages/attachment-validator.ts`
- `backend/src/messages/messages.service.ts`
- `backend/prisma/schema.prisma`

### Settings and Dashboard

- `/settings` has account, security, appearance, notification, meeting, and workspace sections.
- Workspace settings already expose owner/admin controls.
- The active dashboard uses actual meeting, notification, workspace, and message API hooks.
- The legacy dashboard sidebar has a storage widget.
- The dashboard does not have a subscription or billing API/client.

Relevant files:

- `frontend/src/app/settings/page.tsx`
- `frontend/src/app/dashboard/page.tsx`
- `frontend/src/components/dashboard/AppSidebar.tsx`
- `frontend/src/components/layout/`

### Existing Database Foundation

The Prisma schema is valid and contains entities that billing can reuse:

- `User`
- `Workspace`
- `WorkspaceMember`
- `Meeting`
- `MeetingParticipant`
- `Recording`
- `MessageAttachment`
- workspace and message relationships

No duplicate billing entities exist.

## 2. NEEDS REPAIR

### Hardcoded Storage Stats

`UsersService.getStorageStats()` always returns:

- used: 0 bytes
- total: 1 GB
- percentage: 0

The legacy dashboard also shows 2.4 GB used out of 5 GB. These values are fake and must be removed before Phase 6.

### Attachment Association

The current attachment upload flow stores files and creates `MessageAttachment` records before a message exists. It uses an empty message ID. This must be repaired before storage entitlements and forwarding can be reliable.

The preferred implementation is an upload transaction or a create-message-plus-attachments operation that associates attachments atomically.

### Storage Production Persistence

Local storage is acceptable for development only as previously documented. Production persistence must be verified and a provider abstraction retained. Message attachments cannot be treated as a durable plan-limited feature until storage durability is established.

### Platform Administration

No explicit platform-level role or authorization guard exists for billing administration.

If administration is in scope, a separate platform role or authorization model must be added. Workspace `owner/admin` roles must not be reused as global billing administrators.

### Payment and Subscription Safety

No existing payment status should be considered authoritative.

The implementation must verify provider transactions independently of success redirect parameters and must never allow frontend subscription status or plan selection to activate a subscription.

## 3. MISSING

### Database

The following are missing:

- `SubscriptionPlan`
- `Subscription`
- `Payment`
- `Invoice`
- `BillingEvent`
- `UsageRecord`
- provider transaction references
- payment idempotency keys
- billing audit events
- subscription cancellation and expiration fields
- workspace billing ownership
- platform billing administration authorization

Potential relationships:

- `User` has individual subscriptions and billing ownership
- `Workspace` has at most one active or scheduled subscription
- `Subscription` belongs to a user or workspace
- `Payment` belongs to a subscription
- `Invoice` belongs to a subscription and optional payment
- `BillingEvent` is append-only and linked to provider event IDs
- `UsageRecord` aggregates usage by subject and period

### Centralized Plan Configuration

No plan registry exists. Implementation should use a server-side configuration module containing:

- plan key
- display name
- billing interval
- price
- currency
- storage limit
- meeting participant limit
- meeting duration limit
- workspace limits
- premium entitlement keys

Frontend plan comparison data must be generated from backend-safe public plan configuration, not duplicated constants.

### Entitlement Enforcement

Missing server-side checks include:

- storage before upload
- meeting participant count before creation/invitation
- meeting duration before creation/update
- workspace feature permissions
- workspace owner permission
- expired/cancelled subscription fallback
- usage over downgrade limits
- retention of existing data on downgrade

### Payment Integration

Missing:

- provider SDK or HTTP client
- provider abstraction
- payment initialization endpoint
- server-side transaction verification
- signed webhook endpoint
- webhook event deduplication
- idempotency
- payment history
- refunds or dispute data if supported
- cancellation, renewal, and failed-payment workflow
- invoice generation

### Billing UI

Missing routes:

- `/pricing`
- `/settings/billing`
- `/settings/billing/checkout`
- `/settings/billing/success`
- `/settings/billing/cancelled`
- workspace billing settings

### Billing Administration

Missing:

- administrative subscription listing
- payment search
- failed-payment review
- subscription event history
- billing audit log
- platform user/workspace investigation UI/API

## 4. PROPOSED

### Commercial Limits

The following limits are proposals only and must not be advertised until implemented and tested:

| Plan | Price | Proposed monthly limits | Proposed capabilities |
|---|---:|---|---|
| Free | $0 | 1 GB storage, 10 meeting participants, 45-minute meetings | Basic meetings, messaging, and workspace management |
| Pro | $5/user/month | 25 GB storage, 50 meeting participants, 6-hour meetings | Advanced collaboration and meeting management |
| Business | $12/workspace/month | 250 GB workspace storage, 100 meeting participants, 12-hour meetings | Team-wide billing, administration, analytics, priority support |

These numbers are placeholders for approval. They must remain centralized and configurable.

Important: the requested durations and storage totals are not existing functionality. They require explicit product approval before public pricing.

### Recommended Architecture

Use a provider-agnostic billing module in the backend:

- `BillingModule`
- `SubscriptionPlanService`
- `EntitlementService`
- `SubscriptionService`
- `PaymentService`
- `PaymentProvider` interface
- provider implementation selected by environment configuration
- `BillingWebhookController`
- `BillingAdminController`

All write operations affecting subscription status should use database transactions and provider-event or provider-reference uniqueness constraints.

The provider-facing success/cancel redirect is not an activation event. Activation occurs only after:

1. server-created checkout/payment reference
2. provider verification or verified webhook
3. transaction idempotency check
4. database transaction updating payment and subscription

### Payment Provider Assessment

The environment could not reach official provider documentation during this audit. Therefore, no provider is confirmed eligible for Meetora. No provider account or secret is present.

#### Chapa

- Candidate best fit for Ethiopia-based local onboarding and local payment methods.
- Potentially suitable for a backend-hosted initialization and webhook flow.
- Recurring subscription support must be confirmed against the current official merchant account and API documentation.
- Account onboarding, settlement currency, fees, and automatic renewal behavior require direct verification.

#### Telebirr

- Strong candidate for Ethiopian local-customer payment coverage.
- Suitability depends on direct merchant/institution onboarding and API availability.
- Automatic recurring billing is not assumed.
- If recurring API support cannot be verified, a manual invoice/renewal flow is safer.

#### Stripe

- Strong international payment and recurring-subscription ecosystem.
- Stripe Business availability and account eligibility depend on the legal business jurisdiction and supported countries.
- Ethiopia eligibility must be confirmed in the Stripe account application; implementation should not assume it.
- Stripe should not be selected for this account until merchant eligibility is verified.

#### Other Providers

No recommendation can be made without current merchant terms, local settlement options, fee schedules, and webhook/recurring API documentation.

### Provider Recommendation

**Provisionally recommend Chapa as the first integration candidate**, subject to direct account approval and verification of:

- an Ethiopia-registered or otherwise eligible business account
- supported customer methods
- recurring billing or subscription support
- callback and webhook signatures
- fees and settlement currency
- refund support
- sandbox/test credentials

**Do not implement activation until provider eligibility is documented.**

For a compliant first release, if recurring billing is not available or cannot be verified, use a secure manual-renewal flow:

- server-created renewal invoice/payment
- provider verification
- backend activation or extension
- expiration handling
- explicit non-recurring status

### External Requirements

Before implementation approval, the project owner must provide or decide:

- chosen legal billing entity and billing jurisdiction
- provider account and merchant onboarding status
- provider sandbox and production credentials
- approved public plan limits and prices
- billing currency
- tax/VAT handling
- invoice requirements
- refund and cancellation policy
- whether trials are enabled
- whether downgraded storage remains preserved
- persistent storage provider and deployment volume/bucket
- whether LiveKit meeting recordings are billable storage
- whether platform administrators exist and who has authority

### Required Environment Variables

Environment names should be provider-neutral at the application boundary:

- `BILLING_PROVIDER`
- `BILLING_PUBLIC_BASE_URL`
- `BILLING_DEFAULT_CURRENCY`
- `BILLING_WEBHOOK_SECRET`
- provider-specific secret/key variables
- `BILLING_PLAN_CONFIG_VERSION`

No secret or webhook secret should be exposed by `NEXT_PUBLIC_*`.

### Database Migration Strategy

Before implementation:

1. Run `prisma validate` and migration status in the connected development database.
2. Create a forward-only migration for billing tables and indexes.
3. Add only new relationships and constraints.
4. Seed only centralized plan configuration if plans are stored in database rows.
5. Migrate existing users and workspaces to an implicit Free entitlement without creating paid subscriptions.
6. Verify migration against a shadow database.
7. Apply to production only after backup and approval.
8. Never reset, drop, or recreate existing tables.

### Storage and Usage Aggregation

The real usage calculation should include billable persisted objects:

- `MessageAttachment.fileSize` for current, non-deleted attachments
- `Recording.fileSize` for available recordings
- avatar data is embedded in user profile and should not use cloud-storage allowance

For current attachment records, the orphan/empty-message issue must be resolved before aggregating usage.

Subject usage must be defined:

- individual storage for personal attachments and recordings
- workspace storage for workspace conversations and workspace recordings
- prevent double counting shared and personal objects

## Existing Billing-Related UI

No pricing or billing routes were found.

The only billing-adjacent UI is:

- a legacy hardcoded storage widget in `frontend/src/components/dashboard/AppSidebar.tsx`
- a hardcoded storage API response in `backend/src/users/users.service.ts`

Both must be replaced with real entitlement/usage APIs.

## Implementation Risks

### Critical

- activating a paid plan from frontend redirect parameters
- trusting a frontend plan key or subscription status
- double-processing webhooks
- payment verification omitted
- missing workspace-owner authorization
- storage limit bypassed for direct API clients
- meeting duration/participant bypassed

### High

- local storage object not durable in production
- attachment record orphaning
- hardcoded plan constants duplicated across backend and frontend
- no migration rollback or billing event audit trail
- no trial policy approval

### Medium

- missing invoice or tax requirements
- no refunds/dispute handling
- no platform admin role

## Phase 1 Approval Decisions

Implementation should stop until these decisions are approved:

1. provider: Chapa, Telebirr, Stripe, or another account-verified provider
2. recurring versus manual-renewal billing
3. exact Free/Pro/Business limits
4. Business billing currency and tax behavior
5. individual storage vs workspace storage accounting
6. existing data behavior after downgrade
7. whether trials are supported
8. platform administrator model
9. persistent storage provider or deployment volume

## Audit Conclusion

Meetora has suitable architectural foundations, but billing is absent and must be introduced without assuming any existing fake usage or subscription state.

The database can be extended safely, and workspace roles can support workspace billing authorization. The next implementation phase must begin with a centralized plan configuration and an explicit provider decision. Because provider eligibility could not be independently verified from this environment, **no provider integration or paid feature activation should proceed before the provider account and recurring/manual billing model are approved**.
