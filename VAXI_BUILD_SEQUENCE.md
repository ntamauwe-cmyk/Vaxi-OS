# VAXI OS — Ordered build sequence and requirements traceability

## Scope and source of truth

VAXI is the company brand and VAXI OS is the platform name. These are naming and visual-identity requirements only. The user's approved master AI platform build directive is the source of truth for all business, product, application, technical, infrastructure, cloud, database, API, security, AI, DevOps, roadmap, and delivery decisions. This document organizes that source directive into its stated order; it does not create an architecture or change a technical decision. The VAXI visual design is applied as a presentation layer.

The current project includes a Next.js 15 / React 19 workspace and a NestJS API foundation with tenant-scoped identity, Academy progress, knowledge ingestion, and vault-backed model generation. Passing local builds is not evidence that cloud services, credentials, database migrations, tenant isolation policies, or provider integrations have been deployed and verified. Do not label a capability complete until it has been implemented and verified against the approved requirements.

## Required sequence

Each numbered stage is a separate deliverable. Later stages retain the decisions and requirements of the approved master directive. Marking a stage as designed does not mean it is implemented or production-ready.

| Order | Required deliverable | Authoritative requirements | Current status |
|---:|---|---|---|
| 1 | System Architecture | Microservices, event-driven architecture, domain-driven design, CQRS, event sourcing, clean and hexagonal architecture, repository pattern, dependency injection, service mesh, API gateway, multi-tenancy, cloud-native design | The repository previously included an Azure/AKS Istio deployment path and its infrastructure checks passed CI; it was not deployed. The user selected Supabase for the backend and Vercel for the Next.js site. Supabase project `htsiemxrslrznhqyrsmd` is active; VAXI migrations 001–010 are applied and the Supabase security advisor returns no warnings. Vercel project `vaxi-os` is linked to `ntamauwe-cmyk/Vaxi-OS` on `main`; the production deployment is READY at `https://vaxi-os.com` (Vercel reports the domain verified). The public `vaxi-academy` Supabase Edge Function (version 2) is active and the production Academy UI has been verified loading all six published courses from Supabase. Only the read-only public curriculum is connected; the authenticated VAXI API, OIDC/runtime configuration, workspace flows, and their production verification remain outstanding. Tenant, training-job, agent, marketplace, knowledge-base, model-request, evaluation, Academy, and research lifecycle changes now append ordered tenant-scoped events; PostgreSQL sends commit-delayed wake-up notifications, and the tenant-scoped CQRS activity view/API reads the durable stream. GitHub Actions run 49233266582 applied the forward migration and passed RLS, Academy/research event projection, privacy, frontend/backend build, Terraform, Helm, and image checks. A deployed backend, independently deployable service boundaries, and production multi-tenancy verification remain outstanding. |
| 2 | Application Architecture | Front end: Next.js 15, React 19, TypeScript, Tailwind CSS, ShadCN UI, Material UI, Framer Motion, Redux Toolkit; responsive, accessible, PWA, dark/light, offline and multilingual | Next.js 15, React 19, TypeScript, Tailwind, Material UI, Redux Toolkit, Framer Motion, responsive styles, reduced-motion handling, installable manifest, and a local-draft offline shell are implemented; full React conversion, complete accessible component coverage, language translations, and production PWA verification remain in progress |
| 3 | Infrastructure Design | Deployable services, network boundaries, environments, compute, managed dependencies, scaling and recovery, following the approved stack | The selected live target is Supabase backend plus Vercel frontend. The VAXI Supabase project is active with migrations 001–010 applied; Vercel project `vaxi-os` is READY at `https://vaxi-os.com`. Compose, Terraform, Helm, and CI sources remain in the repo. Local Compose is unverified because Docker is unavailable; the authenticated VAXI API and remaining required production services are not deployed; the public read-only Academy catalog function is deployed and browser-verified. |
| 4 | UX/UI Design | Premium, dark-first AI operating-system experience; VAXI naming and visual identity are additive | VAXI Command Center and named domain screens, provider account walkthrough, role templates, model families, and all required agent node types are implemented in the front-end; complete screen and accessibility review remains |
| 5 | Database Design | PostgreSQL, Redis, Elasticsearch, one of Pinecone/Qdrant/Weaviate/Chroma, Azure Blob Storage | Ordered checksum-tracked migrations preserve the original schema and add knowledge ingestion, marketplace assets, tenant domain events, Academy level paths, and tenant-owned course/path authoring. Migrations 001–010 are applied to the live VAXI Supabase project; 24 public tables have RLS enabled, 73 policies are present, and the Supabase security advisor returns no warnings. Production runtime role behavior, performance, backup, retention, and rollback remain unverified. |
| 6 | API Design | NestJS/Node.js; GraphQL, REST, WebSockets, gRPC; specified domain services | The compiled NestJS gateway includes OIDC/workspaces, Key Vault-backed model generation and registration, malware-scanned knowledge ingestion and cited search, Academy progress and workspace-owned course/path authoring, training job configurations, prompt-only agents, model-judge evaluation, analytics, marketplace draft/review submission, and fixed-source research feed/artifact APIs. VAXI Studio sends positioned graph nodes and directed edges through the agent API. REST, GraphQL, WebSocket/gRPC foundations, validation, CORS, request IDs, and PostgreSQL-backed throttling are present. Runtime integrations, training workers, billing, full marketplace, and live Academy authoring verification remain incomplete. |
| 7 | Security Design | OAuth2, JWT, MFA, RBAC, SSO, zero trust, encryption at rest/in transit, audit logs, rate limiting, Cloudflare protection, Azure Key Vault | OIDC JWKS JWT verification, verified-identity sync, protected-by-default HTTP/GraphQL guard, tenant membership validation, owner-only workspace bootstrap, browser Authorization Code with PKCE, cryptographic ID-token checks, in-memory access-token handling, workspace selection/creation, explicit CSP connect origins, bounded CORS, strict validation, PostgreSQL-backed throttling, transaction-scoped tenant data helper, and role-based RLS policies are implemented in source. Live provider configuration and runtime verification remain outstanding; MFA/SSO policy enforcement, encryption/key management, durable audit service, Cloudflare, and independent security verification are incomplete |
| 8 | Multi-Agent Design | Research, coding, business, training, evaluation, marketing, sales, customer support agents | Compiled tenant-scoped agent graph CRUD, eight templates, twelve node types, and the drag/drop, reposition, connect, and graph persistence UI are present. Only low/standard-risk Prompt-only execution is enabled through the model gateway; tool adapters, sandbox, durable orchestration, approval service, and other execution paths remain incomplete. |
| 9 | AI Orchestration Design | Intent → classification → model → agent → tool → execution → evaluation → review → response | Selected-model generation, request/token budget reservation, provider call, usage audit, agent prompt runs, and two-to-four-provider judge consensus endpoints exist. Intent classification, automatic routing/failover, general tool execution, safety-policy orchestration, and end-to-end review remain incomplete. |
| 10 | Data Flow Design | End-to-end flow across users, model providers, agents, tools, training, knowledge, research, marketplace and analytics | Knowledge upload-to-cited-search, model registry-to-provider-response, prompt-only agent execution, training job configuration, research feed-to-cited draft, marketplace draft-to-review request, and audit-event analytics have source paths. Runtime cross-service verification and full training, transaction, event, and revenue data flows remain outstanding. |
| 11 | Deployment Design | Docker, Kubernetes, Helm, Terraform, GitHub Actions, Azure AKS, OpenTelemetry; CI/CD, canary, blue/green, autoscaling, disaster recovery | Docker/Compose, Terraform Azure foundation, Helm chart, GitHub Actions workflow, and OpenTelemetry SDK/exporter sources exist. GitHub Actions runs 14, 15, 16, and 18 passed frontend/backend builds, Terraform fmt/init/validate, Helm lint, and both container builds. Run 17 exposed a missing review DTO in the GitHub tree; the DTO was added and run 18 passed. Compose syntax passed; infrastructure was not provisioned. Azure login/deploy, live rollout, collector, canary/blue-green, recovery and scaling verification remain outstanding. |
| 12 | Testing Framework | Enterprise tests for required services, integrations, security, tenants, AI evaluation and release gates | All 23 workspace tests and all 13 backend tests pass; latest TypeScript check and production build pass. GitHub Actions run 18 validates frontend/backend builds, Terraform, Helm and container builds. Integration, security, tenant-isolation, provider, database, deployment and broader release-gate coverage remains unverified. |
| 13 | Monitoring Framework | OpenTelemetry plus usage, model, agent, learning, safety, revenue, quality and performance measures | OpenTelemetry SDK/exporter configuration and model, agent, training, and evaluation metric instrumentation exist. Tenant analytics now derives active/new memberships, learning progress, provider and agent failure rates, latency, and model-judge quality estimates from source records. Live OTLP, alerting/SLO dashboards, calibrated ground-truth quality, and cost/revenue metering remain unconfigured. |
| 14 | Governance Framework | Model and data governance, evaluation, safety, source validation, bias and hallucination review, judge consensus, human review, marketplace controls | Multi-provider judge consensus and risk/disagreement flags, citation-linked research drafts, and marketplace review-request gating exist. Human review workflow, bias/source/license controls, model/data lifecycle governance, moderation, and full governance audit remain incomplete. |

