-- Workspace-owned Academy authoring with role-scoped draft visibility.
-- Existing seed content remains shared by keeping tenant_id NULL.

ALTER TABLE courses ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES tenants(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS courses_tenant_status_idx ON courses(tenant_id, status, updated_at DESC);

DROP POLICY IF EXISTS published_courses_read ON courses;
CREATE POLICY published_courses_read ON courses FOR SELECT USING (
  status = 'published' AND (tenant_id IS NULL OR tenant_id = vaxi_current_tenant_id())
);
DROP POLICY IF EXISTS courses_author_manage ON courses;
CREATE POLICY courses_author_manage ON courses FOR ALL
  USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','researcher']))
  WITH CHECK (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','researcher']));

DROP POLICY IF EXISTS published_course_lessons_read ON course_lessons;
CREATE POLICY published_course_lessons_read ON course_lessons FOR SELECT USING (EXISTS (
  SELECT 1 FROM courses course WHERE course.id = course_lessons.course_id
    AND course.status = 'published' AND (course.tenant_id IS NULL OR course.tenant_id = vaxi_current_tenant_id())
));
DROP POLICY IF EXISTS course_lessons_author_manage ON course_lessons;
CREATE POLICY course_lessons_author_manage ON course_lessons FOR ALL
  USING (EXISTS (
    SELECT 1 FROM courses course WHERE course.id = course_lessons.course_id
      AND course.tenant_id = vaxi_current_tenant_id()
      AND vaxi_has_tenant_role(course.tenant_id, ARRAY['owner','admin','researcher'])
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM courses course WHERE course.id = course_lessons.course_id
      AND course.tenant_id = vaxi_current_tenant_id()
      AND vaxi_has_tenant_role(course.tenant_id, ARRAY['owner','admin','researcher'])
  ));

ALTER TABLE learning_paths ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES tenants(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS learning_paths_tenant_status_idx ON learning_paths(tenant_id, status, updated_at DESC);

DROP POLICY IF EXISTS learning_paths_published_read ON learning_paths;
CREATE POLICY learning_paths_published_read ON learning_paths FOR SELECT USING (
  status = 'published' AND (tenant_id IS NULL OR tenant_id = vaxi_current_tenant_id())
);
DROP POLICY IF EXISTS learning_paths_author_manage ON learning_paths;
CREATE POLICY learning_paths_author_manage ON learning_paths FOR ALL
  USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','researcher']))
  WITH CHECK (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','researcher']));

DROP POLICY IF EXISTS learning_path_courses_published_read ON learning_path_courses;
CREATE POLICY learning_path_courses_published_read ON learning_path_courses FOR SELECT USING (EXISTS (
  SELECT 1 FROM learning_paths path WHERE path.id = path_id
    AND path.status = 'published' AND (path.tenant_id IS NULL OR path.tenant_id = vaxi_current_tenant_id())
));
DROP POLICY IF EXISTS learning_path_courses_author_manage ON learning_path_courses;
CREATE POLICY learning_path_courses_author_manage ON learning_path_courses FOR ALL
  USING (EXISTS (
    SELECT 1 FROM learning_paths path WHERE path.id = path_id
      AND path.tenant_id = vaxi_current_tenant_id()
      AND vaxi_has_tenant_role(path.tenant_id, ARRAY['owner','admin','researcher'])
  ))
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM learning_paths path WHERE path.id = path_id
        AND path.tenant_id = vaxi_current_tenant_id()
        AND vaxi_has_tenant_role(path.tenant_id, ARRAY['owner','admin','researcher'])
    )
    AND EXISTS (
      SELECT 1 FROM courses course WHERE course.id = course_id
        AND (course.tenant_id IS NULL OR course.tenant_id = vaxi_current_tenant_id())
    )
  );
