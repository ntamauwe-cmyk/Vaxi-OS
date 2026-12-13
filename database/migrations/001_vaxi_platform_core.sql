-- VAXI OS platform foundation (PostgreSQL). Apply with backend/scripts/migrate.mjs;
-- this file does not replace existing Supabase data.

CREATE TABLE IF NOT EXISTS app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  external_issuer text NOT NULL,
  external_subject text NOT NULL,
  email text,
  display_name text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (external_issuer, external_subject),
  UNIQUE (id, external_issuer, external_subject)
);
CREATE INDEX IF NOT EXISTS app_users_email_idx ON app_users(lower(email)) WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  created_by uuid NOT NULL REFERENCES app_users(id),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tenant_memberships (
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner','admin','developer','researcher','learner','viewer')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('invited','active','suspended')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, user_id)
);
CREATE INDEX IF NOT EXISTS tenant_memberships_user_idx ON tenant_memberships(user_id, tenant_id);

CREATE TABLE IF NOT EXISTS provider_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('openai','anthropic','google','deepseek','meta','mistral','xai','microsoft','cohere')),
  display_name text NOT NULL,
  secret_reference text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','disabled','error')),
  created_by uuid NOT NULL REFERENCES app_users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, provider, display_name),
  UNIQUE (tenant_id, id)
);
CREATE INDEX IF NOT EXISTS provider_connections_tenant_idx ON provider_connections(tenant_id, status);