## Preview checklist status

This section is mirrored in the VAXI Command Center “Build progress” screen. A strike-through means the specific source-level item exists and the applicable local build/syntax/configuration check passed. It does not claim live infrastructure, provider credentials, external account onboarding, production behavior, or entire stage completion.

### 1. System Architecture — source of truth
- [x] ~~The approved architecture remains the source of truth; no architecture or technical decision was replaced.~~
- [x] ~~Tenant, training-job, agent, and marketplace lifecycle changes append ordered, tenant-scoped PostgreSQL domain events in the same transaction; notifications are emitted only after commit, and the authenticated VAXI activity stream reads bounded cursor-paginated workspace history.~~
- [x] ~~Add a tenant-scoped CQRS workspace-activity read projection over the append-only event stream, with a bounded authenticated cursor API at `GET /api/v1/tenants/activity`. API compilation and workspace TypeScript checks pass.~~
- [x] ~~Configure the approved AKS infrastructure to enable the Istio service mesh; the release workflow applies the cluster's active revision to the VAXI namespace, waits for web/API readiness, and fails deployment if Istio sidecars are missing.~~
- [x] ~~Apply the PostgreSQL migration chain in CI; verify tenant-scoped reads/writes, CQRS projection visibility, and that event notifications arrive only after commit. GitHub Actions run 25 passed.~~
- [x] ~~Validate the AKS Istio mesh profile, Helm chart, and web/API images in GitHub Actions run 26.~~
- [x] ~~Extend domain events to knowledge bases, model requests, and evaluations; apply the forward migration and verify event type acceptance plus tenant projection isolation in GitHub Actions run 28.~~
- [x] ~~Connect `ntamauwe-cmyk/Vaxi-OS` `main` to Vercel project `vaxi-os`; the first production deployment is READY and `vaxi-os.com` is attached with Vercel reporting the domain verified.~~
- [x] ~~Deploy the public VAXI Academy catalog Edge Function to Supabase; it serves published public course and learning-path reads through RLS.~~
- [x] ~~Verify the production browser-to-Supabase catalog response; the Vercel production Academy screen loads all six published courses from the active `vaxi-academy` Edge Function under RLS.~~
- [x] ~~Remove Redis from the API runtime: daily model budgets, research feed selection and rate limiting now use Supabase PostgreSQL (migration 011, applied to project `htsiemxrslrznhqyrsmd`; rate limiter behavior verified against the live database; `ioredis` removed; API build, 10 backend tests and 23 workspace tests pass).~~
- [ ] Deploy the authenticated VAXI API, configure OIDC, and verify authenticated workspace flows. A Vercel API preview is READY, its PostgreSQL readiness probe returns `ok`, and the connected VAXI web preview reaches Microsoft Entra sign-in. A signed-in workspace session and tenant flows remain unverified; production API/OIDC settings remain outstanding.
- [x] ~~Extend the durable tenant event stream and CQRS activity projection to Academy course/path/enrollment/project/assessment/completion and research run lifecycle changes; verify metadata-only payloads and isolation in PostgreSQL CI run 49233266582.~~
- [ ] Complete implementation conformance across all approved principles, including independently deployable microservice boundaries and production multi-tenancy.
- [ ] Full distributed architecture verification: service mesh, event-driven workflows, CQRS/event sourcing, and production multi-tenancy.

