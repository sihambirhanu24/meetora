# Phase 0 — Database Stabilization Report

> **Date:** December 19, 2026  
> **Branch:** `feat/phase-0-backend-hardening` (based on `chore/preserve-task4-task5-wip` at `d51a324`)  
> **Scope:** Prisma schema integrity, migration chain repair, FK constraints, redundant index cleanup, and isolated verification.  
> **Safety:** Zero database resets, zero deleted migrations, zero `db push` calls, zero destructive SQL on `public`, zero credentials exposed.

---

## 1. Executive Summary

The local PostgreSQL database (`localhost:5432/meetora`, PostgreSQL 18.7) already contained all 15 tables and the `AccountStatus` enum, matching `prisma/schema.prisma` semantically. However, **the Prisma migration history was fundamentally broken and non-reproducible**:

- `prisma/migrations/migration_lock.toml` was missing.
- `0_init` had `applied_steps_count = 0` (manually baselined) and only created `users` with `accountStatus TEXT DEFAULT 'active'`.
- `20261030154441_add_meeting_chat_and_reactions` altered `meeting_participants` and referenced `meetings(id)`, neither of which existed in `0_init`.
- **12 tables + `AccountStatus` enum** had zero migration files (created earlier via `db push` / manual SQL).
- **3 foreign key constraints** were missing (`recordings.hostId`, `recordings.workspaceId`, `conversations.workspaceId`).
- **3 redundant non-unique indexes** duplicated existing `UNIQUE` indexes (`refresh_tokens_tokenHash_idx`, `workspaces_slug_idx`, `workspace_invitations_token_idx`).
- `SHADOW_DATABASE_URL` in local `.env` points to `meetora_shadow`, which **does not exist** locally, and the local DB role (`meetora`) has `rolcreatedb = false`.

All migration history gaps, missing FKs, and redundant indexes have been **repaired non-destructively** (without modifying or deleting either existing migration) and **verified end-to-end inside two isolated PostgreSQL schemas** (`mig_test_fresh` and `mig_test_legacy`). The existing local `public` schema and all user data remain **completely untouched** pending your approval to apply the verified migrations.

---

## 2. Inspection Findings (Before Repairs)

### 2.1 Database Configuration (Redacted)
| Env Key | Target | Notes |
|---|---|---|
| `DATABASE_URL` | `postgresql://<redacted>@localhost:5432/meetora` | Active local dev DB (PostgreSQL 18.7) |
| `SHADOW_DATABASE_URL` | `postgresql://<redacted>@localhost:5432/meetora_shadow` | **Database does not exist** locally; blocks `prisma migrate dev` |
| `DIRECT_URL` | *Not set in `.env` or `schema.prisma`* | Required before Neon production migrations (`directUrl = env("DIRECT_URL")`) |

### 2.2 Local `public` Schema State & Existing Data
- `_prisma_migrations`:
  1. `0_init` — finished `2026-10-10`, `applied_steps_count = 0` (manually resolved/baselined, no SQL run by Prisma).
  2. `20261030154441_add_meeting_chat_and_reactions` — finished `2026-10-30`, `applied_steps_count = 1`.
- **15 tables present**, **23 foreign keys** (before repair), **1 enum** (`AccountStatus`: `ACTIVE`, `UNVERIFIED`, `DISABLED`, `SUSPENDED`).
- **Existing row counts (preserved untouched):**
  - `users`: `3` (all `ACTIVE`)
  - `meetings`: `13`
  - `workspace_invitations`: `4`
  - `workspace_members`: `2`
  - `workspaces`: `2`
  - `refresh_tokens`: `2`
  - All other 9 tables: `0` rows
- **Orphan check on un-constrained columns:** `recordings.hostId`: `0`, `recordings.workspaceId`: `0`, `conversations.workspaceId`: `0`.
- **Schema vs. generated client:** Semantically matched (formatting/whitespace-only diff; `node_modules/.prisma/client` regenerated with Prisma `v5.22.0`).

### 2.3 Original Root Causes of Failed / Unsafe Migration History
1. **Production `P3018` failure (documented in `backend/prisma/MIGRATION_REPAIR.md`):** On any database built solely from `0_init`, migration `20261030154441_add_meeting_chat_and_reactions` fails immediately because `meeting_participants` and `meetings` do not exist.
2. **Missing `migration_lock.toml`:** Prisma could not lock provider consistency across environments.
3. **Missing `AccountStatus`, `refresh_tokens`, and `login_attempts` migrations:** Applied out-of-band via `db push` / raw SQL during Tasks 1–5.
4. **Missing FKs:** `recordings.hostId` (risk of orphaned host references), `recordings.workspaceId` (dangling workspace IDs), `conversations.workspaceId` (orphaned channels on workspace deletion).
5. **Redundant B-tree indexes:** `refresh_tokens_tokenHash_idx`, `workspaces_slug_idx`, and `workspace_invitations_token_idx` duplicated the corresponding `*_key` `UNIQUE` indexes.

