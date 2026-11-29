# RicozEdu unified institutional platform

## Product thesis

RicozEdu combines institutional administration, academic operations, learning delivery, and evidence-grounded AI around one institution context, one identity system, one authorization model, and shared student/course/assessment records. It is not a collection of disconnected ERP, LMS, and chatbot products.

The approved RicozEdu visual system remains the product shell: charcoal surfaces, deep red primary actions, warm neutral text, clear role-based navigation, and accessible contrast. New domains must extend the existing Next.js console and app shell rather than introduce a second design system.

## What to learn from the market

| Reference | Adopt the underlying strength | Do not copy |
| --- | --- | --- |
| OpenEduCat | Breadth of institutional workflows and role-aware modules | Its Odoo data model or module UI |
| Classivo | Configurable Indian school processes, grading presets, timetable and fee workflows | Hard-coded board rules or assumptions that every school is identical |
| Moodle | Course structure, learning resources, assignments, quizzes, gradebook and extensibility | A separate LMS identity and roster |
| DeepTutor | Personalized tutoring, learning paths, session continuity and agent/tool boundaries | Unbounded agents or autonomous institutional actions |
| RAG AI Tutor | Ingestion pipeline, hybrid retrieval, source citations and course-scoped evidence | Treating generated text as authoritative policy |
| 1EdTech | Standards-based identity, roster, assessment and learning-tool interoperability | Claiming conformance before implementing and testing each profile |

## Shared platform kernel

1. **Identity:** Supabase Auth owns credentials, sign-in, session refresh and provider identities. RicozEdu maps the verified Supabase UUID to a domain user.
2. **Institution tenancy:** every request resolves one active institution/workspace from the authenticated membership. A client-supplied tenant ID is only a selector; the server verifies membership and scope.
3. **Authorization:** role templates plus additive permissions and resource scopes are evaluated server-side. The same authorization contract applies to administration, learning, AI, exports and integrations.
4. **Canonical people and learner records:** a person can be a student, guardian, faculty member or administrator without creating unrelated identities. Student lifecycle and programme enrolment remain distinct.
5. **Academic configuration:** school grades/sections and higher-education programmes/courses use distinct models, with configurable policy and grading engines.
6. **Audit and workflow:** sensitive transitions, publication, imports, fee adjustments and AI-assisted drafts are traceable. High-stakes decisions remain human-approved.
7. **Events and integrations:** domain events/outbox records connect notifications, analytics, external LMS tools and reporting without cross-module database writes.

## Bounded domains

- Institutional core: institutions, campuses, departments, people, admissions, memberships, roles, consent, audit and data-subject requests.
- School operations: academic years/terms, grades, sections, attendance, timetable, assessments, results, guardian access and fees.
- Higher education: faculties, departments, programmes, curriculum versions, course catalogues, offerings, registrations, credits, progression and transcripts.
- Learning: course spaces, resources, assignments, submissions, quizzes, gradebook and learner progress.
- AI learning: approved-document ingestion, hybrid search, citations, tutor conversations, study artifacts, teacher tools and bounded academic read tools.
- Finance: fee structures, invoices, concessions, payment intents, receipts, reconciliation and exports.
- Interoperability: LTI 1.3, OneRoster, Edu-API, QTI, Caliper and institution-specific UDISE+ export adapters.

## AI evidence and safety contract

- Retrieve only from approved documents and records the requesting user can access.
- Apply tenant, institution, course and user filters before ranking retrieved evidence.
- Prefer hybrid lexical + semantic retrieval with reranking; return document/page/section citations.
- If evidence is missing or stale, say so instead of filling gaps from model knowledge.
- Keep a provenance record for each answer: source IDs, versions, retrieval time, tool calls and model/provider.
- AI can draft feedback, summaries, lesson plans and suggested adjustments. It cannot autonomously publish grades, alter attendance, approve admissions, grant concessions or make disciplinary decisions.

## Delivery boundaries

The active production API is currently Express + MongoDB. NestJS + PostgreSQL/Redis contains valuable academic and AI modules but is not mounted by the active Express service. Do not represent those routes as production endpoints until they are migrated behind the active Supabase Auth identity and tenant authorization contract.

The Supabase PostgreSQL schema is provisioned and RLS-hardened, including private migration control tables. MongoDB remains the operational source of truth until each domain has passed a tenant-scoped backfill, parity checks, RLS tests and a controlled cutover. No dual-write period is permitted for the same aggregate.

## Release gates

- Cross-tenant object-ID swap tests for every new route.
- Permission matrix tests for owner, admin, faculty, finance, guardian and student.
- Migration preview counts, orphan checks, deterministic ID mapping and sample record checksums.
- RLS positive and negative tests using the application role, not the database owner.
- AI citation coverage and permission-filter tests.
- Accessibility and visual regression checks against the existing RicozEdu shell.
- Backup/restore rehearsal and rollback plan before production data cutover.