### 2. Application Architecture
- [x] ~~Next.js 15 / React 19 app shell, TypeScript typecheck, and production web build.~~
- [x] ~~Responsive VAXI command center shell, left navigation, assistant rail, and command search.~~
- [x] ~~Dark/light preference, reduced-motion styling, installable manifest, and local draft/offline behavior.~~
- [ ] Full React conversion of all legacy screens and state; complete accessible component/keyboard/screen-reader audit.
- [ ] Complete localization, offline sync conflict handling, and production PWA verification.

### 3. Infrastructure Design
- [x] ~~Compose configuration for PostgreSQL, Redis, Elasticsearch, Qdrant, Azurite, private ClamAV, migration runner, API, and web.~~
- [x] ~~Terraform sources for Azure resource group/network, AKS, ACR, Key Vault, Blob, and API workload identity.~~
- [x] ~~Helm chart and GitHub Actions deployment workflow sources.~~
- [x] ~~GitHub Actions runs 14, 15, 16, and 18 passed Terraform validation, Helm lint, web/API builds, and both container builds. Run 17 exposed a missing review DTO; it was added before run 18.~~
- [ ] Run Compose services and migrations; Docker daemon is unavailable in this environment.
- [x] ~~Provision the live VAXI Supabase database and connect the Next.js frontend to Vercel; the production site is READY at `vaxi-os.com`.~~
- [x] ~~Deploy and browser-verify the public read-only Academy Supabase Edge Function; production course catalog returns all six published courses.~~
- [ ] Deploy the authenticated VAXI API and remaining required services, configure OIDC, connect live workspace flows, and verify backup, scaling, and recovery. Preview web/API deployments are READY and PostgreSQL is connected. Redis, Elasticsearch, Qdrant, Azure Blob, and ClamAV are not configured in this Vercel preview; production OIDC and full runtime verification remain.

### 4. UX/UI Design and VAXI Branding
- [x] ~~VAXI / VAXI OS brand layer, Command Center, named product workspaces, account walkthrough, and dark-first UI.~~
- [x] ~~Agent role templates and required 12 workflow node types represented in the UI.~~
- [x] ~~Visual canvas supports drag/drop, node positioning, directed graph connections, and tenant API persistence.~~
- [x] ~~Research center feed selection, format/model selection, citation-linked draft output, and official manual-source links.~~
- [x] ~~Build progress preview page with this ordered checklist, strike-through states, and explicit remaining work.~~
- [x] ~~Academy preview verified at 390px mobile width without horizontal page overflow; mobile navigation and compact search remain in the viewport.~~
- [x] ~~VAXI-branded public certificate verification page with valid, invalid, loading, and unavailable states; learner links now open the verifier.~~
- [x] ~~Read-only Academy preview course links preserve preview mode and open the seeded lesson outlines without a live API.~~
- [ ] Complete UX, responsive, accessibility, and screen-by-screen requirement review.

### 5. Database Design
- [x] ~~Ordered checksum-tracked migration runner and forward migrations for core schema, knowledge security metadata, VAXI Market drafts, and tenant domain events.~~
- [x] ~~Academy learning paths cover beginner, intermediate, advanced, expert, and enterprise levels through forward migrations.~~
- [x] ~~Disposable PostgreSQL CI applies the Academy migration chain and checks researcher course/path authoring, learner author denial, public curriculum access, and cross-tenant draft isolation.~~
- [x] ~~Tenant RLS policies declared in migration source.~~
- [x] ~~Apply VAXI migrations 001–010 to the live Supabase project; verify RLS-enabled tables and clear Supabase security warnings.~~
- [ ] Verify production tenant-role behavior, performance, backup, retention, and rollback procedures.

