-- VAXI Academy learning paths and verifiable course completion records.
-- Progress continues to use the tenant-scoped enrollment and lesson tables
-- established in 001_vaxi_platform_core.sql.

CREATE TABLE IF NOT EXISTS learning_paths (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,100}$'),
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 180),
  summary text NOT NULL CHECK (length(summary) BETWEEN 1 AND 2_000),
  level text NOT NULL CHECK (level IN ('beginner','intermediate','advanced','expert','enterprise')),
  skill_tags jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(skill_tags) = 'array'),
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS learning_path_courses (
  path_id uuid NOT NULL REFERENCES learning_paths(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position > 0),
  required boolean NOT NULL DEFAULT true,
  PRIMARY KEY (path_id, course_id),
  UNIQUE (path_id, position)
);
CREATE INDEX IF NOT EXISTS learning_path_courses_order_idx ON learning_path_courses(path_id, position);

CREATE TABLE IF NOT EXISTS learning_certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  certificate_code text NOT NULL UNIQUE CHECK (length(certificate_code) BETWEEN 16 AND 80),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  issued_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, user_id, course_id)
);
CREATE INDEX IF NOT EXISTS learning_certificates_owner_idx ON learning_certificates(tenant_id, user_id, issued_at DESC);

CREATE TABLE IF NOT EXISTS course_project_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  lesson_id uuid NOT NULL,
  submission_markdown text NOT NULL CHECK (length(submission_markdown) BETWEEN 20 AND 8_000),
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','reviewed','returned')),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewer_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  reviewer_feedback text NOT NULL DEFAULT '' CHECK (length(reviewer_feedback) <= 8_000),
  FOREIGN KEY (course_id, lesson_id) REFERENCES course_lessons(course_id, id) ON DELETE RESTRICT,
  UNIQUE (tenant_id, user_id, course_id, lesson_id)
);
CREATE INDEX IF NOT EXISTS course_project_submissions_queue_idx ON course_project_submissions(tenant_id, status, submitted_at DESC);

INSERT INTO learning_paths (slug, title, summary, level, skill_tags) VALUES
 ('ai-foundations-track', 'AI Foundations Track', 'Build core AI literacy, prompt skills, and safe evaluation habits.', 'beginner', '["AI literacy","prompting","responsible use"]'::jsonb),
 ('ai-builder-track', 'AI Builder Track', 'Progress from prompt design into agents, retrieval, and evaluation.', 'intermediate', '["prompt engineering","agents","RAG","evaluation"]'::jsonb),
 ('enterprise-ai-track', 'Enterprise AI Track', 'Apply AI systems with governance, security, and operational controls.', 'enterprise', '["governance","security","deployment","measurement"]'::jsonb)
ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title, summary = EXCLUDED.summary,
 level = EXCLUDED.level, skill_tags = EXCLUDED.skill_tags, status = 'published', updated_at = now();

INSERT INTO learning_path_courses (path_id, course_id, position)
SELECT path.id, course.id, item.position
FROM (VALUES
 ('ai-foundations-track','ai-foundations',1), ('ai-foundations-track','prompt-engineering',2),
 ('ai-builder-track','prompt-engineering',1), ('ai-builder-track','build-your-first-agent',2),
 ('ai-builder-track','rag-knowledge-systems',3), ('ai-builder-track','model-evaluation',4),
 ('enterprise-ai-track','ai-foundations',1), ('enterprise-ai-track','model-evaluation',2), ('enterprise-ai-track','ai-for-enterprise',3)
) AS item(path_slug, course_slug, position)
JOIN learning_paths path ON path.slug = item.path_slug
JOIN courses course ON course.slug = item.course_slug
ON CONFLICT (path_id, course_id) DO UPDATE SET position = EXCLUDED.position;

ALTER TABLE learning_paths ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_paths FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS learning_paths_published_read ON learning_paths;
CREATE POLICY learning_paths_published_read ON learning_paths FOR SELECT USING (status = 'published');

ALTER TABLE learning_path_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_path_courses FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS learning_path_courses_published_read ON learning_path_courses;
CREATE POLICY learning_path_courses_published_read ON learning_path_courses FOR SELECT USING (
  EXISTS (SELECT 1 FROM learning_paths path WHERE path.id = path_id AND path.status = 'published')
);

ALTER TABLE learning_certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_certificates FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS learning_certificates_owner_read ON learning_certificates;
CREATE POLICY learning_certificates_owner_read ON learning_certificates FOR SELECT USING (
  tenant_id = vaxi_current_tenant_id()
  AND (user_id = vaxi_current_user_id() OR vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin']))
);
DROP POLICY IF EXISTS learning_certificates_learner_insert ON learning_certificates;
CREATE POLICY learning_certificates_learner_insert ON learning_certificates FOR INSERT WITH CHECK (
  tenant_id = vaxi_current_tenant_id() AND user_id = vaxi_current_user_id()
  AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','learner','viewer'])
);

ALTER TABLE course_project_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE course_project_submissions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS course_project_submissions_owner_read ON course_project_submissions;
CREATE POLICY course_project_submissions_owner_read ON course_project_submissions FOR SELECT USING (
  tenant_id = vaxi_current_tenant_id()
  AND (user_id = vaxi_current_user_id() OR vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin']))
);
DROP POLICY IF EXISTS course_project_submissions_learner_write ON course_project_submissions;
CREATE POLICY course_project_submissions_learner_write ON course_project_submissions FOR ALL USING (
  tenant_id = vaxi_current_tenant_id() AND user_id = vaxi_current_user_id()
) WITH CHECK (
  tenant_id = vaxi_current_tenant_id() AND user_id = vaxi_current_user_id()
  AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','learner'])
);

-- Public verification returns only non-identifying certificate facts.
CREATE OR REPLACE FUNCTION vaxi_verify_academy_certificate(requested_code text)
RETURNS TABLE (course_title text, course_level text, issued_at timestamptz, certificate_code text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public SET row_security = off AS $$
  SELECT course.title, course.level, certificate.issued_at, certificate.certificate_code
  FROM public.learning_certificates certificate
  JOIN public.courses course ON course.id = certificate.course_id
  WHERE certificate.certificate_code = requested_code
$$;
REVOKE ALL ON FUNCTION vaxi_verify_academy_certificate(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vaxi_verify_academy_certificate(text) TO PUBLIC;

