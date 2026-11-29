# Unified platform API contract

All endpoints are versioned under `/v1`. Authenticated tenant routes require a Supabase Auth bearer token and an `X-Tenant-Id` header. The server resolves the user's active RicozEdu membership and enforces role, permission and resource scope. Never trust a tenant ID, role, student ID or permission supplied in a request body.

## Active Express endpoints

| Domain | Method | Endpoint | Purpose |
| --- | --- | --- | --- |
| Health | GET | `/health` | Process and MongoDB readiness |
| Auth | POST | `/v1/auth/login` | Legacy-password bridge that provisions/uses a Supabase Auth identity |
| Auth | POST | `/v1/auth/refresh` | Rotates the Supabase refresh token |
| Auth | POST | `/v1/auth/logout` | Revoke the Supabase Auth session |
| Identity | GET | `/v1/me` | Current authenticated profile |
| Identity | GET | `/v1/me/memberships` | Workspaces the user can enter |
| Tenancy | GET | `/v1/tenants/current` | Current tenant context |
| Administration | GET/POST | `/v1/students` | Tenant-scoped student list and create |
| Administration | GET | `/v1/students/:id` | Student detail |
| Administration | PATCH | `/v1/students/:id/status` | Audited lifecycle transition |
| Administration | GET | `/v1/dashboard/summary` | Current operational summary |
| Configuration | GET/PATCH | `/v1/institution/settings` | Institution configuration |
| Access | GET | `/v1/memberships` | Tenant memberships |
| Access | PATCH | `/v1/memberships/:id` | Role, status and additive permission update |
| Privacy | GET/POST | `/v1/privacy/consents`, `/v1/privacy/requests` | Consent history and subject-rights requests |
| Imports | POST/GET | `/v1/imports/students` | Preview, validate and commit student CSV imports |
| Platform | GET | `/v1/platform/capabilities` | Tenant-specific module manifest and role-aware visibility |
| Platform | GET | `/v1/platform/integrations` | Admin-only integration readiness; never returns secret values |

## Domain endpoint target

These are the target contracts for the unified platform. They must be implemented in the active API before being advertised as live.

### Academics

- `GET/POST /v1/academics/academic-years`
- `GET/POST /v1/academics/terms`
- `GET/POST /v1/academics/grades` and `/sections` (school)
- `GET/POST /v1/academics/programmes`, `/courses`, `/curricula` (higher education)
- `POST /v1/academics/registration/check`
- `GET /v1/academics/progress`
- `POST /v1/academics/grade-schemes` and `/grade-schemes/:id/publish`

### Learning

- `GET/POST /v1/learning/courses`
- `GET/POST /v1/learning/courses/:courseId/resources`
- `GET/POST /v1/learning/courses/:courseId/assignments`
- `POST /v1/learning/assignments/:assignmentId/submissions`
- `GET/POST /v1/learning/courses/:courseId/quizzes`
- `POST /v1/learning/quizzes/:quizId/attempts`
- `GET /v1/learning/gradebook`
- `GET /v1/learning/progress`

### Assessment and finance

- `GET/POST /v1/assessments`
- `POST /v1/assessments/:assessmentId/marks`
- `POST /v1/assessments/:assessmentId/publish` (sensitive authorization + audit)
- `GET/POST /v1/finance/fee-structures`
- `POST /v1/finance/invoices`
- `POST /v1/finance/adjustments/:id/approve` (human approval only)
- `POST /v1/finance/payment-intents`
- `POST /v1/finance/webhooks/:provider` (provider signature verification + idempotency)

### AI learning

- `POST /v1/ai/documents` and `/v1/ai/documents/:id/approve`
- `POST /v1/ai/chat` and `/v1/ai/chat/stream`
- `GET /v1/ai/conversations` and `/v1/ai/conversations/:id`
- `POST /v1/ai/study-artifacts/flashcards`, `/quiz`, `/revision-plan`
- `POST /v1/ai/teacher/lesson-plan`, `/rubric`, `/feedback-draft`

AI endpoints must return source IDs, source versions, retrieval metadata and confidence/evidence status. Every query is filtered by the user's authorized tenant/course scope before retrieval.

### Interoperability

- `POST /v1/integrations/lti/launch` — OIDC login initiation and LTI 1.3 launch validation.
- `POST /v1/integrations/lti/deep-link` — validated deep-link response.
- `GET/POST /v1/integrations/oneroster/ims/oneroster/v1p2` — scoped OneRoster resources.
- `POST /v1/integrations/qti/import` and `/export` — validated QTI packages.
- `POST /v1/integrations/caliper/events` — signed, rate-limited activity ingestion.
- `GET /v1/exports/udise-plus` — permissioned, versioned institution export.

## API behavior requirements

- Use Zod request schemas with strict unknown-field rejection.
- Use pagination and bounded list limits; no unbounded collection reads.
- Use `Idempotency-Key` for writes that may be retried.
- Return stable error codes, correlation IDs and non-sensitive error messages.
- Every mutation writes an audit event and, where asynchronous, an outbox event in the same transaction.
- Sensitive operations require recent/step-up authorization where supported.
- Keep external callbacks separate from authenticated user routes; validate signatures and replay windows.
- Do not publish an endpoint as active until it has contract, authorization, cross-tenant and integration tests.