### 6. API Design
- [x] ~~NestJS API compile, protected OIDC routes, REST/GraphQL/WebSocket/gRPC foundations, tenant event history, validation, request IDs, and throttling source.~~
- [x] ~~Tenant-scoped model registry/generation through Key Vault-backed routes, knowledge scan/index/search, Academy learning/progress, course and path authoring, certificate verification APIs, analytics, marketplace drafts, research feeds, and citation-linked artifact generation implemented in source.~~
- [x] ~~Verify deployed API liveness and protected-route enforcement. The live endpoint returns HTTP 200; `/api/v1/users/me` and `/api/v1/tenants` return HTTP 401 without a bearer token, as required.~~
- [ ] Run database-backed API and integration behavior with real dependencies, credentials, providers, and tenant memberships. The deployed preview health endpoint confirms PostgreSQL connectivity; authenticated identity/workspace integration remains unverified.
- [ ] Complete remaining training execution, billing, and full marketplace transaction/moderation APIs.

### 7. Security Design
- [x] ~~OIDC/JWKS token verification, browser PKCE, protected routes, tenant roles, validation, CSP/CORS, and request throttling source.~~
- [x] ~~Knowledge source quarantine, bounded upload, checksum, malware scan, tenant-bound indexing and citation recheck source.~~
- [ ] Runtime security and cross-tenant tests; enforce MFA/SSO policy, encryption/key lifecycle, durable audit/retention, edge protection, and independent review.

### 8. Multi-Agent Design
- [x] ~~Tenant-scoped agent draft/activation/run API and eight specialist templates, with prompt-only execution routed through the model gateway.~~
- [ ] Implement production tool adapters, sandboxing, durable orchestration, approval gates, and all specialist execution paths.

### 9. AI Orchestration Design
- [x] ~~Selected model routing, budget reservation, provider call, usage accounting, and evaluation endpoint foundations.~~
- [ ] Complete intent classification, policy routing, automatic model selection/failover, tool execution, safety review, consensus decisioning, and end-to-end orchestration.

### 10. Data Flow Design
- [x] ~~Knowledge upload-to-cited-retrieval and model registry-to-provider-response source paths.~~
- [x] ~~Research feeds are fixed-source, bounded, normalized, tenant/user-cached, and generate draft artifacts with source citations.~~
- [x] ~~Tenant activity analytics now derives membership activity, learning progress, provider/agent reliability, latency, and judge estimates from tenant records; marketplace draft/review-request flow remains.~~
- [x] ~~Workspace, training-job, agent, and marketplace aggregate changes persist versioned domain events atomically with their PostgreSQL writes.~~
- [ ] Verify cross-service flows at runtime; implement remaining training, marketplace delivery, education authoring, revenue/billing, and events.

### 11. Deployment Design
- [x] ~~Docker, Compose, Terraform, Helm, CI/CD workflow, and OpenTelemetry instrumentation/exporter source configuration.~~
- [x] ~~GitHub Actions runs 14, 15, 16, and 18 passed frontend/backend builds, Terraform fmt/init/validate, Helm lint, and both container builds. Run 17 exposed a missing review DTO; it was added before run 18.~~
- [x] ~~Create the Vercel `vaxi-os` project from GitHub `main`; verify the first production deployment reaches READY and attach `vaxi-os.com`.~~
- [ ] Deploy and configure the VAXI API and remaining runtime services; verify production secrets, telemetry, rollout/rollback, autoscaling, disaster recovery, and release strategy against the user's selected Supabase/Vercel deployment target.

### 12. Testing Framework
- [x] ~~All 23 workspace tests and 13 backend tests pass; Next production build, TypeScript typecheck, frontend JavaScript syntax check, NestJS compile, and Compose configuration validation pass.~~
- [ ] Add and execute integration, tenant isolation, security, provider, RAG, agent, training, evaluation, migration, runtime deployment, and broader release-gate coverage.

### 13. Monitoring Framework
- [x] ~~OpenTelemetry SDK/exporter setup and model, agent, training, evaluation metric instrumentation source.~~
- [x] ~~Tenant analytics endpoint and dashboard render available audit-event usage and operational aggregates.~~
- [x] ~~Tenant analytics derives member activity, learning progress, provider/agent failure rates, latency, and explicitly labeled model-judge quality estimates.~~
- [x] ~~Training start confirms indexed RAG source readiness; unavailable fine-tuning workers leave jobs draft and do not send data.~~
- [ ] Configure and verify live OTLP collection, alerting, dashboards, cost/revenue metering, SLOs, learning/safety/quality and performance coverage.

### 14. Governance Framework
- [x] ~~Evaluation endpoint obtains model-judge scores for required dimensions, computes consensus, and flags high disagreement/risk for human review.~~
- [x] ~~Marketplace assets remain drafts or pending review; publication and transactions stay gated.~~
- [x] ~~Research artifacts preserve citation links and are labeled as AI-generated drafts for human review.~~
- [ ] Build human review work queue, source/license approval, bias and policy controls, model/data lifecycle governance, marketplace moderation and audit workflows.

### Capability completion review