CREATE TABLE IF NOT EXISTS model_registry (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  provider_connection_id uuid NOT NULL REFERENCES provider_connections(id) ON DELETE CASCADE,
  provider_model_id text NOT NULL,
  display_name text NOT NULL,
  capabilities jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(capabilities) = 'array'),
  policy jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','disabled','deprecated')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider_connection_id, provider_model_id),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, provider_connection_id) REFERENCES provider_connections(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS training_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES app_users(id),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
  method text NOT NULL CHECK (method IN ('instruction_tuning','supervised_fine_tuning','preference_optimization','rag')),
  dataset_source_id uuid,
  model_registry_id uuid,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','queued','running','succeeded','failed','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, model_registry_id) REFERENCES model_registry(tenant_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS training_jobs_tenant_idx ON training_jobs(tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS knowledge_bases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES app_users(id),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','indexing','ready','failed','archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, name),
  UNIQUE (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS knowledge_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  knowledge_base_id uuid NOT NULL,
  created_by uuid NOT NULL REFERENCES app_users(id),
  file_name text NOT NULL,
  content_type text NOT NULL,
  blob_key text NOT NULL,
  checksum_sha256 text NOT NULL CHECK (checksum_sha256 ~ '^[a-f0-9]{64}$'),
  status text NOT NULL DEFAULT 'pending_scan' CHECK (status IN ('pending_scan','scanning','indexed','rejected','failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, blob_key),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, knowledge_base_id) REFERENCES knowledge_bases(tenant_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS knowledge_sources_kb_idx ON knowledge_sources(tenant_id, knowledge_base_id, status);
ALTER TABLE training_jobs
  ADD CONSTRAINT training_jobs_dataset_source_tenant_fk
  FOREIGN KEY (tenant_id, dataset_source_id)
  REFERENCES knowledge_sources(tenant_id, id)
  ON DELETE RESTRICT;

CREATE TABLE IF NOT EXISTS agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES app_users(id),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
  purpose text NOT NULL CHECK (length(purpose) BETWEEN 1 AND 4_000),
  instructions text NOT NULL DEFAULT '' CHECK (length(instructions) <= 24_000),
  risk_tier text NOT NULL DEFAULT 'standard' CHECK (risk_tier IN ('low','standard','elevated')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','paused','archived')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);
CREATE INDEX IF NOT EXISTS agents_tenant_created_idx ON agents(tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS agent_nodes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL,
  node_type text NOT NULL CHECK (node_type IN ('Prompt','Search','Memory','Database','API','Logic','Email','Decision','Tool','Workflow','Human Approval','Action')),
  position jsonb NOT NULL DEFAULT '{"x":0,"y":0}'::jsonb CHECK (jsonb_typeof(position) = 'object'),
  config jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(config) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, agent_id, id),
  FOREIGN KEY (tenant_id, agent_id) REFERENCES agents(tenant_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS agent_nodes_agent_idx ON agent_nodes(tenant_id, agent_id);

CREATE TABLE IF NOT EXISTS agent_edges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL,
  source_node_id uuid NOT NULL,
  target_node_id uuid NOT NULL,
  source_port text NOT NULL DEFAULT 'output',
  target_port text NOT NULL DEFAULT 'input',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (source_node_id <> target_node_id),
  UNIQUE (tenant_id, agent_id, source_node_id, target_node_id, source_port, target_port),
  FOREIGN KEY (tenant_id, agent_id, source_node_id) REFERENCES agent_nodes(tenant_id, agent_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, agent_id, target_node_id) REFERENCES agent_nodes(tenant_id, agent_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS agent_edges_agent_idx ON agent_edges(tenant_id, agent_id);

CREATE TABLE IF NOT EXISTS audit_events (
  id bigserial PRIMARY KEY,
  tenant_id uuid REFERENCES tenants(id) ON DELETE SET NULL,
  actor_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  action text NOT NULL,
  resource_type text NOT NULL,
  resource_id text,
  request_id text,
  outcome text NOT NULL CHECK (outcome IN ('success','denied','failure')),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_events_tenant_time_idx ON audit_events(tenant_id, occurred_at DESC);

CREATE TABLE IF NOT EXISTS courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,100}$'),
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 180),
  summary text NOT NULL CHECK (length(summary) BETWEEN 1 AND 2_000),
  level text NOT NULL CHECK (level IN ('beginner','intermediate','advanced','expert','enterprise')),
  estimated_minutes integer NOT NULL CHECK (estimated_minutes BETWEEN 1 AND 20_000),
  objectives jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(objectives) = 'array'),
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS course_lessons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position > 0),
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 180),
  content_markdown text NOT NULL CHECK (length(content_markdown) BETWEEN 1 AND 30_000),
  project_prompt text NOT NULL DEFAULT '' CHECK (length(project_prompt) <= 8_000),
  assessment jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(assessment) = 'array'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (course_id, position),
  UNIQUE (course_id, id)
);
CREATE INDEX IF NOT EXISTS course_lessons_order_idx ON course_lessons(course_id, position);

INSERT INTO courses (slug, title, summary, level, estimated_minutes, objectives)
VALUES
  ('ai-foundations', 'AI Foundations', 'Understand core AI concepts, generative models, and safe everyday practice.', 'beginner', 55, '["Explain core AI terms","Describe how generative models produce outputs","Use a simple safety and verification checklist"]'::jsonb),
  ('prompt-engineering', 'Prompt Engineering', 'Design, test, and improve instructions for reliable model responses.', 'intermediate', 70, '["Structure a prompt around a clear task","Add context and constraints","Evaluate prompt changes with repeatable tests"]'::jsonb),
  ('build-your-first-agent', 'Build Your First Agent', 'Plan a bounded agent workflow with tools, state, and human approval.', 'advanced', 90, '["Define an agent boundary","Connect a tool to a task","Add human approval to consequential actions"]'::jsonb),
  ('rag-knowledge-systems', 'RAG and Knowledge Systems', 'Create a grounded retrieval workflow with source-aware answers.', 'expert', 100, '["Prepare source material for retrieval","Explain retrieval and grounding","Evaluate citations and retrieval quality"]'::jsonb),
  ('model-evaluation', 'Model Evaluation', 'Build evidence-based quality, safety, and regression evaluations.', 'advanced', 85, '["Write measurable evaluation criteria","Build representative test cases","Interpret quality and safety results"]'::jsonb),
  ('ai-for-enterprise', 'AI for Enterprise', 'Plan secure, governed AI adoption across teams and business processes.', 'enterprise', 110, '["Map data and decision risks","Design human oversight and controls","Plan staged deployment and monitoring"]'::jsonb)
ON CONFLICT (slug) DO UPDATE SET
  title = EXCLUDED.title,
  summary = EXCLUDED.summary,
  level = EXCLUDED.level,
  estimated_minutes = EXCLUDED.estimated_minutes,
  objectives = EXCLUDED.objectives,
  status = 'published',
  version = courses.version + 1,
  updated_at = now();

INSERT INTO course_lessons (course_id, position, title, content_markdown, project_prompt, assessment)
SELECT course.id, lesson.position, lesson.title, lesson.content_markdown, lesson.project_prompt, lesson.assessment::jsonb
FROM (VALUES
  ('ai-foundations', 1, 'What AI can and cannot do', $$Artificial intelligence is a broad family of methods that perform tasks such as classification, prediction, search, and language generation. A model is a learned function shaped by data and an objective. It does not automatically know whether a fluent answer is true.

Separate a system's capability from its reliability. Ask what input it received, what output it produced, and what evidence supports that output. For consequential decisions, keep a human responsible for checking the result.$$ , 'Write two tasks where AI can help and one decision that must remain with an accountable person.', $$[{"id":"q1","question":"Does a fluent model answer prove that its claim is true?","options":["Yes, fluency indicates verification","No, claims need evidence","Only for short answers"],"answerIndex":1,"explanation":"Fluency is a language property, not a source check."},{"id":"q2","question":"What is a useful first step before relying on an AI result?","options":["Identify the evidence and intended use","Assume the model remembers the latest facts","Remove human review"],"answerIndex":0,"explanation":"Reliability depends on use, evidence, and risk."}]$$),
  ('ai-foundations', 2, 'Generative models', $$A generative model estimates patterns in its training data and uses them to produce a continuation or other output. A language model typically selects tokens step by step from a distribution influenced by the prompt and its current context. This explains why small prompt changes can alter the response.

Generated content can be useful, incomplete, or mistaken. It may confidently combine familiar patterns without retrieving a verified source. Treat outputs as proposals until the task's evidence requirements are met.$$ , 'Explain in plain language why two runs of the same prompt can produce different wording.', $$[{"id":"q1","question":"What does a language model use to produce a response?","options":["A fixed lookup table only","Learned patterns and the current context","A guaranteed live fact database"],"answerIndex":1,"explanation":"Generation is conditioned on learned patterns and context."},{"id":"q2","question":"When should generated content be treated as verified?","options":["Whenever it sounds confident","When its claims are checked against suitable evidence","When it is longer than one paragraph"],"answerIndex":1,"explanation":"Confidence and length do not replace verification."}]$$),
  ('ai-foundations', 3, 'Safe use and verification', $$Start by classifying the data and the impact of a mistake. Use only approved information, minimize sensitive details, and check important claims against trustworthy sources. Keep a record of the prompt, output, source material, and human decision where the process requires auditability.

Escalate when the result affects safety, money, legal obligations, access, or a person's rights. A useful workflow states uncertainty and gives the reviewer a clear way to verify the output.$$ , 'Create a five-step checklist for reviewing an AI generated answer before sharing it.', $$[{"id":"q1","question":"What should increase human review?","options":["Higher impact of an error","A more polished writing style","A shorter prompt"],"answerIndex":0,"explanation":"Review effort should reflect the consequences of error."},{"id":"q2","question":"Which practice reduces unnecessary exposure?","options":["Send complete customer files by default","Minimize sensitive input and use approved data","Store API secrets in prompts"],"answerIndex":1,"explanation":"Data minimization reduces exposure."}]$$),
  ('prompt-engineering', 1, 'Define the task', $$A reliable prompt begins with an observable task. State the goal, audience, required inputs, output format, and success criteria. Replace vague requests such as “make this better” with measurable instructions such as “rewrite for a first-time reader in under 150 words and preserve all dates.”

Separate instructions from source material. Use clear labels so the model can distinguish rules, context, examples, and the data it should process. Do not include secrets or unrelated personal information.$$ , 'Turn a vague request into a task with an audience, constraints, format, and success criteria.', $$[{"id":"q1","question":"Which prompt is easier to evaluate?","options":["Make this great","Summarize for a new customer in three bullets and preserve dates","Do your best"],"answerIndex":1,"explanation":"It states the audience, structure, and a preservation rule."},{"id":"q2","question":"Why label source material separately from instructions?","options":["It clarifies how each part should be used","It guarantees factual accuracy","It removes the need to review"],"answerIndex":0,"explanation":"Clear boundaries reduce ambiguity but do not guarantee correctness."}]$$),
  ('prompt-engineering', 2, 'Context, constraints, and examples', $$Provide only the context needed for the task. Specify boundaries such as allowed sources, tone, length, and actions the model must not take. When a format matters, show a small example or provide a schema. Examples should represent the intended range and must not accidentally encode a false fact.

For structured output, define required fields and allowed values. Validate the returned structure in software; a prompt instruction alone cannot enforce a data contract.$$ , 'Write an instruction that asks for a JSON object with title, summary, and source_ids, then define validation rules.', $$[{"id":"q1","question":"What should enforce a structured output contract?","options":["Prompt wording only","A parser and schema validator","A longer example"],"answerIndex":1,"explanation":"Software validation checks whether output meets the contract."},{"id":"q2","question":"What is a risk of a poorly chosen example?","options":["It can teach the wrong pattern","It always improves accuracy","It disables generation"],"answerIndex":0,"explanation":"Examples influence behavior and must match the intended task."}]$$),
  ('prompt-engineering', 3, 'Test and improve prompts', $$Change one variable at a time and run the same representative test set before and after. Include ordinary cases, edge cases, and adversarial inputs. Compare outputs against a written rubric rather than choosing the answer that merely sounds best.

Record the prompt version, model, test cases, and observed failures. If a prompt change improves one case but harms another, decide which tradeoff is acceptable before deployment.$$ , 'Design five test cases and a three-point rubric for a prompt that extracts dates from text.', $$[{"id":"q1","question":"Why reuse a fixed test set when revising a prompt?","options":["To make changes comparable","To guarantee every future input works","To avoid writing evaluation criteria"],"answerIndex":0,"explanation":"A stable test set supports a meaningful before/after comparison."},{"id":"q2","question":"What should happen when a change helps one test but harms another?","options":["Ignore the regression","Review the tradeoff against the task rubric","Deploy immediately"],"answerIndex":1,"explanation":"Tradeoffs should be evaluated against explicit requirements."}]$$),
  ('build-your-first-agent', 1, 'Define an agent boundary', $$An agent combines a model with a goal, state, and permitted tools. Begin with a narrow task and write down the allowed inputs, permitted actions, forbidden actions, and stop conditions. A well-defined boundary makes testing and access control possible.

Keep the agent informational until its behavior is reliable. Give each tool the least privilege needed, and require approval before actions that change external systems or affect people.$$ , 'Draft a one-page charter for a research agent with explicit allowed and forbidden actions.', $$[{"id":"q1","question":"What makes an agent boundary useful?","options":["It defines allowed work and stop conditions","It grants every tool by default","It guarantees the model follows instructions"],"answerIndex":0,"explanation":"Boundaries define what the agent may attempt and when it must stop."},{"id":"q2","question":"How should tool access be assigned?","options":["Least privilege for the task","Administrator access to avoid errors","Shared credentials in the prompt"],"answerIndex":0,"explanation":"Least privilege limits the effect of a mistake."}]$$),
  ('build-your-first-agent', 2, 'Tools, state, and workflow', $$Model reasoning and tool execution are separate steps. A tool should have a typed input, validated output, explicit permission, timeout, and error path. Store only the state needed to continue the task, and define how long it is retained.

Workflows should be explicit about transitions, retries, and limits. An agent should not silently repeat a costly or irreversible action when a tool fails.$$ , 'Map a three-node agent workflow and define the failure and retry behavior for each node.', $$[{"id":"q1","question":"What should a tool boundary include?","options":["Validated inputs and bounded execution","Unlimited retries","Hidden credentials in model context"],"answerIndex":0,"explanation":"Tool contracts and limits make execution safer and testable."},{"id":"q2","question":"What should happen after an irreversible tool failure?","options":["Repeat until it works","Stop and request human review","Hide the error"],"answerIndex":1,"explanation":"Irreversible actions need explicit failure handling."}]$$),
  ('build-your-first-agent', 3, 'Human approval and release', $$Place approval gates before consequential actions. Show the reviewer the proposed action, relevant evidence, expected effect, and a way to reject or edit it. Log the decision and the version of the workflow that produced it.

Before release, test normal behavior, denied tools, malformed input, timeouts, and prompt injection. Start with a limited group, observe results, and retain a rollback path.$$ , 'Design an approval screen for a workflow that proposes but does not send a customer email.', $$[{"id":"q1","question":"What must a reviewer see before approving an action?","options":["The proposed action and its expected effect","Only a green status icon","The model's hidden internal reasoning"],"answerIndex":0,"explanation":"Reviewers need the action, context, and consequences to decide."},{"id":"q2","question":"What does a safe initial rollout include?","options":["A limited group and rollback path","Automatic access for every tenant","No monitoring"],"answerIndex":0,"explanation":"A staged rollout helps detect issues and recover."}]$$),
  ('rag-knowledge-systems', 1, 'Prepare source material', $$Retrieval-augmented generation (RAG) retrieves source passages and provides them to a model as context. Begin by selecting material the workspace is allowed to use. Record provenance, owner, update date, access rules, and a checksum before parsing.

Parsing should preserve useful structure such as headings and tables. Scan files before indexing, reject unsupported or unsafe content, and keep an immutable link from each indexed chunk to its source document.$$ , 'Write an ingestion checklist for a policy document, including permission, scan, parse, and provenance checks.', $$[{"id":"q1","question":"Why keep a link from a chunk back to its source?","options":["To support citation and review","To make the vector larger","To avoid access controls"],"answerIndex":0,"explanation":"Source links support traceability and inspection."},{"id":"q2","question":"When should untrusted uploads be indexed?","options":["Immediately after upload","After scanning and validation","Before checking permission"],"answerIndex":1,"explanation":"Untrusted content must be checked before processing."}]$$),
  ('rag-knowledge-systems', 2, 'Retrieval and grounded answers', $$A RAG request typically embeds a query, retrieves candidate chunks, applies filters and ranking, then gives selected passages to a model. Tenant and document permissions must be applied during retrieval, before the model sees content. A citation should point to a source the user can access.

Ask the model to distinguish supported claims from missing evidence. If the retrieved context does not answer the question, the system should say so instead of inventing a citation.$$ , 'Sketch a query flow that filters by tenant and permissions before sending passages to a model.', $$[{"id":"q1","question":"When should access filtering happen?","options":["Before retrieved content is sent to the model","After the response is shown","Only when logging"],"answerIndex":0,"explanation":"Unauthorized source content must never enter model context."},{"id":"q2","question":"What should the system do when sources do not answer?","options":["Say evidence is insufficient","Invent a citation","Use another tenant's documents"],"answerIndex":0,"explanation":"Missing evidence should be surfaced clearly."}]$$),
  ('rag-knowledge-systems', 3, 'Evaluate RAG quality', $$Measure retrieval and answer quality separately. Retrieval tests ask whether the right source appears in the results. Answer tests check whether claims follow from those sources, citations are correct, and uncertainty is handled. Include questions with no answer in the corpus.

Track source freshness and permission changes. When a source is removed or access changes, reindexing and deletion must propagate to derived chunks, caches, and long-term memory.$$ , 'Create a ten-question evaluation set with answerable, unanswerable, and permission-sensitive cases.', $$[{"id":"q1","question":"Why score retrieval separately from generated answers?","options":["It isolates where quality failed","It makes citations unnecessary","It guarantees no hallucinations"],"answerIndex":0,"explanation":"Separate measures help locate retrieval versus generation failures."},{"id":"q2","question":"What must happen when a source is deleted?","options":["Remove derived chunks and cached copies according to policy","Keep the vector forever","Continue citing it"],"answerIndex":0,"explanation":"Deletion must propagate to derived representations."}]$$),
  ('model-evaluation', 1, 'Write measurable criteria', $$An evaluation criterion should describe an observable behavior and a decision rule. “Good answer” is too vague; “extract every date in ISO format and cite the source span” can be checked. Separate correctness, completeness, safety, and style so one dimension does not hide another.

Define which failures are critical and which can be traded off. Use human reviewers to resolve ambiguous cases and record the reason for their decision.$$ , 'Turn three vague quality goals into observable criteria with pass/fail rules.', $$[{"id":"q1","question":"Which criterion is measurable?","options":["The answer should feel smart","Every extracted date matches a source span","Use a beautiful tone"],"answerIndex":1,"explanation":"It defines an observable relationship that can be checked."},{"id":"q2","question":"Why separate safety from style?","options":["A style score should not hide a safety failure","They are always the same measure","Safety cannot be evaluated"],"answerIndex":0,"explanation":"Distinct dimensions make critical failures visible."}]$$),
  ('model-evaluation', 2, 'Build representative test sets', $$A useful test set reflects actual users, common inputs, edge cases, and foreseeable misuse. Keep a held-out set for final comparison so prompt or model tuning does not repeatedly optimize against the same examples. Remove personal data unless it is explicitly approved and protected.

Version the test set and record its source. Changes to the set can change the measured result, so compare versions deliberately.$$ , 'Propose a balanced test set for a support assistant, including edge and adversarial cases.', $$[{"id":"q1","question":"Why keep a held-out evaluation set?","options":["To reduce tuning directly to the final test cases","To avoid testing edge cases","To make results incomparable"],"answerIndex":0,"explanation":"Held-out cases provide a less biased final check."},{"id":"q2","question":"What should accompany a test set?","options":["Version and provenance","Only the average score","A customer password"],"answerIndex":0,"explanation":"Provenance and version help reproduce results."}]$$),
  ('model-evaluation', 3, 'Judges, consensus, and safety', $$Automated judges can apply a rubric at scale, but judge outputs are themselves model outputs and can be biased or inconsistent. Compare judges against human-labeled examples, inspect disagreement, and use consensus only when the judges have been independently validated for the task.

Do not fabricate confidence, accuracy, safety, hallucination, or reasoning scores. Return “not evaluated” when the required evidence or evaluator is unavailable.$$ , 'Write a review policy for cases where two model judges disagree on a safety criterion.', $$[{"id":"q1","question":"What should happen when model judges disagree?","options":["Escalate using a defined human review policy","Average scores without review","Choose the highest score"],"answerIndex":0,"explanation":"Disagreement can signal uncertainty requiring review."},{"id":"q2","question":"When should an evaluation score be omitted?","options":["When no validated evaluator or evidence is available","When the score is low","Never"],"answerIndex":0,"explanation":"Unknown is more accurate than an invented score."}]$$),
  ('ai-for-enterprise', 1, 'Map risks and data boundaries', $$Begin enterprise adoption by mapping the workflow, data classes, users, decisions, and impact of error. Identify where data is collected, transformed, sent to a model, stored, and deleted. Check vendor terms and regional requirements before using sensitive or regulated information.

Assign an accountable business owner and a technical owner. Define acceptable use, prohibited use, escalation paths, and a process for affected people to report errors.$$ , 'Create a data-flow and risk register for an internal knowledge assistant.', $$[{"id":"q1","question":"What should a data-flow map include?","options":["Collection, model transfer, storage, and deletion","Only the user interface","The marketing tagline"],"answerIndex":0,"explanation":"Each data handling stage affects risk and control design."},{"id":"q2","question":"Who should own a high-impact AI workflow?","options":["Named accountable business and technical owners","No one if a model is used","The end user alone"],"answerIndex":0,"explanation":"Ownership makes decisions and remediation accountable."}]$$),
  ('ai-for-enterprise', 2, 'Identity, access, and oversight', $$Use strong identity, tenant isolation, least privilege, and auditable approvals. Separate configuration privileges from ordinary use. Protect provider credentials in a managed vault, rotate them, and keep secret values out of browser code, logs, prompts, and model outputs.

Define when a human must approve, when the system must stop, and how to revoke a tool or provider connection quickly.$$ , 'Design role boundaries for a model administrator, builder, learner, and auditor.', $$[{"id":"q1","question":"Where should provider secrets live?","options":["A managed server-side secret vault","Browser local storage","An agent prompt"],"answerIndex":0,"explanation":"A server-side vault supports controlled access and rotation."},{"id":"q2","question":"What should an action-approval policy specify?","options":["Approval conditions, stop conditions, and revocation","Only the button color","Unbounded access"],"answerIndex":0,"explanation":"Clear control conditions support safe operation."}]$$),
  ('ai-for-enterprise', 3, 'Deploy, monitor, and govern', $$Release in stages: offline evaluation, limited pilot, measured expansion, and continued review. Set thresholds for latency, quality, safety, cost, and human escalation. Keep a rollback plan and make owners responsible for responding to incidents.

Review performance across user groups and workflows. Reassess the system when the model, data, prompt, tools, or business process changes. Preserve evidence needed for audits and honor retention and deletion rules.$$ , 'Write launch gates and rollback triggers for a customer-facing AI assistant.', $$[{"id":"q1","question":"What should trigger a reassessment?","options":["A material change to model, data, prompt, or workflow","A new logo only","Nothing after launch"],"answerIndex":0,"explanation":"Changes can alter system behavior and risk."},{"id":"q2","question":"What should a rollout include?","options":["Measured stages and a rollback plan","Immediate global exposure","No success or stop criteria"],"answerIndex":0,"explanation":"Staged releases and rollback limit exposure."}]$$)
) AS lesson(slug, position, title, content_markdown, project_prompt, assessment)
JOIN courses course ON course.slug = lesson.slug
ON CONFLICT (course_id, position) DO UPDATE SET
  title = EXCLUDED.title,
  content_markdown = EXCLUDED.content_markdown,
  project_prompt = EXCLUDED.project_prompt,
  assessment = EXCLUDED.assessment;

CREATE TABLE IF NOT EXISTS learning_enrollments (
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'enrolled' CHECK (status IN ('enrolled','completed','withdrawn')),
  progress_percent numeric(5,2) NOT NULL DEFAULT 0 CHECK (progress_percent BETWEEN 0 AND 100),
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  PRIMARY KEY (tenant_id, user_id, course_id),
  CHECK ((status = 'completed') = (completed_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS learning_enrollments_user_idx ON learning_enrollments(tenant_id, user_id, enrolled_at DESC);

CREATE TABLE IF NOT EXISTS lesson_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  lesson_id uuid NOT NULL,
  answers jsonb NOT NULL CHECK (jsonb_typeof(answers) = 'array'),
  score numeric(5,2) NOT NULL CHECK (score BETWEEN 0 AND 100),
  passed boolean NOT NULL,
  attempted_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (course_id, lesson_id) REFERENCES course_lessons(course_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS lesson_attempts_user_idx ON lesson_attempts(tenant_id, user_id, course_id, attempted_at DESC);

CREATE TABLE IF NOT EXISTS lesson_progress (
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  lesson_id uuid NOT NULL,
  best_score numeric(5,2) NOT NULL CHECK (best_score BETWEEN 0 AND 100),
  passed boolean NOT NULL DEFAULT false,
  last_attempt_id uuid NOT NULL REFERENCES lesson_attempts(id) ON DELETE RESTRICT,
  completed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, user_id, course_id, lesson_id),
  FOREIGN KEY (course_id, lesson_id) REFERENCES course_lessons(course_id, id) ON DELETE RESTRICT,
  CHECK (passed = (completed_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS lesson_progress_course_idx ON lesson_progress(tenant_id, user_id, course_id, passed);

-- Request middleware must set these transaction-local values only after a
-- verified identity and tenant-membership check. Missing values fail closed.
CREATE OR REPLACE FUNCTION vaxi_current_tenant_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.tenant_id', true), '')::uuid
$$;
CREATE OR REPLACE FUNCTION vaxi_current_user_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.user_id', true), '')::uuid
$$;
CREATE OR REPLACE FUNCTION vaxi_current_oidc_issuer() RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.oidc_issuer', true), '')
$$;
CREATE OR REPLACE FUNCTION vaxi_current_oidc_subject() RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.oidc_subject', true), '')
$$;
CREATE OR REPLACE FUNCTION vaxi_has_tenant_role(target_tenant_id uuid, allowed_roles text[]) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM tenant_memberships membership
    WHERE membership.tenant_id = target_tenant_id
      AND membership.user_id = vaxi_current_user_id()
      AND membership.status = 'active'
      AND membership.role = ANY(allowed_roles)
  )
$$;

ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenants FORCE ROW LEVEL SECURITY;
CREATE POLICY tenants_member_read ON tenants
  FOR SELECT USING (
    created_by = vaxi_current_user_id()
    OR vaxi_has_tenant_role(id, ARRAY['owner','admin','developer','researcher','learner','viewer'])
  );
CREATE POLICY tenants_owner_create ON tenants
  FOR INSERT WITH CHECK (id = vaxi_current_tenant_id() AND created_by = vaxi_current_user_id());
CREATE POLICY tenants_owner_update ON tenants
  FOR UPDATE
  USING (id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(id, ARRAY['owner','admin']))
  WITH CHECK (id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(id, ARRAY['owner','admin']));
CREATE POLICY tenants_owner_delete ON tenants
  FOR DELETE USING (id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(id, ARRAY['owner']));

ALTER TABLE app_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_users FORCE ROW LEVEL SECURITY;
CREATE POLICY app_users_verified_identity ON app_users
  FOR ALL
  USING (
    id = vaxi_current_user_id()
    OR (
      external_issuer = vaxi_current_oidc_issuer()
      AND external_subject = vaxi_current_oidc_subject()
    )
  )
  WITH CHECK (
    id = vaxi_current_user_id()
    OR (
      external_issuer = vaxi_current_oidc_issuer()
      AND external_subject = vaxi_current_oidc_subject()
    )
  );

ALTER TABLE tenant_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_memberships FORCE ROW LEVEL SECURITY;
CREATE POLICY memberships_self_read ON tenant_memberships
  FOR SELECT USING (
    user_id = vaxi_current_user_id()
  );
CREATE POLICY memberships_owner_bootstrap ON tenant_memberships
  FOR INSERT WITH CHECK (
    tenant_id = vaxi_current_tenant_id()
    AND user_id = vaxi_current_user_id()
    AND role = 'owner'
    AND EXISTS (
      SELECT 1 FROM tenants tenant
      WHERE tenant.id = tenant_memberships.tenant_id
        AND tenant.created_by = vaxi_current_user_id()
    )
  );

ALTER TABLE provider_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE provider_connections FORCE ROW LEVEL SECURITY;
CREATE POLICY provider_connections_member_read ON provider_connections
  FOR SELECT USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','learner','viewer']));
CREATE POLICY provider_connections_admin_insert ON provider_connections
  FOR INSERT WITH CHECK (tenant_id = vaxi_current_tenant_id() AND created_by = vaxi_current_user_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin']));
CREATE POLICY provider_connections_admin_update ON provider_connections
  FOR UPDATE USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin']))
  WITH CHECK (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin']));
CREATE POLICY provider_connections_admin_delete ON provider_connections
  FOR DELETE USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin']));

ALTER TABLE model_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE model_registry FORCE ROW LEVEL SECURITY;
CREATE POLICY model_registry_tenant_member ON model_registry
  FOR SELECT USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','learner','viewer']));
CREATE POLICY model_registry_author_insert ON model_registry
  FOR INSERT WITH CHECK (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer']));
CREATE POLICY model_registry_author_update ON model_registry
  FOR UPDATE USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer']))
  WITH CHECK (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer']));
CREATE POLICY model_registry_admin_delete ON model_registry
  FOR DELETE USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin']));

ALTER TABLE training_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE training_jobs FORCE ROW LEVEL SECURITY;
CREATE POLICY training_jobs_member_read ON training_jobs
  FOR SELECT USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','learner','viewer']));
CREATE POLICY training_jobs_author_insert ON training_jobs
  FOR INSERT WITH CHECK (tenant_id = vaxi_current_tenant_id() AND created_by = vaxi_current_user_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']));
CREATE POLICY training_jobs_author_update ON training_jobs
  FOR UPDATE USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']))
  WITH CHECK (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']));
CREATE POLICY training_jobs_admin_delete ON training_jobs
  FOR DELETE USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin']));

ALTER TABLE knowledge_bases ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_bases FORCE ROW LEVEL SECURITY;
CREATE POLICY knowledge_bases_member_read ON knowledge_bases
  FOR SELECT USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','learner','viewer']));
CREATE POLICY knowledge_bases_author_insert ON knowledge_bases
  FOR INSERT WITH CHECK (tenant_id = vaxi_current_tenant_id() AND created_by = vaxi_current_user_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']));
CREATE POLICY knowledge_bases_author_update ON knowledge_bases
  FOR UPDATE USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']))
  WITH CHECK (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']));
CREATE POLICY knowledge_bases_admin_delete ON knowledge_bases
  FOR DELETE USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin']));

ALTER TABLE knowledge_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_sources FORCE ROW LEVEL SECURITY;
CREATE POLICY knowledge_sources_member_read ON knowledge_sources
  FOR SELECT USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','learner','viewer']));
CREATE POLICY knowledge_sources_author_insert ON knowledge_sources
  FOR INSERT WITH CHECK (tenant_id = vaxi_current_tenant_id() AND created_by = vaxi_current_user_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']));
CREATE POLICY knowledge_sources_author_update ON knowledge_sources
  FOR UPDATE USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']))
  WITH CHECK (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']));
CREATE POLICY knowledge_sources_admin_delete ON knowledge_sources
  FOR DELETE USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin']));

ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_events FORCE ROW LEVEL SECURITY;
CREATE POLICY audit_events_admin_read ON audit_events
  FOR SELECT USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin']));
CREATE POLICY audit_events_member_insert ON audit_events
  FOR INSERT WITH CHECK (
    tenant_id = vaxi_current_tenant_id()
    AND actor_id = vaxi_current_user_id()
    AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','learner','viewer'])
  );

ALTER TABLE agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE agents FORCE ROW LEVEL SECURITY;
CREATE POLICY agents_member_read ON agents
  FOR SELECT USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','learner','viewer']));
CREATE POLICY agents_author_insert ON agents
  FOR INSERT WITH CHECK (tenant_id = vaxi_current_tenant_id() AND created_by = vaxi_current_user_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']));
CREATE POLICY agents_author_update ON agents
  FOR UPDATE USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']))
  WITH CHECK (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']));
CREATE POLICY agents_admin_delete ON agents
  FOR DELETE USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin']));

ALTER TABLE agent_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_nodes FORCE ROW LEVEL SECURITY;
CREATE POLICY agent_nodes_member_read ON agent_nodes
  FOR SELECT USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','learner','viewer']));
CREATE POLICY agent_nodes_author_insert ON agent_nodes
  FOR INSERT WITH CHECK (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']));
CREATE POLICY agent_nodes_author_update ON agent_nodes
  FOR UPDATE USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']))
  WITH CHECK (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']));
CREATE POLICY agent_nodes_admin_delete ON agent_nodes
  FOR DELETE USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin']));

ALTER TABLE agent_edges ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_edges FORCE ROW LEVEL SECURITY;
CREATE POLICY agent_edges_member_read ON agent_edges
  FOR SELECT USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','learner','viewer']));
CREATE POLICY agent_edges_author_insert ON agent_edges
  FOR INSERT WITH CHECK (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']));
CREATE POLICY agent_edges_author_update ON agent_edges
  FOR UPDATE USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']))
  WITH CHECK (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']));
CREATE POLICY agent_edges_admin_delete ON agent_edges
  FOR DELETE USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin']));

ALTER TABLE courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE courses FORCE ROW LEVEL SECURITY;
CREATE POLICY published_courses_read ON courses
  FOR SELECT USING (status = 'published');

ALTER TABLE course_lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE course_lessons FORCE ROW LEVEL SECURITY;
CREATE POLICY published_course_lessons_read ON course_lessons
  FOR SELECT USING (EXISTS (
    SELECT 1 FROM courses course
    WHERE course.id = course_lessons.course_id AND course.status = 'published'
  ));

ALTER TABLE learning_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_enrollments FORCE ROW LEVEL SECURITY;
CREATE POLICY learning_enrollments_self_or_admin_read ON learning_enrollments
  FOR SELECT USING (
    tenant_id = vaxi_current_tenant_id()
    AND (user_id = vaxi_current_user_id() OR vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin']))
  );
CREATE POLICY learning_enrollments_self_insert ON learning_enrollments
  FOR INSERT WITH CHECK (
    tenant_id = vaxi_current_tenant_id()
    AND user_id = vaxi_current_user_id()
    AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','learner','viewer'])
  );
CREATE POLICY learning_enrollments_self_update ON learning_enrollments
  FOR UPDATE USING (tenant_id = vaxi_current_tenant_id() AND user_id = vaxi_current_user_id())
  WITH CHECK (tenant_id = vaxi_current_tenant_id() AND user_id = vaxi_current_user_id());

ALTER TABLE lesson_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE lesson_attempts FORCE ROW LEVEL SECURITY;
CREATE POLICY lesson_attempts_self_or_admin_read ON lesson_attempts
  FOR SELECT USING (
    tenant_id = vaxi_current_tenant_id()
    AND (user_id = vaxi_current_user_id() OR vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin']))
  );
CREATE POLICY lesson_attempts_self_insert ON lesson_attempts
  FOR INSERT WITH CHECK (
    tenant_id = vaxi_current_tenant_id()
    AND user_id = vaxi_current_user_id()
    AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','learner','viewer'])
  );

ALTER TABLE lesson_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE lesson_progress FORCE ROW LEVEL SECURITY;
CREATE POLICY lesson_progress_self_or_admin_read ON lesson_progress
  FOR SELECT USING (
    tenant_id = vaxi_current_tenant_id()
    AND (user_id = vaxi_current_user_id() OR vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin']))
  );
CREATE POLICY lesson_progress_self_insert ON lesson_progress
  FOR INSERT WITH CHECK (
    tenant_id = vaxi_current_tenant_id()
    AND user_id = vaxi_current_user_id()
    AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','learner','viewer'])
  );
CREATE POLICY lesson_progress_self_update ON lesson_progress
  FOR UPDATE USING (tenant_id = vaxi_current_tenant_id() AND user_id = vaxi_current_user_id())
  WITH CHECK (tenant_id = vaxi_current_tenant_id() AND user_id = vaxi_current_user_id());

