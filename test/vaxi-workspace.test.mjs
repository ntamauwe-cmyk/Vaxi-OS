import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { buildContentSecurityPolicy, buildOfflineContentSecurityPolicy } from '../lib/security/csp.mjs';
import ts from 'typescript';

const body = await readFile(new URL('../public/legacy/body.html', import.meta.url), 'utf8');
const styles = await readFile(new URL('../public/legacy/vaxi.css', import.meta.url), 'utf8');
const behavior = await readFile(new URL('../public/legacy/app.js', import.meta.url), 'utf8');
const frontendBehavior = await readFile(new URL('../app.js', import.meta.url), 'utf8');
const academyPage = await readFile(new URL('../app/academy/page.tsx', import.meta.url), 'utf8');
const academyCoursePage = await readFile(new URL('../app/academy/[slug]/page.tsx', import.meta.url), 'utf8');
const appIcon = await readFile(new URL('../app/icon.svg', import.meta.url), 'utf8');
const offline = await readFile(new URL('../public/offline.html', import.meta.url), 'utf8');
const serviceWorker = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8');
const middleware = await readFile(new URL('../middleware.ts', import.meta.url), 'utf8');
const layout = await readFile(new URL('../app/layout.tsx', import.meta.url), 'utf8');
const workspaceShell = await readFile(new URL('../app/workspace.tsx', import.meta.url), 'utf8');
const sqlFoundation = await readFile(new URL('../database/migrations/001_vaxi_platform_core.sql', import.meta.url), 'utf8');
const migration = await readFile(new URL('../database/migrations/002_vaxi_academy_paths_certificates.sql', import.meta.url), 'utf8');
const academyLevelPaths = await readFile(new URL('../database/migrations/005_vaxi_academy_level_paths.sql', import.meta.url), 'utf8');
const compose = await readFile(new URL('../compose.yaml', import.meta.url), 'utf8');
const backendPackage = JSON.parse(await readFile(new URL('../backend/package.json', import.meta.url), 'utf8'));
const backendAppModule = await readFile(new URL('../backend/src/app.module.ts', import.meta.url), 'utf8');
const backendMain = await readFile(new URL('../backend/src/main.ts', import.meta.url), 'utf8');
const grpcProto = await readFile(new URL('../backend/src/proto/vaxi.proto', import.meta.url), 'utf8');
const migrationRunner = await readFile(new URL('../backend/scripts/migrate.mjs', import.meta.url), 'utf8');
const authGuard = await readFile(new URL('../backend/src/auth/oidc-auth.guard.ts', import.meta.url), 'utf8');
const tokenVerifier = await readFile(new URL('../backend/src/auth/oidc-token-verifier.service.ts', import.meta.url), 'utf8');
const identityService = await readFile(new URL('../backend/src/auth/identity.service.ts', import.meta.url), 'utf8');
const identityController = await readFile(new URL('../backend/src/auth/identity.controller.ts', import.meta.url), 'utf8');
const tenantsService = await readFile(new URL('../backend/src/tenants/tenants.service.ts', import.meta.url), 'utf8');
const tenantController = await readFile(new URL('../backend/src/tenants/tenants.controller.ts', import.meta.url), 'utf8');
const trainingJobsService = await readFile(new URL('../backend/src/training/training-jobs.service.ts', import.meta.url), 'utf8');
const trainingJobsController = await readFile(new URL('../backend/src/training/training-jobs.controller.ts', import.meta.url), 'utf8');
const agentsService = await readFile(new URL('../backend/src/agents/agents.service.ts', import.meta.url), 'utf8');
const agentsController = await readFile(new URL('../backend/src/agents/agents.controller.ts', import.meta.url), 'utf8');
const knowledgeBaseService = await readFile(new URL('../backend/src/knowledge/knowledge-bases.service.ts', import.meta.url), 'utf8');
const knowledgeBaseController = await readFile(new URL('../backend/src/knowledge/knowledge-bases.controller.ts', import.meta.url), 'utf8');
const knowledgeSourceDto = await readFile(new URL('../backend/src/knowledge/upload-knowledge-source.dto.ts', import.meta.url), 'utf8');
const rateLimiter = await readFile(new URL('../backend/src/postgres-throttler.storage.ts', import.meta.url), 'utf8');
const rateLimitMigration = await readFile(new URL('../database/migrations/011_vaxi_redis_free_runtime_state.sql', import.meta.url), 'utf8');
const coursesService = await readFile(new URL('../backend/src/courses/courses.service.ts', import.meta.url), 'utf8');
const coursesController = await readFile(new URL('../backend/src/courses/courses.controller.ts', import.meta.url), 'utf8');
const coursesModule = await readFile(new URL('../backend/src/courses/courses.module.ts', import.meta.url), 'utf8');
const submitLessonDto = await readFile(new URL('../backend/src/courses/submit-lesson.dto.ts', import.meta.url), 'utf8');