- [ ] **AI providers, model registry, benchmarking and routing** — Provider registry and configured generation routes are implemented for OpenAI, Anthropic, Gemini, DeepSeek, Mistral, xAI and Cohere; Azure OpenAI and Meta-compatible routes require operator configuration. Llama/Phi provider support, provider capability coverage, real benchmark suite, policy-based automatic selection, cost optimization and failover remain open.
- [ ] **Response review: accuracy, facts, hallucinations, bias, sources, safety** — Evaluation score fields and model-judge endpoint exist. Independent fact verification, calibrated hallucination detection, bias analysis and source/safety validators require real evaluator implementations and evidence.
- [ ] **GPT, Claude, Gemini and internal judges with consensus** — Configured model routes can be used for multi-provider consensus scoring. Internal judge, evaluator calibration, judge reliability and production policy are outstanding.
- [ ] **Education levels, courses, certifications, projects, assessments and learning paths** — Published courses span all five levels; learning paths, graded assessments/quizzes, workspace progress, adaptive recommendations, project submissions/reviews, certificate issuance and redacted verification are implemented in source. Course authoring and complete path lifecycle remain, and runtime verification needs PostgreSQL, VAXI API and OIDC configuration.
- [ ] **Playground: multi-model, benchmarks, prompt/output, cost and latency comparison** — Up to three active models can run against a prompt; an opt-in three-round comparison summarizes successful runs, median measured latency and provider-reported token totals. A reference catalog now runs deterministic instruction-following, arithmetic, and JSON checks against selected models with measured latency and reported tokens. Verified provider pricing/cost comparison, factuality, safety, and open-ended reasoning evaluation remain.
- [ ] **Visual agent builder with all 12 required node types** — All required node types and prompt-only secured agent runs exist. Tool adapters, durable orchestration, sandboxing, approval services and specialist runtime execution remain.
- [ ] **RAG: PDF, Word, Excel, PowerPoint, CSV, JSON, HTML and APIs** — Tenant-isolated upload, scanning, indexing, semantic search and citation rechecks exist for bounded TXT, Markdown, CSV and JSON. PDF, Word, Excel, PowerPoint, HTML, API ingestion, memory, retention and production retrieval verification remain. The required document parser could not be installed because registry.npmjs.org DNS resolution failed in this environment; no custom unsafe parser was substituted.
- [ ] **Marketplace assets for sale: agents, prompts, courses, templates, workflows, datasets and automations** — Tenant-owned asset drafts and review submission exist. Moderation, rights review, catalog distribution, payments, transactions and revenue share are not implemented.
- [ ] **Monitor all required research sources and produce summaries, tutorials, courses, reports and insights** — Four fixed feeds and official manual-source links for the other listed organizations exist; citation-linked summary/tutorial/report generation is wired. Feed reliability/terms review, courses, insight workflows and continuous monitoring remain.
- [ ] **Analytics: revenue, users, engagement, learning, AI usage, model quality and agents** — Tenant analytics derives member growth/activity, learning progress, provider and agent reliability, latency, and judge-estimated quality. Revenue and cost need billing/metering; judge scores are not calibrated ground truth.
- [ ] **Monetization: subscriptions, enterprise licensing, marketplace revenue and AI API access** — None of the billing, subscription, licensing, transaction, revenue-recognition or customer API monetization workflows have been completed.

---
## Core objective and user groups

The platform must let users learn, build, deploy, compare, train, fine-tune, and collaborate with AI; create agents, businesses, and workflows; access current AI research; monitor performance and evaluate outputs; automate work; and monetize AI assets. It serves beginners, students, professionals, developers, researchers, businesses, and enterprises.

## Platform capabilities that must be covered

1. **AI providers:** GPT, Claude, Gemini, DeepSeek, Llama, Mistral, Grok, Phi, Cohere, and Command R; model registry, benchmarking, policy-based routing, automatic model selection, cost optimization, and approved failover.
2. **Response review:** accuracy validation, fact checking, hallucination-risk detection, bias detection, source validation, safety validation, and AI judge. Required score fields are confidence, accuracy, safety score, hallucination risk, and reasoning score. Scores must be produced by real configured evaluators; never invent sample scores as results.
3. **Judges:** GPT judge, Claude judge, Gemini judge, and internal judge; implement consensus scoring.
4. **Education:** beginner, intermediate, advanced, expert, and enterprise levels; courses, certifications, projects, assessments, quizzes, tutorials, and learning paths.
5. **AI Playground:** multi-model comparison, benchmark tests, prompt tests, output comparison, cost comparison, and latency comparison.
6. **Agent builder:** visual drag-and-drop nodes for Prompt, Search, Memory, Database, API, Logic, Email, Decision, Tool, Workflow, Human Approval, and Action.
7. **RAG:** PDF, Word, Excel, PowerPoint, CSV, JSON, HTML, and APIs; knowledge bases, vector and semantic search, long-term memory, and source citations.
8. **Marketplace:** agents, prompt packs, courses, templates, workflows, datasets, and automations for sale.
9. **Research center:** monitor OpenAI, Anthropic, Google DeepMind, Microsoft AI, Meta AI, NVIDIA, Hugging Face, and arXiv; summarize research and create tutorials, courses, reports, and insights.
10. **Analytics:** revenue, user growth, engagement, learning progress, AI usage, model performance, hallucination rate, and agent performance.
11. **Monetization:** subscriptions, enterprise licensing, marketplace revenue, and AI API access.

### Platform capability completion checklist

These requirements remain open until the complete scope above is implemented and verified. The implementation notes preserve the current state and dependencies.