---

## 3. Safe Migration Repair Plan & Changes Implemented

### Strategy
Preserve both original migrations (`0_init` and `20261030154441_add_meeting_chat_and_reactions`) **100% unmodified**, insert an idempotent backfill migration chronologically before `20261030154441`, add idempotent forward migrations for auth tables + `AccountStatus` enum + missing FKs/index cleanup, and use `current_schema()` (never hardcoded `public.`) everywhere.

### Files Created
1. `backend/prisma/migrations/migration_lock.toml` — Standard PostgreSQL provider lockfile.
2. `backend/prisma/migrations/20261020000000_create_core_tables/migration.sql` — Idempotent creation of the 10 pre-chat tables (`meetings`, `recordings`, `meeting_participants` *without* the 3 columns later added by `20261030154441`, `workspaces`, `workspace_members`, `workspace_invitations`, `conversations`, `conversation_participants`, `messages`, `notifications`), indexes, and 17 FKs.
3. `backend/prisma/migrations/20261219120000_add_auth_tables_and_account_status_enum/migration.sql` — Idempotent creation of `AccountStatus` enum, safe data-preserving `TEXT → AccountStatus` conversion (`'active'→'ACTIVE'`, `'suspended'→'SUSPENDED'`, `'deleted'/'disabled'→'DISABLED'`, `'unverified'→'UNVERIFIED'`), and creation of `refresh_tokens` & `login_attempts` tables, indexes, and FKs.
4. `backend/prisma/migrations/20261219121000_enforce_missing_fks_and_clean_indexes/migration.sql` — Adds 3 missing FKs (`recordings_hostId_fkey` `ON DELETE CASCADE`, `recordings_workspaceId_fkey` `ON DELETE SET NULL`, `conversations_workspaceId_fkey` `ON DELETE CASCADE`) and drops the 3 redundant non-unique duplicate indexes (keeping all 3 `UNIQUE` `*_key` indexes intact).
5. `docs/reports/PHASE_0_DATABASE_REPORT.md` — This report.

### Files Modified
1. `backend/prisma/schema.prisma`:
   - Added reverse relations: `User.hostedRecordings`, `Workspace.recordings`, `Workspace.conversations`.
   - Added FK relations: `Recording.host` (`onDelete: Cascade`), `Recording.workspace` (`onDelete: SetNull`), `Conversation.workspace` (`onDelete: Cascade`).
   - Removed 3 redundant `@@index` annotations (`RefreshToken.tokenHash`, `Workspace.slug`, `WorkspaceInvitation.token`).

### Files Deleted
- **None.** Both original migrations (`0_init`, `20261030154441_add_meeting_chat_and_reactions`) are untouched.

### Intentionally Deferred (Out of Scope for Pure DB Stabilization)
To avoid breaking existing `.env` or changing Auth/Meetings behavior before their dedicated tasks:
- `directUrl = env("DIRECT_URL")` (defer until `DIRECT_URL` is added to `.env` and Render/Neon — adding it now causes `P1012` locally).
- `User` D5/D8 columns (`googleId`, `googleEmail`, `googleLinkedAt`, nullable `passwordHash`, `personalRoomSlug`, `passwordChangedAt`, `lockedUntil`, default `UNVERIFIED`) → Auth Hardening task.
- `Meeting.workspaceId` + guest link columns → Meetings Hardening task.
- Converting remaining 16 stringly-typed status/role/type fields to Prisma enums → follow-up additive migrations after verifying existing data values.
- `Recording.fileSize BigInt?` serialization fix → Recordings/API task.

---

## 4. Verification Results

All migration tests executed inside isolated PostgreSQL schemas (`mig_test_fresh`, `mig_test_legacy`) that were cleanly dropped afterward. **`public` was never modified.**

| Check | Command / Test | Result |
|---|---|---|
| Schema validation | `npx prisma validate` | ✅ **Valid** |
| Client generation | `npx prisma generate` | ✅ **Generated Prisma Client v5.22.0** |
| Fresh empty DB deploy (`mig_test_fresh`) | `npx prisma migrate deploy` (all 5 migrations) | ✅ **5/5 applied cleanly** |
| Fresh DB status | `npx prisma migrate status` | ✅ **Up to date** |
| Fresh DB drift check | `prisma migrate diff --from-schema-datasource --to-schema-datamodel` | ✅ **`-- This is an empty migration.`** |
| Fresh DB stats | Tables / FKs / redundant idx / unique idx | ✅ **15 tables, 26 FKs, 0 redundant, 3 unique kept** |
| FK rejection check | Insert orphan `recordings.hostId = 'no-user'` | ✅ **PASS (rejected)** |
| FK delete-rule check | Delete workspace with linked recording & channel | ✅ **PASS (`recording.workspaceId = NULL`, channel cascaded)** |
| Idempotency replay | Re-run all 3 new SQL files via `prisma db execute` | ✅ **PASS (0 errors)** |
| Legacy `0_init` upgrade (`mig_test_legacy`) | Seed 4 users (`active`, `ACTIVE`, `suspended`, `deleted`), resolve `0_init`, run `migrate deploy` | ✅ **4/4 applied; all 4 rows preserved (`ACTIVE`, `ACTIVE`, `SUSPENDED`, `DISABLED`); diff empty** |
| `public` untouched check | Row counts + `_prisma_migrations` | ✅ **Exact match (`users: 3, meetings: 13, workspaces: 2, members: 2, invites: 4, refresh_tokens: 2`; original 2 migrations)** |
| Backend TypeScript check | `npx tsc --noEmit` | ✅ **0 errors** |