test('workspace keeps the VAXI platform identity and command shell', () => {
  assert.match(body, /VAXI OS/);
  assert.match(body, /VAXI Command Center/);
  assert.match(body, /id="commandOverlay"/);
  assert.match(body, /id="floatingPrompt"/);
  assert.match(body, /mailto:support@vaxi-os\.com/);
  assert.match(layout, /https:\/\/vaxi-os\.com/);
});

test('workspace startup initializes account controls without a selector crash', () => {
  assert.match(frontendBehavior, /\$\$\('\[data-account\]'\)\.forEach\(el=>el\.checked=/);
  assert.match(frontendBehavior, /\$\$\('\[data-account\]'\)\.forEach\(el=>el\.addEventListener\('change'/);
  assert.doesNotMatch(frontendBehavior, /(?<!\$)\$\('\[data-account\]'\)\.forEach/);
});

test('Academy routes use VAXI branding and a valid application icon', () => {
  assert.match(academyPage, /VAXI Academy — VAXI OS/);
  assert.match(academyPage, /VAXI OS · VAXI ACADEMY/);
  assert.match(academyCoursePage, /VAXI Academy course — VAXI OS/);
  assert.match(academyCoursePage, /VAXI OS · VAXI ACADEMY/);
  assert.match(appIcon, /<svg/);
});

test('Academy course routes open the requested course and preserve the route URL', () => {
  assert.match(frontendBehavior, /openAcademyCourse\(decodeURIComponent\(match\[1\]\)\)/);
  assert.match(frontendBehavior, /location\.pathname!==`\/academy\//);
  assert.match(academyCoursePage, /VAXI Academy course — VAXI OS/);
});

test('primary VAXI product domains remain reachable from workspace navigation', () => {
  for (const view of ['overview', 'playground', 'agents', 'training', 'knowledge', 'models', 'evaluation', 'research', 'education', 'workflows', 'marketplace', 'analytics', 'governance', 'cloud', 'accounts']) {
    assert.match(body, new RegExp(`data-view="${view}"|id="view-${view}"`), `${view} workspace is present`);
  }
});

test('agent builder provides every required workflow node and specialist starter', () => {
  for (const node of ['Prompt', 'Search', 'Memory', 'Database', 'API', 'Logic', 'Email', 'Decision', 'Tool', 'Workflow', 'Human Approval', 'Action']) {
    assert.ok(body.includes(`data-node="${node}"`), `${node} node is available`);
  }
  for (const role of ['research', 'coding', 'business', 'training', 'evaluation', 'marketing', 'sales', 'support']) {
    assert.ok(body.includes(`data-agent-template="${role}"`), `${role} agent starter is available`);
  }
});

test('model registry names each requested model family and supports multi-model selection', () => {
  for (const family of ['GPT', 'Claude', 'Gemini', 'DeepSeek', 'Llama', 'Mistral', 'Grok', 'Phi', 'Cohere', 'Command R']) {
    assert.ok(body.includes(family), `${family} model family is listed`);
  }
  assert.match(body, /id="modelRoute" multiple/);
});

test('AI execution is not presented as live while no model provider is connected', () => {
  assert.match(body, /NOT CONNECTED/);
  assert.match(behavior, /Live AI generation is not enabled|Live AI generation is not available/);
  assert.match(behavior, /Provider API keys are never entered into VAXI/);
  assert.match(behavior, /Supabase Vault/);
});

test('external AI work guide is separate from VAXI account onboarding', () => {
  assert.match(body, /micro1 · AI training work/);
  assert.match(body, /https:\/\/www\.micro1\.ai\/experts\/opportunities/);
  assert.match(body, /separate from VAXI OS accounts and platform functionality/);
  assert.match(body, /sensitive information only through micro1/);
  assert.doesNotMatch(body, /Meridian|Microfinance/i);
});

test('Academy exposes live paths, learner progress, projects, certificates, and tutor routes', () => {
  assert.match(behavior, /courses\/learning-paths/);
  assert.match(behavior, /courses\/overview/);
  assert.match(behavior, /lessons\/\$\{encodeURIComponent\(lesson\.id\)\}\/projects/);
  assert.match(behavior, /courses\/project-submissions/);
  assert.match(behavior, /method:'PATCH'/);
  assert.match(behavior, /models\/generate/);
  assert.match(behavior, /academyLoadVersion/);
  assert.doesNotMatch(behavior, /item\.learnerEmail/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS learning_certificates/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS course_project_submissions/);
  assert.match(rateLimitMigration, /course_project_submissions_reviewer_update/);
  assert.match(body, /academyCatalog/);
  assert.match(body, /academyCertificates/);
  assert.match(coursesService, /submission_markdown AS "submissionMarkdown"/);
});

test('workspace is mobile-aware and honors reduced-motion preferences', () => {
  assert.match(styles, /@media\(max-width:650px\)/);
  assert.match(styles, /\.top-right \.online\{display:none\}/);
  assert.match(styles, /\.top-right #commandOpen\{font-size:0/);
  assert.match(styles, /prefers-reduced-motion:reduce/);
  assert.match(styles, /--sans:Inter,sans-serif/);
  assert.match(styles, /--display:'SF Pro Display',Inter,sans-serif/);
  assert.match(offline, /family=Inter/);
  assert.match(offline, /family=IBM\+Plex\+Mono/);
  assert.doesNotMatch(styles, /Manrope|DM Sans/);
});

test('offline workspace is cached without replaying the nonce-bearing online page', () => {
  assert.match(offline, /VAXI OS — Offline workspace/);
  assert.match(offline, /\/legacy\/app\.js/);
  assert.match(serviceWorker, /\/offline\.html/);
  assert.match(serviceWorker, /vaxi-os-shell-v4/);
  assert.match(workspaceShell, /legacy\/app\.js\?v=5/);
  assert.match(workspaceShell, /legacy\/vaxi\.css\?v=4/);
  assert.doesNotMatch(serviceWorker, /cache\.put\('\//);
});

test('production pages receive a request nonce shared with Next and Material UI', () => {
  assert.match(middleware, /crypto\.getRandomValues/);
  assert.match(middleware, /Content-Security-Policy/);
  assert.match(middleware, /x-nonce/);
  assert.match(layout, /headers\(\)/);
  assert.match(layout, /nonce/);
});

test('content security policies scope scripts to fresh nonces and keep offline HTML static-safe', () => {
  const production = buildContentSecurityPolicy('test-nonce');
  assert.match(production, /script-src 'self' 'nonce-test-nonce' 'strict-dynamic'/);
  assert.doesNotMatch(production, /script-src[^;]*unsafe-inline/);
  assert.match(production, /style-src-elem[^;]*nonce-test-nonce/);
  assert.match(production, /frame-ancestors 'none'/);
  assert.match(buildContentSecurityPolicy('dev-nonce', true), /'unsafe-eval'/);
  assert.match(buildOfflineContentSecurityPolicy(), /script-src 'self'/);
  const oidcPolicy = buildContentSecurityPolicy('oidc-nonce', false, ['https://identity.example.com/.well-known/openid-configuration', 'http://localhost:4100/api/v1']);
  assert.match(oidcPolicy, /connect-src[^;]*https:\/\/identity\.example\.com/);
  assert.doesNotMatch(oidcPolicy, /connect-src[^;]*http:\/\/localhost:4100/);
});

test('browser sign-in uses OIDC authorization code with PKCE and memory-only API tokens', () => {
  assert.match(frontendBehavior, /code_challenge_method:'S256'/);
  assert.match(frontendBehavior, /crypto\.subtle\.verify/);
  assert.match(frontendBehavior, /claims\.nonce!==nonce/);
  assert.match(frontendBehavior, /window\.VAXI_AUTH=\{getSession/);
  assert.match(frontendBehavior, /X-Tenant-ID/);
  assert.match(frontendBehavior, /sessionStorage\.setItem\('vaxi\.oidc\.transaction'/);
  assert.doesNotMatch(frontendBehavior, /localStorage\.setItem\([^\n]*accessToken/);
});

test('VAXI database foundation includes tenant-scoped core records and fail-closed row policies', () => {
  for (const table of ['app_users', 'tenants', 'tenant_memberships', 'provider_connections', 'model_registry', 'training_jobs', 'knowledge_bases', 'knowledge_sources', 'audit_events', 'agents', 'agent_nodes', 'agent_edges']) {
    assert.match(sqlFoundation, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}\\b`), `${table} table exists`);
  }
  assert.equal((sqlFoundation.match(/ENABLE ROW LEVEL SECURITY/g) || []).length, 17);
  assert.match(sqlFoundation, /current_setting\('app\.tenant_id', true\)/);
  assert.match(sqlFoundation, /current_setting\('app\.user_id', true\)/);
  assert.match(sqlFoundation, /CREATE POLICY model_registry_tenant_member/);
});

test('Academy migration seeds six courses across every level with tenant-scoped learning records', () => {
  const courseSeed = sqlFoundation.match(/INSERT INTO courses[\s\S]*?VALUES([\s\S]*?)ON CONFLICT \(slug\) DO UPDATE/);
  assert.ok(courseSeed, 'published course seed block exists');
  const seededCourses = [...courseSeed[1].matchAll(/^\s*\('([^']+)',\s*'[^']*',\s*'[^']*',\s*'(beginner|intermediate|advanced|expert|enterprise)',/gm)];
  assert.equal(seededCourses.length, 6, 'six courses have real catalog records');
  const seededLevels = new Set(seededCourses.map(([, , level]) => level));
  assert.deepEqual([...seededLevels].sort(), ['advanced', 'beginner', 'enterprise', 'expert', 'intermediate']);
  for (const table of ['courses', 'course_lessons', 'learning_enrollments', 'lesson_attempts', 'lesson_progress']) {
    assert.match(sqlFoundation, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}\\b`));
  }
  for (const slug of ['ai-foundations', 'prompt-engineering', 'build-your-first-agent', 'rag-knowledge-systems', 'model-evaluation', 'ai-for-enterprise']) {
    assert.ok(sqlFoundation.includes(`'${slug}'`), `${slug} course seed exists`);
  }
  for (const level of ['beginner', 'intermediate', 'advanced', 'expert', 'enterprise']) {
    assert.ok(sqlFoundation.includes(`'${level}'`), `${level} course level exists`);
  }
  assert.match(academyLevelPaths, /advanced-ai-systems-track/);
  assert.match(academyLevelPaths, /expert-retrieval-track/);
  assert.match(academyLevelPaths, /ON CONFLICT \(path_id, course_id\) DO UPDATE/);
  assert.match(sqlFoundation, /CREATE POLICY published_courses_read/);
  assert.match(sqlFoundation, /CREATE POLICY lesson_attempts_self_insert/);
  assert.match(sqlFoundation, /CREATE POLICY lesson_progress_self_update/);
});

test('local infrastructure definition includes the approved persistence and retrieval services', () => {
  for (const service of ['postgres', 'api-gateway', 'web', 'migrate']) {
    assert.match(compose, new RegExp(`^  ${service}:`, 'm'), `${service} service is defined`);
  }
});

test('local infrastructure definition is well formed: dependencies reference defined services and volumes', () => {
  const services = new Set([...compose.matchAll(/^  ([a-z][a-z0-9-]*):\s*$/gm)].map((match) => match[1]));
  services.delete('services'); services.delete('volumes');
  const topLevel = compose.split(/^volumes:\s*$/m);
  const serviceBlock = topLevel[0];
  const volumeNames = new Set([...(topLevel[1] ?? '').matchAll(/^  ([a-z][a-z0-9-]*):\s*$/gm)].map((match) => match[1]));
  for (const match of serviceBlock.matchAll(/^      ([a-z][a-z0-9-]*):\n        condition: /gm)) {
    assert.ok(services.has(match[1]), `depends_on references undefined service ${match[1]}`);
  }
  for (const match of serviceBlock.matchAll(/^      - (vaxi-[a-z0-9-]+):/gm)) {
    assert.ok(volumeNames.has(match[1]), `volume ${match[1]} is not declared`);
  }
  const lines = serviceBlock.split('\n');
  lines.forEach((line, index) => {
    if (/^ {6}[a-z][a-z0-9-]*:\s*$/.test(line)) {
      assert.match(lines[index + 1] ?? '', /^ {8}\S/, `"${line.trim()}" is an empty or mis-indented key`);
    }
  });
});

test('backend scaffold exposes the specified REST, GraphQL, WebSocket, and gRPC transports', () => {
  for (const dependency of ['@nestjs/graphql', '@nestjs/apollo', '@apollo/server', '@as-integrations/express5', '@nestjs/platform-ws', '@grpc/grpc-js', '@grpc/proto-loader']) {
    assert.ok(backendPackage.dependencies[dependency], `${dependency} is configured`);
  }
  assert.match(backendAppModule, /GraphQLModule\.forRoot/);
  assert.match(backendMain, /setGlobalPrefix\('api\/v1'\)/);
  assert.match(backendMain, /useWebSocketAdapter/);
  assert.match(backendMain, /Transport\.GRPC/);
  assert.match(grpcProto, /service PlatformService/);
});

test('API authentication validates issuer, audience, signature keys, token age, and defaults to protected routes', () => {
  assert.ok(backendPackage.dependencies.jose);
  assert.match(tokenVerifier, /createRemoteJWKSet/);
  assert.match(tokenVerifier, /issuer: this\.issuer/);
  assert.match(tokenVerifier, /audience: this\.audience/);
  assert.match(tokenVerifier, /algorithms: \['RS256', 'ES256'\]/);
  assert.match(tokenVerifier, /'15 minutes'/);
  assert.match(tokenVerifier, /entraMultitenant/);
  assert.match(authGuard, /Bearer\\s/);
  assert.match(authGuard, /isPublic\) return true/);
  assert.match(authGuard, /resolvePrincipal\(external, requestedTenantId\)/);
  assert.match(identityService, /ON CONFLICT \(external_issuer, external_subject\)/);
  assert.match(identityService, /tenant_memberships/);
  assert.match(identityController, /@Get\('me'\)/);
  assert.match(tenantController, /@Post\(\)/);
  assert.match(tenantController, /@Get\(\)/);
  assert.match(tenantsService, /tenant\.created/);
  assert.match(tenantsService, /VALUES \(\$1, \$2, 'owner', 'active'\)/);
  assert.match(trainingJobsController, /@Controller\('training\/jobs'\)/);
  assert.match(trainingJobsService, /indexed dataset from this workspace/);
  assert.match(trainingJobsService, /active model from this workspace/);
  assert.match(trainingJobsService, /training_job\.created/);
  assert.match(agentsController, /@Controller\('agents'\)/);
  assert.match(agentsService, /agent\.created/);
  assert.match(agentsService, /executionEnabled: false/);
  assert.match(agentsService, /Every workflow connection must reference nodes in this agent/);
  assert.match(knowledgeBaseController, /@Controller\('knowledge-bases'\)/);
  assert.match(knowledgeBaseController, /:knowledgeBaseId\/sources/);
  assert.match(knowledgeBaseService, /knowledge_base\.created/);
  assert.match(knowledgeBaseService, /knowledge_sources/);
  assert.match(knowledgeBaseService, /putSourceObject\(client, tenantId, blobKey, input\.contentType, bytes\)/);
  assert.match(knowledgeBaseService, /pending_scan/);
  assert.match(knowledgeBaseService, /sourceSizeLimit = 64 \* 1024/);
  assert.match(knowledgeBaseService, /createHash\('sha256'\)/);
  assert.match(knowledgeSourceDto, /text\/markdown/);
  assert.match(coursesController, /@Controller\('courses'\)/);
  assert.match(coursesController, /@Public\(\)/);
  assert.match(coursesModule, /CoursesService/);
  assert.match(coursesService, /assessmentForLearners/);
  assert.match(coursesService, /Pass the previous lesson assessment first/);
  assert.match(coursesService, /lesson_attempts/);
  assert.match(coursesService, /learning_enrollments/);
  assert.match(coursesService, /learning\.assessment_submitted/);
  assert.match(coursesService, /answerIndex/);
  assert.match(submitLessonDto, /ArrayMaxSize/);
});

test('backend TypeScript sources parse with decorator-enabled compiler settings', async () => {
  async function collect(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    const nested = await Promise.all(entries.map((entry) => {
      const path = new URL(`../backend/src/${directory === 'backend/src' ? '' : `${directory.slice('backend/src/'.length)}/`}${entry.name}`, import.meta.url);
      return entry.isDirectory() ? collect(`${directory}/${entry.name}`) : Promise.resolve(path.pathname.endsWith('.ts') ? [path] : []);
    }));
    return nested.flat();
  }

  const sourcePaths = await collect('backend/src');
  assert.ok(sourcePaths.length >= 10);
  for (const path of sourcePaths) {
    const source = await readFile(path, 'utf8');
    const result = ts.transpileModule(source, {
      reportDiagnostics: true,
      compilerOptions: {
        experimentalDecorators: true,
        emitDecoratorMetadata: true,
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
      },
    });
    assert.deepEqual(result.diagnostics || [], [], `TypeScript syntax must parse: ${path.pathname}`);
  }
});

test('database startup migration is serialized, transactional, and checksum-tracked', () => {
  assert.match(migrationRunner, /pg_advisory_lock/);
  assert.match(migrationRunner, /BEGIN/);
  assert.match(migrationRunner, /COMMIT/);
  assert.match(migrationRunner, /checksum_sha256/);
  assert.match(compose, /service_completed_successfully/);
});

test('PostgreSQL throttling keeps the request window and block duration as separate atomic state', () => {
  assert.match(rateLimiter, /vaxi_rate_limit_hit/);
  assert.match(rateLimiter, /timeToBlockExpire/);
  assert.match(rateLimitMigration, /window_expires_at/);
  assert.match(rateLimitMigration, /blocked_until/);
  assert.match(rateLimitMigration, /SECURITY DEFINER/);
  assert.match(rateLimitMigration, /ALTER TABLE model_usage_budgets FORCE ROW LEVEL SECURITY/);
  assert.match(rateLimitMigration, /ALTER TABLE research_feed_items FORCE ROW LEVEL SECURITY/);
});