- [ ] AI providers, model registry, benchmarking, automatic routing, cost optimization, and failover. Provider registry and configured generation routes cover OpenAI, Anthropic, Gemini, DeepSeek, Mistral, xAI, and Cohere; Azure OpenAI and Meta-compatible routes require operator configuration. Llama/Phi support, capability coverage, real benchmarks, automatic selection, cost optimization, and failover remain open.
- [ ] Response review for accuracy, fact verification, hallucination risk, bias, sources, and safety. Evaluation score fields and model-judge endpoint exist; independent fact verification, calibrated hallucination detection, bias analysis, and source/safety validators remain.
- [ ] GPT, Claude, Gemini, and internal judges with consensus. Configured routes support multi-provider consensus; internal judging, calibration, reliability, and production policy remain.
- [ ] Education levels, courses, certifications, projects, assessments, quizzes, tutorials, and learning paths. Published courses and learning paths span all five levels; tenant-scoped enrollment/progress, graded assessments, projects/reviews, certificate issuance/verification, adaptive recommendations, and the in-course tutor exist in source. Course authoring and complete path lifecycle remain; runtime requires PostgreSQL, VAXI API, and OIDC.
- [ ] AI Playground with model comparison, benchmarks, prompt/output, cost, and latency comparison. Up to three active models can run against a prompt and output/latency are surfaced; deterministic instruction-following, arithmetic, and JSON reference benchmark suites report exact-match outcomes and real latency/token usage. Verified cost calculation and broader comparison reporting remain.
- [ ] Visual agent builder and all twelve required node types. Required node types and secured prompt-only runs exist; tool adapters, durable orchestration, sandboxing, approval services, and specialist runtime execution remain.
- [ ] RAG ingestion for PDF, Word, Excel, PowerPoint, CSV, JSON, HTML, and APIs, plus memory and citations. Tenant-isolated upload, scan, index, semantic search, and citation rechecks support bounded TXT, Markdown, CSV, and JSON. Other formats, API ingestion, memory, retention, and production retrieval verification remain. The document parser dependency could not be installed because registry DNS resolution failed; no custom parser was substituted.
- [ ] Marketplace listing and sale for agents, prompt packs, courses, templates, workflows, datasets, and automations. Tenant-owned drafts and review submission exist; moderation, rights review, distribution, payments, transactions, and revenue share remain.
- [ ] Research monitoring for all named sources, with summaries, tutorials, courses, reports, and insights. Four fixed feeds and official manual-source links exist; cited summary/tutorial/report generation is wired. Feed reliability and terms review, courses, insight workflows, and continuous monitoring remain.
- [ ] Analytics for revenue, users, engagement, learning, AI usage, quality, and agents. Tenant analytics derives member growth/activity, learning progress, provider/agent reliability, latency, and judge-estimated quality. Revenue/cost need billing and metering; judge scores are not calibrated ground truth.
- [ ] Monetization through subscriptions, enterprise licensing, marketplace revenue, and AI API access. Billing, subscription, licensing, transaction, revenue-recognition, and customer API monetization workflows remain open.

## UI branding layer

The company name is **VAXI**; the platform is **VAXI OS**. Product and screen terminology follows the user's naming addendum: VAXI Command Center, VAXI Command Bar, VAXI Studio, VAXI Academy, VAXI Labs, VAXI Market, VAXI Enterprise Console, and VAXI Cloud. This UI layer changes no technology or architecture choice.

## Work status rule

Track every requirement as `Not started`, `In design`, `In implementation`, `Verified`, or `Blocked`. `Verified` requires observable evidence against the requirement. Front-end labels, mock records, static build success, and architecture prose alone do not count as production implementation. Do not infer credentials, provider approvals, cloud access, contracts, or account identity from names. The optional micro1 opportunity guide is an external reference flow; it is not VAXI account onboarding and does not open a micro1 account.

## Product module implementation log

### 1. VAXI Academy — In Progress

- **Implemented in source:** published course and skill track catalog across beginner, intermediate, advanced, expert, and enterprise levels; five level-aligned learning paths; path enrollment; workspace-scoped enrollment and progress; server-graded assessments with prerequisites; latest-attempt adaptive recommendations; project submission and owner/admin/researcher review with learner feedback and editable saved drafts; course-completion certificates with redacted public verification and a branded `/academy/certificate/[code]` verifier; an in-course tutor through configured model routes; workspace-owned course and learning-path drafts with ordered lessons, assessments, path membership, publish/archive rules, role checks, tenant row policies, audit events, and Academy analytics counters. Direct `/academy/[slug]` URLs open the requested course. The disconnected preview uses read-only course and path summaries from the versioned migrations and labels enrollment/progress as requiring live services.
- **Files:** `app/academy/page.tsx`, `app/academy/[slug]/page.tsx`, `app/academy/certificate/[code]/page.tsx`, `app/academy/certificate/[code]/verification.tsx`, `app/globals.css`, `app/workspace.tsx`, `app.js`, `scripts/sync-workspace.mjs`, `index.html`, `public/academy-preview-catalog.json`, `public/offline.html`, `public/legacy/app.js`, `public/sw.js`, `backend/src/courses/courses.controller.ts`, `backend/src/courses/courses.service.ts`, authoring DTOs and project DTOs, `backend/test/courses.service.test.cjs`, `backend/src/analytics/analytics.service.ts`, `database/migrations/002_vaxi_academy_paths_certificates.sql`, `database/migrations/005_vaxi_academy_level_paths.sql`, `database/migrations/006_vaxi_academy_authoring.sql`, `backend/scripts/academy-smoke.mjs`, and workspace Academy tests.
- **Routes:** `/academy`, `/academy/[slug]`; API `GET /courses/workspace`, `GET /courses/authoring`, `POST/PATCH /courses/authoring[/:slug]`, `POST/PATCH /courses/authoring/paths[/:slug]`, `GET /courses/learning-paths`, `GET /courses/overview`, `GET /courses/certificates`, `GET /courses/certificate/:code`, `GET /courses/project-submissions`, `POST /courses/learning-paths/:slug/enroll`, `POST /courses/:slug/lessons/:lessonId/projects`, and `PATCH /courses/project-submissions/:submissionId/review`, alongside the existing catalog, lesson, enrollment, and assessment routes.
- **Components:** Academy path and course catalog, level filters, workspace progress summary, adaptive recommendation, course lesson/assessment view, project submission form, staff review queue, learner feedback, certification list, model-backed AI Tutor, course/lesson/assessment editor, and ordered learning-path editor.
- **Database:** migrations `002`, `005`, and `006` add Academy paths, certificates, project submissions, level paths, and role-scoped authoring. The complete VAXI migration chain through `010` is applied to the live Supabase PostgreSQL project; RLS behavior has CI coverage, and the Supabase security advisor currently reports no warnings.
- **Verification:** frontend type checks and production builds, NestJS API build, and VAXI Academy preview load succeeded. The course-card click-through opens the matching seeded outline in read-only preview mode without live API requests. The certificate verifier renders the invalid-code state and fits a 390px viewport without horizontal overflow. GitHub Actions disposable PostgreSQL run 49227720024 applied the migration chain and passed the service-backed Academy smoke: researcher authoring and publish, learner enrollment, answer redaction, project submission and review feedback, failed and passed assessments, adaptive recommendations, certificate issuance, and privacy-limited public verification. The same run passed frontend and API builds, Terraform validation, Helm lint, and container builds; Azure deployment was skipped because release configuration is absent.
- **Still in progress:** the VAXI Supabase project exists and migrations 001–010 are applied, but no Supabase Edge Functions or hosted VAXI API endpoint have been deployed. Vercel serves the frontend only; OIDC and API environment configuration are absent. CI verifies migrations, tenant policies, and Academy learner/reviewer flows, but live Academy enrollment, assessment, model, and identity integration remain unverified. Complete the backend/API and OIDC connection before starting VAXI Studio.

