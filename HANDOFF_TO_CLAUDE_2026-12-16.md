# VAXI OS build handoff — 16 December 2026

## Takeover point

Continue the existing VAXI OS project. Do not restart, replace its architecture, or add a new provider without explicit user direction. The user has stated they do not want Redis and prefers services from providers already selected. The live backend is Supabase PostgreSQL and the web/API host is Vercel. The approved master directive and `VAXI_BUILD_SEQUENCE.md` remain the source of truth.

Repository: `ntamauwe-cmyk/Vaxi-OS`  
Working branch: `vaxi-entra-multitenant-signin`  
Production branch: `main`  
Supabase project: `htsiemxrslrznhqyrsmd`  
Vercel projects: `vaxi-os`, `vaxi-os-api`

## Immediate blocker and exact current state

Redis removal was started, but is incomplete. Changes on the working branch removed Redis client construction and rate-limit storage from `backend/src/data-plane.module.ts` and `backend/src/app.module.ts`, removed the Redis token from `backend/src/tokens.ts`, removed the Redis health probe, and began changing research feed caching. To make the API compile past missing-token errors, the token was reintroduced with a null provider. The research module now uses an in-process `Map` for feed item selection, which is not durable or shared across Vercel instances. Model usage budgets still use Redis APIs and currently receive a null Redis client, so model usage and generation budgets are unavailable.

The last Vercel API deployment `dpl_AwT3e9JfW5rPoAHcgaZQGmfbASGU` reached READY for commit `1bcea3424a00c257638edadfa95f2fab106df5ca`. However, live requests to both `/api/v1/health/live` and `/api/v1/health/ready` through the stable API alias returned HTTP 503 with only `{"status":"unavailable"}`. Treat this deployment as broken. Do not report the Redis change as finished or production-ready.

Earlier failed attempts and diagnostics:
- Deployment `dpl_7YWUEXU3F34hvKgokNF8XvJuBLQe` failed TypeScript build due to leftover Redis references in `data-plane.module.ts`, `research.service.ts`, plus imports in `model-gateway.service.ts`.
- Deployment `dpl_C4vs2uwfzGGMmk2MWdYCEsNZvTmg` failed due to removed `entries` and stale `this.redis` references in `research.service.ts`.
- Deployment `dpl_9X3vswHFkawpfoBBEjYUqmYjMJHL` failed because `research.service.ts` still referenced `this.redis`.
- The latest deployment built successfully but serverless initialization/runtime returns 503. Inspect Vercel runtime logs before any further edits.

## Ordered guide status

Statuses below distinguish existing source and external verification. They do not mean each stage is complete.

