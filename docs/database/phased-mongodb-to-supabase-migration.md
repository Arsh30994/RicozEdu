# Phased MongoDB to Supabase PostgreSQL migration

## Current state

- Express + MongoDB is the active production runtime for identity mapping, tenant memberships, student operations, configuration, imports and privacy records.
- Supabase Auth is the credential and token provider.
- The Supabase PostgreSQL project has the RicozEdu `ricoz` schema, 140 domain tables, 17 applied schema/security migrations and forced RLS on all domain tables.
- The NestJS + PostgreSQL/Redis modules are legacy and are not mounted by the active Express API.
- The local example `MONGODB_URI` and `DATABASE_URL` point to localhost. They are development values, not the production database connection strings.

## Non-negotiable migration rules

1. Migrate one tenant and one domain phase at a time.
2. Use a durable `legacy_id_map` to map Mongo collection/ObjectId pairs to PostgreSQL table/UUID pairs. Never cast a 24-character ObjectId to UUID.
3. Keep one authoritative writer for each aggregate. Do not dual-write MongoDB and PostgreSQL.
4. Backfill first, compare, then switch the API repository for that domain. Keep the MongoDB snapshot read-only through the rollback window.
5. Preserve timestamps, status history, role assignments, consent records and audit provenance.
6. A failed preflight, orphan check, RLS test or checksum comparison blocks cutover.
7. Migration credentials use the privileged migration role only. Runtime requests use the least-privileged application role and transaction-local tenant/user context.

## Read-only preflight

Run this from a trusted machine that can reach both the source MongoDB and target Supabase PostgreSQL:

```bash
pnpm --filter @ricozedu/api migrate:legacy:preflight -- --tenant <mongo-tenant-object-id> --dry-run
```

The command reports counts, missing membership users, duplicate student-number groups and target migration-control/RLS readiness. It does not copy, update or delete records. The local example URI only checks local development data; use the production source URI through a protected one-off migration environment for a real inventory.

## Phases

### Phase 0 — release and source inventory

- Fix the frozen pnpm lockfile mismatch and pass CI before deployment.
- Confirm the production MongoDB URI, database name, collections, counts, indexes, backups and restore procedure.
- Confirm Supabase Auth providers, redirect URLs, publishable key and server-only secret key.
- Confirm the Supabase PostgreSQL connection string and pooler/direct connection choice.
- Run the migration preflight and store a timestamped report; do not write data yet.

### Phase 1 — tenancy and identity

- Create one deterministic mapping for each Mongo tenant, user, membership, campus and institution.
- Create PostgreSQL tenant and institution rows before any tenant-owned child records.
- Map user profile to `persons`, Supabase Auth UUID to `users.supabase_auth_user_id`, and memberships to `user_memberships` plus role bindings.
- Map `owner/admin` to TenantAdmin, `faculty` to Instructor and `student` to Student. Finance and guardian roles require explicit target role/permission mappings; do not silently map them to unrelated roles.
- Preserve legacy Argon2 hashes during the transition. Supabase Auth identities are linked only after a verified sign-in or a deliberate credential migration flow.
- Compare source/target counts, email uniqueness, active membership counts and role assignments.

### Phase 2 — student lifecycle and school configuration

- Map student documents to `persons` and `student_memberships`; map embedded status history to `student_status_history`.
- Map campuses and academic periods before grade/section assignments.
- Keep school grades/sections distinct from higher-education programmes/courses.
- Validate duplicate student numbers, missing campus references, orphaned status-history entries and invalid status transitions.

### Phase 3 — higher-education academics

- Migrate faculties, departments, programmes, programme versions, courses, curriculum versions, prerequisites, academic years/terms, registrations, credit ledgers and progression rules in dependency order.
- Validate published-version immutability, prerequisite evaluation and degree-progress parity against the existing academic engine.
- Keep NEP/ABC and board rules configurable and versioned. Verify regulatory rules against current official guidance before activation.

### Phase 4 — learning and assessment

- Migrate course spaces, learning resources, assignments, submissions, quizzes, question banks, attempts, marks, gradebook and learning outcomes.
- Keep assessment calculation separate from publication. Results become visible only after authorized publication.
- Import QTI packages only after schema, media and scoring validation.

### Phase 5 — finance

- Migrate fee heads, fee structures, invoices, charges, concessions, payment intents, receipts, refunds and reconciliation history.
- Reconcile totals in minor currency units. Never infer that a payment succeeded from a browser redirect.
- Require provider webhook signature verification, idempotency and settlement reconciliation.

### Phase 6 — AI knowledge and learning history

- Re-ingest approved source documents and regenerate chunks/embeddings rather than blindly copying stale vector indexes.
- Preserve source metadata, document versions, approvals, retention and deletion status.
- Rebuild retrieval indexes per tenant/course; verify that cross-tenant and unauthorized course content never appears in retrieval.
- Import conversation history only when retention and privacy policy permit it.

### Phase 7 — cutover and decommission

- Switch reads and writes for one domain behind a server-side feature flag.
- Run shadow comparisons without duplicate writes.
- Observe errors, latency, authorization denials and reconciliation for an agreed period.
- Keep a tested rollback path to the read-only Mongo snapshot.
- Decommission MongoDB only after every domain, export and integration has passed acceptance and the retention window has expired.

## Migration control tables

Migration 016 adds private `ricoz.legacy_id_map` and `ricoz.migration_runs` tables. They are owned by `ricoz_migrator`, protected by RLS, and unavailable to `ricoz_app`. They store mapping/progress metadata, not user-facing data. Do not expose them through the Supabase Data API.

## Environment contract

Development:
- `MONGODB_URI=mongodb://localhost:27017/ricozedu`
- `DATABASE_URL=postgresql://postgres:your-password@localhost:5432/ricozedu`
- `DATABASE_MIGRATE_URL=postgresql://postgres:your-password@localhost:5432/ricozedu`
- `REDIS_URL=redis://localhost:6379`

Production:
- `DATABASE_URL` is the optional Express PostgreSQL pool connection. Set `REQUIRE_SUPABASE_DATABASE=true` only after the pool and RLS-scoped transaction checks pass; the default is compatibility mode.
- `MONGODB_URI`: existing production Mongo connection during the transition.
- `DATABASE_URL`: Supabase PostgreSQL runtime connection string.
- `DATABASE_MIGRATE_URL`: Supabase migration connection string, server-side only.
- `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`: Supabase Auth config; secret key is API-only.
- JWT bootstrap/session secrets must be freshly generated per environment; never reuse the example values.

Do not put production credentials in Git, pull-request comments, chat, or `NEXT_PUBLIC_*` variables.
