# VAXI Supabase backend and Vercel frontend

## Current project status

- Supabase project: `Vaxi-OS`
- Project ref: `htsiemxrslrznhqyrsmd`
- API URL: `https://htsiemxrslrznhqyrsmd.supabase.co`
- VAXI migrations 001–010 are applied to the project.
- The Supabase security advisor currently reports no security warnings.
- Vercel project `vaxi-os` is connected to `ntamauwe-cmyk/Vaxi-OS` on `main`.
- The Next.js frontend has a READY production deployment at [https://vaxi-os.com](https://vaxi-os.com).
- No VAXI Supabase Edge Functions or hosted NestJS API endpoint are deployed yet. Live API and sign-in flows are not available.

## Data access and identity boundary

The current API source is the NestJS gateway under `backend/`. It verifies OIDC tokens, maps verified identities to VAXI users, selects the authorized tenant, and establishes request-scoped database identity for the database policy helpers. Do not place a Supabase service-role/secret key or a database password in browser code or a `NEXT_PUBLIC_*`/client-exposed variable. A publishable key alone does not provide the identity and tenant context required by the current RLS policies.

The Next.js home page reads `VAXI_API_BASE` (default `/api/v1`) and the OIDC settings `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_AUDIENCE`, `OIDC_RESOURCE`, `OIDC_SCOPE`, and `OIDC_REDIRECT_URI`. Do not set these to placeholders. The frontend can be connected after a compatible VAXI API endpoint and the selected OIDC client are deployed and configured.

## Remaining deployment work

1. Deploy the VAXI API and its required runtime services on the user-selected Supabase/Vercel target while preserving the existing tenant security model and supported transports.
2. Configure production database connectivity, authentication, model-provider secrets, file scanning, vector search, telemetry, and remaining service dependencies.
3. Set the Vercel frontend's `VAXI_API_BASE` and OIDC variables to verified production values.
4. Configure the Supabase Auth/identity integration and production redirect allow-list to match `https://vaxi-os.com` once the OIDC design is implemented.
5. Verify sign-in, tenant/workspace isolation, Academy enrollment/progress, and backend health against the deployed services before inviting users.

## Migration status

The forward migration chain through `database/migrations/010_vaxi_supabase_function_hardening.sql` is applied to the live Supabase project. Migrations include the VAXI application schema, tenant RLS, event streams, Academy paths/authoring, and function security hardening. Production backups, restore rehearsal, load/performance review, and rollback procedures still need verification.

Do not use setup instructions or schema from other products in this VAXI project.