### 2026-12-18 — Redis-free runtime state (stage 6 API / stage 5 Database)

- **Implemented and verified locally:** migration `011_vaxi_redis_free_runtime_state.sql` adds `model_usage_budgets` (tenant RLS), `research_feed_items` (tenant+user RLS, one-hour expiry) and `rate_limit_counters` with the `SECURITY DEFINER` function `vaxi_rate_limit_hit`; it also re-declares the `course_project_submissions` policies so the repo chain matches the live project. The model gateway reserves/reconciles budgets with one atomic SQL statement; the research service stores selected feed items in PostgreSQL; `PostgresThrottlerStorage` replaces the Redis limiter; Redis was removed from Compose, config, health and package files. `serverless.ts` now logs the initialization failure message so a 503 is diagnosable.
- **Evidence:** migration applied to the live Supabase project; rate-limit function exercised in a rolled-back transaction (hits 1–3 allowed, 4th blocked, window and block timers separate); Supabase security advisor shows only an INFO note on `rate_limit_counters` (intentional deny-all table); `npm run build` (backend) passes; 10/10 backend and 23/23 workspace tests pass after correcting six stale assertions.
- **Not yet verified:** the Vercel API deployment (`vaxi-os-api`) was not redeployed or inspected from this session, so the earlier 503 on `/api/v1/health/*` is unresolved; budgets and research selection have not been exercised through the deployed API with real credentials.

### 2026-12-19 — Production API on Vercel/Supabase; provider secrets move to Supabase Vault (stage 6 API / stage 7 Security)

- **Verified on production deployment `dpl_CaJ5Pv2RZkFAErcUYXbJ8TwPH4j8` (commit `f8a9035`):** `/api/v1/health/live` returned 200; `/api/v1/courses` returned the 6 published courses from the Vaxi-OS database (`htsiemxrslrznhqyrsmd`); `/api/v1/models/usage` and `/api/v1/research/feeds` returned 401 without a token; rate-limit headers present. `/health/ready` still returns 503 because Elasticsearch, Qdrant, Azure Blob and ClamAV are `not_configured` (PostgreSQL `ok`).
- **Implemented and verified locally:** migration `012_vaxi_supabase_vault_provider_secrets.sql` (applied to the live project) adds `vaxi_read_provider_secret(text)`, a `SECURITY DEFINER` reader for Supabase Vault limited to `vaxi-<tenant>-<provider>-<alias>` names and executable only by `service_role`. The API now reads provider credentials through it instead of Azure Key Vault; `@azure/keyvault-secrets` and `AZURE_KEY_VAULT_URL` are removed. Live test (rolled back): stored secret returned, missing secret returned NULL, non-VAXI name rejected, anon/authenticated denied. Workspace 23/23 and backend 10/10 tests pass; typecheck and `next build` pass.
- **Not yet verified:** deployment of this change; provider registration and model generation with a real Vault secret and signed-in user; model-budget and research routes with a real token; vector search, file storage and file scanning are still unconfigured.

### 2026-12-19 — Knowledge vector search on Supabase pgvector (stage 5 Database / stage 6 API)

- **Implemented and verified locally:** migration `013_vaxi_pgvector_knowledge_search.sql` (applied to the live project) enables `vector` in the `extensions` schema and adds `knowledge_chunks.embedding`, covered by the existing tenant RLS policies. Indexing stores each chunk's embedding with the chunk; search is one tenant-scoped query ordered by cosine distance. Qdrant client, `QDRANT_URL`, the compose Qdrant service and `@qdrant/js-client-rest` are removed; `/health/ready` now reports a `pgvector` check; local compose uses a pgvector PostgreSQL image. Workspace 23/23 and backend 10/10 tests, typecheck and `next build` pass.
- **Evidence (live, rolled back):** column type `vector`; cosine score 1 for identical and 0 for orthogonal vectors; the search query shape executes against `knowledge_chunks`; security advisor shows no new findings.
- **Not yet verified:** indexing and searching real documents through the deployed API (needs an embedding provider key, file storage and a scan step, all still unconfigured); search quality and latency at scale (exact search, no ANN index yet).

