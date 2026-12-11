-- Complete published learning path coverage for all five Academy levels.
-- Existing paths and progress records remain intact; this migration only adds
-- the advanced and expert tracks to the ordered curriculum.

INSERT INTO learning_paths (slug, title, summary, level, skill_tags) VALUES
  ('advanced-ai-systems-track', 'Advanced AI Systems Track', 'Design bounded agents and measure their behavior with repeatable evaluation.', 'advanced', '["agents","workflow design","evaluation"]'::jsonb),
  ('expert-retrieval-track', 'Expert Retrieval Track', 'Build and assess source-grounded retrieval systems with permission-aware evidence.', 'expert', '["RAG","retrieval","source validation"]'::jsonb)
ON CONFLICT (slug) DO UPDATE SET
  title = EXCLUDED.title,
  summary = EXCLUDED.summary,
  level = EXCLUDED.level,
  skill_tags = EXCLUDED.skill_tags,
  status = 'published',
  updated_at = now();

INSERT INTO learning_path_courses (path_id, course_id, position, required)
SELECT path.id, course.id, item.position, true
FROM (VALUES
  ('advanced-ai-systems-track', 'build-your-first-agent', 1),
  ('advanced-ai-systems-track', 'model-evaluation', 2),
  ('expert-retrieval-track', 'rag-knowledge-systems', 1),
  ('expert-retrieval-track', 'model-evaluation', 2)
) AS item(path_slug, course_slug, position)
JOIN learning_paths path ON path.slug = item.path_slug AND path.status = 'published'
JOIN courses course ON course.slug = item.course_slug AND course.status = 'published'
ON CONFLICT (path_id, course_id) DO UPDATE SET
  position = EXCLUDED.position,
  required = EXCLUDED.required;