*(Note: `backend/src/auth/auth.service.spec.ts` remains at its pre-existing 31/31 DI failure — `ConfigService` missing from test module — scheduled for the Auth Hardening / Tests task.)*

---

## 5. Known Issues & Risks

1. **Local `public` schema has NOT yet had the 3 new migrations applied** (intentionally held for approval). Running `npx prisma migrate deploy` on local `meetora` will apply `20261020000000`, `20261219120000` (both idempotent no-ops for existing tables/enum), and `20261219121000` (adds 3 FKs + drops 3 duplicate indexes).
2. **Production Neon DB state has not been inspected directly** (local `.env` points to `localhost:5432`). Before running migrations on Neon:
   - Take/confirm a Neon branch backup.
   - Check `_prisma_migrations` and existing tables/enum values in Neon.
   - If `20261030154441_add_meeting_chat_and_reactions` previously failed (`P3018`), run `npx prisma migrate resolve --rolled-back "20261030154441_add_meeting_chat_and_reactions"` first, then run `npx prisma migrate deploy` with `DIRECT_URL`/direct endpoint.
3. **`meetora_shadow` does not exist** locally and `meetora` role lacks `CREATEDB`. Either create `meetora_shadow` once via `backend/create-shadow-db.sh` (admin) or use `prisma migrate diff` + isolated schemas for local migrations.
4. **Prisma version mismatch notice:** `backend/package.json` specifies `^5.8.0` while installed Prisma Client is `5.22.0` (works cleanly; pin/align later in `package.json` cleanup).
5. **Cascade risk on `User` delete:** Deleting a `User` cascades to `hostedMeetings`, `ownedWorkspaces`, `hostedRecordings`, `createdConversations`, and messages — address with soft-delete (`P1-07`).

---

## 6. Manual Testing & Rollout Instructions (After Approval)

### Local `meetora` (`public`) — Safe Apply
```bash
cd ~/Desktop/liveproject/backend

# 1. Verify status (expect 3 pending migrations)
npx prisma migrate status

# 2. Apply idempotent migrations to local dev DB (preserves all data)
npx prisma migrate deploy

# 3. Confirm zero drift
npx prisma migrate status
npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script
```

### Production Neon — Safe Apply (When Ready in Phase 3)
1. Create a **Neon test branch** from production first and test the exact steps there.
2. Check `_prisma_migrations` and existing tables/orphan rows (especially `recordings` and `conversations`).
3. If `20261030154441_add_meeting_chat_and_reactions` is marked failed, resolve it as rolled back:
   ```bash
   npx prisma migrate resolve --rolled-back "20261030154441_add_meeting_chat_and_reactions"
   ```
4. Run `npx prisma migrate deploy` using the **direct** (non-pooler) Neon connection URL.
5. Verify with `npx prisma migrate status` and row count checks.

---

## 7. Mapping to P0 Acceptance Criteria (`P0-01`)

| Criterion | Status |
|---|---|
| `prisma migrate deploy` succeeds from an empty PostgreSQL DB (0 errors) | ✅ Verified in `mig_test_fresh` |
| `prisma validate` passes | ✅ Verified |
| `AccountStatus` enum applied & legacy data preserved | ✅ Verified in `mig_test_legacy` (`active`/`suspended`/`deleted` → enum) |
| Missing FK constraints on existing columns enforced | ✅ Verified (`26` FKs; orphan insert rejected; `SET NULL`/`CASCADE` verified) |
| Redundant duplicate indexes removed | ✅ Verified (`0` redundant, `3` unique `*_key` preserved) |
| `DIRECT_URL` + `googleId`/D5/D8/`Meeting.workspaceId` columns | ⏳ Deferred cleanly to next Phase 0 tasks (Auth & Meetings hardening + Neon env setup) |

---

*Stopping here as requested. No database mutations were executed on `public` and no other backend modules were modified. Awaiting approval to proceed (and confirmation on applying the 3 verified migrations to local `meetora` `public`).*
