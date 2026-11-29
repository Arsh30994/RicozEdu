# Education interoperability strategy

RicozEdu will use 1EdTech standards as adapters around its canonical domain model, not as separate data silos.

| Standard | RicozEdu use | First implementation boundary |
| --- | --- | --- |
| LTI 1.3 / LTI Advantage | Secure launch of external learning tools, deep linking, assignment/grade exchange | OIDC initiation, JWT validation, deployment/client registration, NRPS/AGS scopes |
| OneRoster 1.2 | K-12 organizations, users, classes, courses, enrollments and gradebook exchange | Versioned REST adapter with tenant-scoped service accounts and delta sync |
| Edu-API | Higher-education organizations, courses, people, enrollments and outcomes | Institution-scoped REST adapter and mapping registry |
| QTI 3 | Assessment item and test interchange | Import/export pipeline with schema validation and scoring parity tests |
| Caliper Analytics | Learning activity events for analytics | Signed event ingestion, event vocabulary mapping and consent/retention rules |
| UDISE+ | India-specific institution reporting/export | Versioned mapping to current official DCF/NMDS requirements; no direct write to government systems without approval |

## Security model

- Each integration registration belongs to one tenant and institution.
- OAuth clients, signing keys, issuer/audience, JWKS and redirect URLs are stored as secrets/configuration, never in source code.
- Service accounts receive narrow permissions and explicit scopes.
- All inbound payloads are schema-validated, rate-limited, replay-protected where relevant and recorded in audit logs.
- All outbound exports are permissioned, tenant-scoped and include a generation timestamp and schema version.
- Integration conformance is claimed only after the applicable profile's test suite passes.
