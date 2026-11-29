# Supabase Auth rollout

## Current architecture

- Supabase Auth owns passwords, access tokens, refresh tokens, and Google OAuth.
- The Express API validates every bearer token against Supabase Auth before mapping the verified email / Supabase UUID to the existing RicozEdu MongoDB user.
- MongoDB remains the application-data source during this migration phase: tenant memberships, roles, student records, and operational configuration are not copied or deleted by the authentication rollout.
- A user's first password login verifies the existing Argon2 password, provisions a confirmed Supabase Auth identity using the server-only Supabase secret key, and stores the resulting Supabase UUID on the existing MongoDB user record.
- Google sign-in is initiated by Supabase Auth in the browser. The API only accepts a verified Supabase identity and requires it to match an active RicozEdu account.

## Required environment variables

API host (server-side only):
- SUPABASE_URL=https://iijakhprwhxbzbfgzhvf.supabase.co
- SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
- SUPABASE_SECRET_KEY=sb_secret_... (never expose this to the browser)

Next.js browser:
- NEXT_PUBLIC_SUPABASE_URL=https://iijakhprwhxbzbfgzhvf.supabase.co
- NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...

The publishable key is safe for browser use when paired with appropriate RLS. The secret key must only exist in the API deployment's secret manager. Never put it in a NEXT_PUBLIC variable or commit it.

## Supabase Dashboard configuration

1. Enable Email provider.
2. Enable Google provider and configure its OAuth client credentials in Supabase Auth.
3. Add the deployed web origin and http://localhost:3000/login to the Auth redirect URL allow-list.
4. Set production site URL to the deployed RicozEdu web origin.
5. Configure rate limits, email templates, SMTP, and MFA policy before production launch.

## Phased rollout

1. Deploy API environment secrets and install dependencies.
2. Deploy API and web code from feat/supabase-auth-phased.
3. Existing password accounts are migrated on their first successful login. A failed legacy password check never provisions or links an identity.
4. Google users must already have an active RicozEdu MongoDB user/membership. Supabase Auth does not grant institution access by itself.
5. Verify login, refresh, logout, Google OAuth, unlinked-account denial, and tenant membership authorization.
6. Only after the Auth phase is stable should student, academic, fee, and AI domain records move from MongoDB to PostgreSQL in separate migrations.

## PostgreSQL connection

Set SUPABASE_DATABASE_URL on the API host using the connection string from Supabase Dashboard > Connect. Use the server-side connection string only; never put it in a NEXT_PUBLIC variable. The Express API creates a bounded pg pool and exposes its connectivity in /health. Set REQUIRE_SUPABASE_DATABASE=true in environments where PostgreSQL availability must gate readiness. The API's tenant transaction helper switches to the NOBYPASSRLS ricoz_app role and sets transaction-local tenant/user context. Its tenant argument must be a PostgreSQL UUID; the current MongoDB tenant ObjectIds are not interchangeable.

## Database rollout status

The Supabase project has the RicozEdu PostgreSQL migrations 000–015 applied. All 140 RicozEdu tables have FORCE ROW LEVEL SECURITY enabled; global identity/reference tables have explicit self-only or read-only policies, and the application role has no access to the migration ledger. The application runtime still uses MongoDB for its operational records. The Express API now has an optional Supabase PostgreSQL connection pool and RLS-scoped transaction primitive, but the existing student/configuration routes still use MongoDB. PostgreSQL is not yet the active Express repository/data-access layer. Do not remove MongoDB or switch application writes until domain-by-domain backfills, UUID tenant mapping, RLS integration tests, and rollback procedures are complete.

The deployed Supabase schema uses ricoz for RicozEdu domain tables. Keep API exposure restricted; browser clients should not query this schema directly. All domain access must pass through the API and tenant-scoped transactions.