### 2026-12-19 — Knowledge source storage in Supabase PostgreSQL (stage 5 Database / stage 6 API)

- **Implemented and verified:** migration `014_vaxi_knowledge_source_objects.sql` (applied to the live project) adds `knowledge_source_objects` (author-only RLS, FK to `knowledge_sources` with cascade delete). Upload now saves the source record and its file contents in one transaction; scanning and indexing read the contents through the same tenant context. Azure Blob/Azurite, `@azure/storage-blob`, `@azure/identity` and the compose Azure settings are removed; `/health/ready` reports `source_storage`. Sources remain limited to 64 KiB of UTF-8 text, so Supabase Storage (and its service key) is not needed. New CI check `backend/scripts/knowledge-storage-smoke.mjs` proves owner read/write, learner and cross-tenant denial, and cascade delete; confirmed it fails when RLS is disabled. Workspace 23/23, backend 10/10, typecheck pass.
- **Evidence (live, rolled back):** stored bytes read back exactly; deleting the source left 0 stored objects; RLS enabled and forced with 3 policies; security advisor shows no new findings.
- **Finding (pre-existing, not fixed here):** the API connects as the Supabase `postgres` role, which has `BYPASSRLS`. In production, tenant isolation therefore relies on the explicit `tenant_id` filter in every API query, not on RLS. RLS is only enforced when queries run as a non-bypass role (as CI does). Recommended follow-up: run API queries under a dedicated non-bypass role.
- **Not yet verified:** upload, scan and index through the deployed API with a real token; ClamAV scanning and the embeddings provider are still unconfigured.

### 2026-12-19 — File scanning without a ClamAV server (stage 7 Security)

- **Implemented and verified locally:** when `CLAMAV_HOST` is not set, the API scans knowledge sources with a built-in text policy scanner (`vaxi-text-policy`): it rejects the antivirus self-test string and content carrying executable, archive, PDF or shebang headers, on top of the existing limits (UTF-8 text only, 64 KiB, no control characters, valid JSON for JSON). The engine actually used is recorded in `knowledge_sources.scan_engine` and the audit trail (previously hard-coded `clamd`). With `CLAMAV_HOST` set, ClamAV via clamd is used unchanged and an unreachable server still fails closed. `/health/ready` reports `file_scan`. New tests cover clean text, rejection cases, fallback selection and the unreachable-ClamAV case; backend 14/14 pass.
- **Limit:** this is a baseline policy check, not a signature-based antivirus engine. If binary or Office/PDF uploads are ever allowed, a ClamAV server must be added before that change.
- **Not yet verified:** an upload and scan through the deployed API with a real token.

### 2026-12-19 — API runs under a non-bypass database role; RLS enforced (stage 7 Security)

- **Problem:** the API connects as the Supabase `postgres` role, which has `BYPASSRLS`, so tenant RLS was not enforced for API queries; isolation depended on each query's explicit `tenant_id` filter.
- **Implemented:** migration `015_vaxi_api_runtime_role.sql` (applied live) creates `vaxi_api` (NOLOGIN, NOBYPASSRLS, not superuser) with table/sequence grants, append-only audit and domain-event tables, no access to `rate_limit_counters`, and no access to the provider-secret reader. With `VAXI_API_DB_ROLE=vaxi_api`, every request transaction (`TenantDatabaseService`, `IdentityService`, public course catalog reads) runs `SET LOCAL ROLE vaxi_api`. New CI check `backend/scripts/api-role-smoke.mjs` runs the real services under the role: sign-in, workspace membership, public catalog, knowledge create/upload/scan/index/search, budgets, and cross-workspace isolation. With the role switched off the same test fails ("workspace B read workspace A stored sources"), confirming the gap was real. CI now also runs the workspace and backend unit tests and uses a pgvector PostgreSQL image.
- **Evidence (live, rolled back):** as `vaxi_api` with no workspace context: 0 tenants, 0 users, 0 knowledge bases, 0 audit rows visible; 6 published courses visible; `rate_limit_counters` and the provider-secret function denied; certificate verification callable.
- **Not yet verified:** authenticated flows on the deployed API with a real Entra token; see the rollout entry below for the production switch-over.

### 2026-12-19 — Production switch to the non-bypass role; Elasticsearch removed (stage 7 Security / stage 5 Database)

- **Rollout evidence:** `VAXI_API_DB_ROLE=vaxi_api` was added to the `vaxi-os-api` production environment and production redeployed (`dpl_AjcQaaTy6fhEm6Vh8VxZwYTJL8fk`, commit `bf3146a`). After the switch `/api/v1/courses` and `/api/v1/courses/learning-paths` (which now run under the role) returned the expected data, `/models/usage` returned 401 without a token, and `get_runtime_errors` showed no errors from this deployment. Authenticated flows (sign-in, workspace data) are verified only by the CI smoke test and the live role checks above, not with a real Entra token.
- **Elasticsearch removed:** the code only created and health-checked an Elasticsearch client; nothing queried it. Client, `@elastic/elasticsearch`, `ELASTICSEARCH_URL`, the readiness check and the compose service are removed. If full-text search is needed later, use PostgreSQL full-text search (`tsvector`) in the existing database.
- **Fixed:** an earlier edit of mine to `compose.yaml` (B3) had broken its structure (the `web` service header). Restored, and a new unit test now fails on that kind of damage.

