# VAXI Supabase backend and Vercel frontend

## Current project status

- Supabase project: `Vaxi-OS`, ref `htsiemxrslrznhqyrsmd`, API URL `https://htsiemxrslrznhqyrsmd.supabase.co`.
- VAXI migrations 001–015 are applied to the project (see `VAXI_BUILD_SEQUENCE.md` for what each added and the evidence).
- Vercel project `vaxi-os` serves the Next.js frontend at [https://vaxi-os.com](https://vaxi-os.com).
- Vercel project `vaxi-os-api` serves the NestJS API at `https://vaxi-os-api.vercel.app/api/v1`. `/health/ready` reports PostgreSQL, pgvector, source storage and file scanning.
- Everything runs on Supabase and Vercel: PostgreSQL with RLS (API transactions run as the non-bypass `vaxi_api` role), pgvector for knowledge search, source files in `knowledge_source_objects`, provider keys in Supabase Vault, rate limits and budgets in PostgreSQL. Microsoft Entra provides sign-in only. Redis, Qdrant, Elasticsearch, Azure Blob/Key Vault and ClamAV are not used.
- Still needed before inviting users: an embeddings provider key (`VAXI_EMBEDDING_API_URL`, `VAXI_EMBEDDING_API_KEY`, `VAXI_EMBEDDING_MODEL`, `VAXI_EMBEDDING_DIMENSIONS`), a signed-in end-to-end check with a real Entra token, and verified backups and restore.

## Data access and identity boundary

The current API source is the NestJS gateway under `backend/`. It verifies OIDC tokens, maps verified identities to VAXI users, selects the authorized tenant, and establishes request-scoped database identity for the database policy helpers. Do not place a Supabase service-role/secret key or a database password in browser code or a `NEXT_PUBLIC_*`/client-exposed variable. A publishable key alone does not provide the identity and tenant context required by the current RLS policies.

The Next.js home page reads `VAXI_API_BASE` (default `/api/v1`) and the OIDC settings `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_AUDIENCE`, `OIDC_RESOURCE`, `OIDC_SCOPE`, and `OIDC_REDIRECT_URI`. Do not set these to placeholders. The frontend can be connected after a compatible VAXI API endpoint and the selected OIDC client are deployed and configured.

## Remaining deployment work

1. Set the embeddings variables on `vaxi-os-api` (Production) so knowledge indexing and search can run.
2. Set the frontend's `VAXI_API_BASE` and OIDC variables to the verified production values and confirm sign-in through `https://vaxi-os.com`.
3. Verify sign-in, workspace isolation, Academy enrollment/progress, model provider registration (Supabase Vault secret named `vaxi-<tenant id without dashes>-<provider>-<alias>`), knowledge upload/index/search, and budgets with a real token.
4. Backups, restore rehearsal, load review and rollback procedures.

## Migration status

The forward migration chain through `database/migrations/015_vaxi_api_runtime_role.sql` is applied to the live Supabase project. Migrations include the VAXI application schema, tenant RLS, event streams, Academy paths/authoring, and function security hardening. Production backups, restore rehearsal, load/performance review, and rollback procedures still need verification.

Do not use setup instructions or schema from other products in this VAXI project.