| # | Guide stage | Status | Completed | Outstanding |
|---:|---|---|---|---|
| 1 | System Architecture | In progress | Source includes tenant-scoped domain events, CQRS activity stream, CI migration checks, AKS/Istio deployment sources. Supabase + Vercel previews have existed. | Production API currently returns 503. Independent microservice boundaries, distributed architecture, and production tenant isolation are not verified. |
| 2 | Application Architecture | In progress | Next.js/React app shell, command center, responsive styling, dark/light settings, reduced motion, installable shell, local drafts. | Full React conversion, accessibility review, complete localization, offline sync conflict resolution, production PWA verification. |
| 3 | Infrastructure Design | In progress | Compose/Terraform/Helm/workflow sources and CI validation. Supabase project and Vercel site exist. | Local Compose not run. Resolve current API failure; configure required services compatible with user's existing providers; verify backup, scaling, recovery. |
| 4 | UX/UI Design | In progress | VAXI branding, Command Center, product views, account walkthrough, studio/agent node UI, progress page, Academy pages. | Full screen-by-screen responsive and accessibility audit. |
| 5 | Database Design | In progress | Supabase migrations 001–010 reported applied; RLS enabled and advisor clear; PostgreSQL API connection previously returned OK. | Verify latest API deployment DB health, runtime tenant-role behavior, backup/retention/performance/rollback. New DB schema work may be needed to replace Redis budgets and research cache. |
| 6 | API Design | In progress / blocked | NestJS API source with REST/GraphQL/WebSocket/gRPC foundations, OIDC guard, identity/workspaces, model gateway, knowledge, Academy, training configuration, agents, evaluation, analytics, marketplace, research. Prior preview returned 200 live, 401 on protected routes, PostgreSQL OK. | Current stable API alias returns 503. Replace all Redis-dependent budgets and caches with Supabase-backed durable storage, or safely disable the affected features. Then build, deploy, and verify. Training execution, billing, full marketplace and live integration remain. |
| 7 | Security Design | In progress | OIDC/JWKS verification, PKCE browser flow, tenant roles/RLS, validation, CORS/CSP, audit events and security headers in source. Entra multi-tenant issuer validation corrected. | Latest runtime verification; production OIDC; MFA/SSO enforcement; key lifecycle, durable audit retention, edge protection, independent review. |
| 8 | Multi-Agent Design | In progress | Tenant-scoped graphs, 8 templates, 12 node types, prompt-only execution source. | Tool adapters, sandboxing, durable orchestration, approval gates, remaining agent paths. |
| 9 | AI Orchestration Design | In progress | Selected-model call, budget reservation source, usage accounting, judge consensus endpoints. | Restore budgets without Redis, then intent routing, provider failover, tools, safety review, complete end-to-end orchestration. |
| 10 | Data Flow Design | In progress | Source paths for RAG, model calls, agents, training configuration, research, marketplace review, analytics and tenant events. | Runtime cross-service verification, training execution, transactions/revenue, research persistence replacement. |
| 11 | Deployment Design | In progress | Vercel frontend/API previews and CI build infrastructure source. Production web is reported READY at vaxi-os.com. | Current API 503 must be fixed. Verify production secrets, telemetry, release/rollback, scaling and recovery. |
| 12 | Testing Framework | In progress | Prior 23 workspace and 13 backend tests, builds, CI infrastructure checks reported passing. | Add/run the requested build validation for the Redis replacement, integration, tenancy, security, provider and deployment paths. Recent deployments have shown tests/builds must be rerun after changes. |
| 13 | Monitoring Framework | In progress | OpenTelemetry and analytics instrumentation in source. | Runtime OTLP, SLOs/alerts/dashboards, calibrated quality, cost/revenue metering. |
| 14 | Governance Framework | In progress | Model-judge consensus source, cited research artifacts, marketplace review gating. | Human review queue, rights/source/bias/policy controls, lifecycle governance and full audit. |

## Required next actions

1. Inspect Vercel runtime logs for `dpl_AwT3e9JfW5rPoAHcgaZQGmfbASGU` to identify the 503 initialization cause.
2. Fetch every current Redis reference on this branch, especially `backend/src/models/model-gateway.service.ts`, `backend/src/research/research.service.ts`, `backend/src/app.module.ts`, health code, `tokens.ts`, package files, Compose and checklist.
3. Implement persistent, tenant-safe model-budget accounting and research-feed selection with Supabase/PostgreSQL migrations and RLS where appropriate. Do not use an in-memory map as the final multi-instance solution.
4. Remove Redis package/config/health references only after those replacements work. Preserve rate limiting, quotas, and research behavior.
5. Run API build and relevant tests. Fix all errors before deployment.
6. Deploy a Vercel staging preview, then verify health, PostgreSQL, protected 401 behavior, model budget API, research feed selection, and authenticated workspace paths as credentials permit.
7. Update `VAXI_BUILD_SEQUENCE.md` checklist and stage status with evidence. Do not change unrelated scope or mark an entire stage complete from a preview check.

## User communication

The user expects visible progress, concise updates, and continuation through each step without repeatedly handing routine setup back to them. State the active guide stage and actual action being taken. Be direct about failures. Do not say the Redis replacement or API is complete until the deployment and affected routes pass.
