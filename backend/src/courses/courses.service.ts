import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { VaxiPrincipal } from '../auth/identity.service';
import { TenantDatabaseService } from '../tenants/tenant-database.service';
import { POSTGRES_POOL } from '../tokens';
import type { SubmitLessonDto } from './submit-lesson.dto';
import type { SubmitProjectDto } from './submit-project.dto';
import type { ReviewProjectDto } from './review-project.dto';

type AssessmentQuestion = { id: string; question: string; options: string[]; answerIndex: number; explanation: string };
const assessmentForLearners = (assessment: AssessmentQuestion[]) => assessment.map(({ id, question, options }) => ({ id, question, options }));

type AdaptiveCourse = { slug: string; title: string; status?: string; progressPercent?: number | string };
type AdaptivePath = { courses: AdaptiveCourse[] };
export function recommendNextLearningStep(paths: AdaptivePath[], latestUnpassed?: {
  courseSlug: string; courseTitle: string; lessonTitle: string; score: number;
} | null) {
  const courses = paths.flatMap((path) => path.courses ?? []);
  const active = courses.find((course) => course.status === 'enrolled' && Number(course.progressPercent) < 100);
  const next = courses.find((course) => course.status !== 'completed');
  if (latestUnpassed) return {
    courseSlug: latestUnpassed.courseSlug,
    courseTitle: latestUnpassed.courseTitle,
    reason: `Review “${latestUnpassed.lessonTitle}” and retry its knowledge check after scoring ${latestUnpassed.score}%.`,
  };
  if (active) return { courseSlug: active.slug, courseTitle: active.title, reason: 'Continue your active course and complete its next lesson.' };
  if (next) return { courseSlug: next.slug, courseTitle: next.title, reason: 'This is the next unfinished course in your selected learning tracks.' };
  return null;
}

@Injectable()
export class CoursesService {
  constructor(private readonly database: TenantDatabaseService, @Inject(POSTGRES_POOL) private readonly postgres: Pool | null) {}

  async list() {
    if (!this.postgres) throw new ServiceUnavailableException('VAXI data storage is not configured.');
    const result = await this.postgres.query(
        `SELECT course.id, course.slug, course.title, course.summary, course.level,
                course.estimated_minutes AS "estimatedMinutes", course.objectives,
                count(lesson.id)::int AS "lessonCount"
         FROM courses course LEFT JOIN course_lessons lesson ON lesson.course_id = course.id
         WHERE course.status = 'published'
         GROUP BY course.id ORDER BY CASE course.level
           WHEN 'beginner' THEN 1 WHEN 'intermediate' THEN 2 WHEN 'advanced' THEN 3
           WHEN 'expert' THEN 4 ELSE 5 END, course.title`,
    );
    return result.rows;
  }

  async paths() {
    if (!this.postgres) throw new ServiceUnavailableException('VAXI data storage is not configured.');
    const result = await this.postgres.query(
      `SELECT path.id, path.slug, path.title, path.summary, path.level, path.skill_tags AS "skillTags",
              COALESCE(jsonb_agg(jsonb_build_object(
                'slug', course.slug, 'title', course.title, 'level', course.level,
                'estimatedMinutes', course.estimated_minutes, 'position', item.position
              ) ORDER BY item.position) FILTER (WHERE course.id IS NOT NULL), '[]'::jsonb) AS courses
       FROM learning_paths path
       LEFT JOIN learning_path_courses item ON item.path_id = path.id
       LEFT JOIN courses course ON course.id = item.course_id AND course.status = 'published'
       WHERE path.status = 'published'
       GROUP BY path.id ORDER BY CASE path.level WHEN 'beginner' THEN 1 WHEN 'intermediate' THEN 2
         WHEN 'advanced' THEN 3 WHEN 'expert' THEN 4 ELSE 5 END, path.title`,
    );
    return result.rows;
  }

  async overview(principal: VaxiPrincipal) {
    const tenantId = this.requireTenant(principal);
    return this.database.withTenant(principal, tenantId, async (client) => {
      const result = await client.query(
        `SELECT path.id, path.slug, path.title, path.summary, path.level, path.skill_tags AS "skillTags",
                count(course.id)::int AS "courseCount",
                count(enrollment.course_id) FILTER (WHERE enrollment.status = 'completed')::int AS "completedCourses",
                COALESCE(round(avg(enrollment.progress_percent) FILTER (WHERE enrollment.course_id IS NOT NULL), 1), 0) AS "progressPercent",
                COALESCE(jsonb_agg(jsonb_build_object(
                  'slug', course.slug, 'title', course.title, 'level', course.level,
                  'estimatedMinutes', course.estimated_minutes, 'position', item.position,
                  'progressPercent', COALESCE(enrollment.progress_percent, 0),
                  'status', enrollment.status
                ) ORDER BY item.position) FILTER (WHERE course.id IS NOT NULL), '[]'::jsonb) AS courses
         FROM learning_paths path
         JOIN learning_path_courses item ON item.path_id = path.id
         JOIN courses course ON course.id = item.course_id AND course.status = 'published'
         LEFT JOIN learning_enrollments enrollment ON enrollment.course_id = course.id
           AND enrollment.tenant_id = $1 AND enrollment.user_id = $2
         WHERE path.status = 'published'
         GROUP BY path.id ORDER BY CASE path.level WHEN 'beginner' THEN 1 WHEN 'intermediate' THEN 2
           WHEN 'advanced' THEN 3 WHEN 'expert' THEN 4 ELSE 5 END, path.title`,
        [tenantId, principal.userId],
      );
      const certificates = await client.query(
        `SELECT certificate.certificate_code AS "certificateCode", course.slug AS "courseSlug",
                course.title AS "courseTitle", certificate.issued_at AS "issuedAt"
         FROM learning_certificates certificate JOIN courses course ON course.id = certificate.course_id
         WHERE certificate.tenant_id = $1 AND certificate.user_id = $2 ORDER BY certificate.issued_at DESC`,
        [tenantId, principal.userId],
      );
      const failures = await client.query(
        `WITH latest_attempts AS (
           SELECT DISTINCT ON (attempt.course_id, attempt.lesson_id)
                  attempt.course_id, attempt.lesson_id, attempt.score, attempt.passed, attempt.attempted_at
           FROM lesson_attempts attempt
           WHERE attempt.tenant_id = $1 AND attempt.user_id = $2
           ORDER BY attempt.course_id, attempt.lesson_id, attempt.attempted_at DESC, attempt.id DESC
         )
         SELECT course.slug AS "courseSlug", course.title AS "courseTitle", lesson.title AS "lessonTitle", attempt.score
         FROM latest_attempts attempt
         JOIN courses course ON course.id = attempt.course_id
         JOIN course_lessons lesson ON lesson.id = attempt.lesson_id AND lesson.course_id = attempt.course_id
         WHERE attempt.passed = false
         ORDER BY attempt.attempted_at DESC LIMIT 1`, [tenantId, principal.userId],
      );
      const adaptiveRecommendation = recommendNextLearningStep(result.rows, failures.rows[0]);
      return { paths: result.rows, certificates: certificates.rows, adaptiveRecommendation };
    });
  }

  async certificates(principal: VaxiPrincipal) {
    const tenantId = this.requireTenant(principal);
    return this.database.withTenant(principal, tenantId, async (client) => {
      const result = await client.query(
        `SELECT certificate.certificate_code AS "certificateCode", course.slug AS "courseSlug",
                course.title AS "courseTitle", certificate.issued_at AS "issuedAt"
         FROM learning_certificates certificate JOIN courses course ON course.id = certificate.course_id
         WHERE certificate.tenant_id = $1 AND certificate.user_id = $2 ORDER BY certificate.issued_at DESC`,
        [tenantId, principal.userId],
      );
      return result.rows;
    });
  }

  async projectSubmissions(principal: VaxiPrincipal) {
    const tenantId = this.requireTenant(principal);
    this.assertProjectReviewer(principal);
    return this.database.withTenant(principal, tenantId, async (client) => {
      const result = await client.query(
        `SELECT submission.id, submission.status, submission.submission_markdown AS "submissionMarkdown",
                submission.submitted_at AS "submittedAt", submission.reviewer_feedback AS "reviewerFeedback",
                course.title AS "courseTitle", course.slug AS "courseSlug", lesson.title AS "lessonTitle"
         FROM course_project_submissions submission
         JOIN courses course ON course.id = submission.course_id
         JOIN course_lessons lesson ON lesson.id = submission.lesson_id AND lesson.course_id = submission.course_id
         WHERE submission.tenant_id = $1
         ORDER BY CASE submission.status WHEN 'submitted' THEN 0 WHEN 'returned' THEN 1 ELSE 2 END,
                  submission.submitted_at DESC LIMIT 200`, [tenantId],
      );
      return result.rows;
    });
  }

  reviewProject(principal: VaxiPrincipal, submissionId: string, input: ReviewProjectDto) {
    this.assertProjectReviewer(principal);
    const tenantId = this.requireTenant(principal);
    return this.database.withTenant(principal, tenantId, async (client) => {
      const result = await client.query(
        `UPDATE course_project_submissions SET status = $3, reviewer_feedback = $4,
                reviewer_id = $5, reviewed_at = now()
         WHERE tenant_id = $1 AND id = $2
         RETURNING id, status, reviewer_feedback AS "reviewerFeedback", reviewed_at AS "reviewedAt"`,
        [tenantId, submissionId, input.status, input.reviewerFeedback.trim(), principal.userId],
      );
      if (!result.rows[0]) throw new NotFoundException('Project submission not found in this workspace.');
      await client.query(
        `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome, details)
         VALUES ($1, $2, 'learning.project_reviewed', 'course_project', $3, 'success', $4::jsonb)`,
        [tenantId, principal.userId, submissionId, JSON.stringify({ status: input.status })],
      );
      return result.rows[0];
    });
  }

  async verifyCertificate(code: string) {
    if (!/^VAXI-[A-F0-9]{24}$/.test(code)) throw new NotFoundException('Certificate not found.');
    if (!this.postgres) throw new ServiceUnavailableException('VAXI data storage is not configured.');
    const result = await this.postgres.query(
      `SELECT course_title AS "courseTitle", course_level AS level, issued_at AS "issuedAt",
              certificate_code AS "certificateCode"
       FROM vaxi_verify_academy_certificate($1)`, [code],
    );
    if (!result.rows[0]) throw new NotFoundException('Certificate not found.');
    return { ...result.rows[0], status: 'valid' };
  }

  async publicCourse(slug: string) {
    if (!this.postgres) throw new ServiceUnavailableException('VAXI data storage is not configured.');
    const course = await this.postgres.query(
      `SELECT id, slug, title, summary, level, estimated_minutes AS "estimatedMinutes", objectives
       FROM courses WHERE slug = $1 AND status = 'published'`, [slug],
    );
    if (!course.rows[0]) throw new NotFoundException('Published course not found.');
    const lessons = await this.postgres.query(
      `SELECT id, position, title, content_markdown AS "contentMarkdown", project_prompt AS "projectPrompt", assessment
       FROM course_lessons WHERE course_id = $1 ORDER BY position`, [course.rows[0].id],
    );
    return {
      ...course.rows[0], enrollment: null,
      lessons: lessons.rows.map((lesson) => ({ ...lesson, assessment: assessmentForLearners(lesson.assessment as AssessmentQuestion[]) })),
    };
  }

  async get(principal: VaxiPrincipal, slug: string) {
    const tenantId = this.requireTenant(principal);
    return this.database.withTenant(principal, tenantId, async (client) => {
      const course = await client.query(
        `SELECT id, slug, title, summary, level, estimated_minutes AS "estimatedMinutes", objectives
         FROM courses WHERE slug = $1 AND status = 'published'`, [slug],
      );
      if (!course.rows[0]) throw new NotFoundException('Published course not found.');
      const lessons = await client.query(
        `SELECT lesson.id, lesson.position, lesson.title, lesson.content_markdown AS "contentMarkdown",
                lesson.project_prompt AS "projectPrompt", lesson.assessment,
                progress.best_score AS "bestScore", progress.passed
         FROM course_lessons lesson
         LEFT JOIN lesson_progress progress ON progress.course_id = lesson.course_id
           AND progress.lesson_id = lesson.id AND progress.tenant_id = $2 AND progress.user_id = $3
         WHERE lesson.course_id = $1 ORDER BY lesson.position`,
        [course.rows[0].id, tenantId, principal.userId],
      );
      const enrollment = await client.query(
        `SELECT status, progress_percent AS "progressPercent", enrolled_at AS "enrolledAt", completed_at AS "completedAt"
         FROM learning_enrollments WHERE tenant_id = $1 AND user_id = $2 AND course_id = $3`,
        [tenantId, principal.userId, course.rows[0].id],
      );
      const projects = await client.query(
        `SELECT lesson_id AS "lessonId", submission_markdown AS "submissionMarkdown", status,
                submitted_at AS "submittedAt", reviewer_feedback AS "reviewerFeedback"
         FROM course_project_submissions WHERE tenant_id = $1 AND user_id = $2 AND course_id = $3`,
        [tenantId, principal.userId, course.rows[0].id],
      );
      const projectByLesson = new Map(projects.rows.map((project) => [project.lessonId, project]));
      return {
        ...course.rows[0], enrollment: enrollment.rows[0] ?? null,
        lessons: lessons.rows.map((lesson) => ({
          ...lesson,
          projectSubmission: projectByLesson.get(lesson.id) ?? null,
          assessment: assessmentForLearners(lesson.assessment as AssessmentQuestion[]),
        })),
      };
    });
  }

  submitProject(principal: VaxiPrincipal, slug: string, lessonId: string, input: SubmitProjectDto) {
    this.assertLearner(principal);
    const tenantId = this.requireTenant(principal);
    return this.database.withTenant(principal, tenantId, async (client) => {
      const course = await this.courseId(client, slug);
      const enrolled = await client.query(
        `SELECT 1 FROM learning_enrollments WHERE tenant_id = $1 AND user_id = $2 AND course_id = $3 AND status = 'enrolled'`,
        [tenantId, principal.userId, course.id],
      );
      if (!enrolled.rows[0]) throw new BadRequestException('Enroll in this course before submitting its project.');
      const lesson = await client.query(
        `SELECT id FROM course_lessons WHERE course_id = $1 AND id = $2 AND length(project_prompt) > 0`,
        [course.id, lessonId],
      );
      if (!lesson.rows[0]) throw new NotFoundException('Project not found in this course.');
      const result = await client.query(
        `INSERT INTO course_project_submissions (tenant_id, user_id, course_id, lesson_id, submission_markdown)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (tenant_id, user_id, course_id, lesson_id) DO UPDATE SET
           submission_markdown = EXCLUDED.submission_markdown, status = 'submitted', submitted_at = now(),
           reviewer_id = NULL, reviewed_at = NULL, reviewer_feedback = ''
         RETURNING id, status, submitted_at AS "submittedAt"`,
        [tenantId, principal.userId, course.id, lessonId, input.submissionMarkdown.trim()],
      );
      await client.query(
        `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome)
         VALUES ($1, $2, 'learning.project_submitted', 'course_project', $3, 'success')`, [tenantId, principal.userId, result.rows[0].id],
      );
      return result.rows[0];
    });
  }

  enroll(principal: VaxiPrincipal, slug: string) {
    this.assertLearner(principal);
    const tenantId = this.requireTenant(principal);
    return this.database.withTenant(principal, tenantId, async (client) => {
      const course = await this.courseId(client, slug);
      const result = await client.query(
        `INSERT INTO learning_enrollments (tenant_id, user_id, course_id)
         VALUES ($1, $2, $3) ON CONFLICT (tenant_id, user_id, course_id) DO UPDATE SET
           status = CASE WHEN learning_enrollments.status = 'completed' THEN 'completed' ELSE 'enrolled' END
         RETURNING status, progress_percent AS "progressPercent", enrolled_at AS "enrolledAt", completed_at AS "completedAt"`,
        [tenantId, principal.userId, course.id],
      );
      await client.query(
        `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome)
         VALUES ($1, $2, 'learning.course_enrolled', 'course', $3, 'success')`, [tenantId, principal.userId, course.id],
      );
      return result.rows[0];
    });
  }

  enrollPath(principal: VaxiPrincipal, slug: string) {
    this.assertLearner(principal);
    const tenantId = this.requireTenant(principal);
    return this.database.withTenant(principal, tenantId, async (client) => {
      const path = await client.query(
        `SELECT path.id, path.title FROM learning_paths path WHERE path.slug = $1 AND path.status = 'published'`, [slug],
      );
      if (!path.rows[0]) throw new NotFoundException('Published learning path not found.');
      const courses = await client.query(
        `SELECT course.id FROM learning_path_courses item JOIN courses course ON course.id = item.course_id
         WHERE item.path_id = $1 AND course.status = 'published' AND item.required = true`, [path.rows[0].id],
      );
      if (!courses.rows.length) throw new BadRequestException('This learning path has no published courses.');
      for (const course of courses.rows) {
        await client.query(
          `INSERT INTO learning_enrollments (tenant_id, user_id, course_id) VALUES ($1, $2, $3)
           ON CONFLICT (tenant_id, user_id, course_id) DO UPDATE SET
             status = CASE WHEN learning_enrollments.status = 'completed' THEN 'completed' ELSE 'enrolled' END`,
          [tenantId, principal.userId, course.id],
        );
      }
      await client.query(
        `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome, details)
         VALUES ($1, $2, 'learning.path_enrolled', 'learning_path', $3, 'success', $4::jsonb)`,
        [tenantId, principal.userId, path.rows[0].id, JSON.stringify({ courseCount: courses.rows.length })],
      );
      return { pathTitle: path.rows[0].title, enrolledCourses: courses.rows.length };
    });
  }

  submit(principal: VaxiPrincipal, slug: string, lessonId: string, input: SubmitLessonDto) {
    this.assertLearner(principal);
    const tenantId = this.requireTenant(principal);
    return this.database.withTenant(principal, tenantId, async (client) => {
      const course = await this.courseId(client, slug);
      const enrollment = await client.query(
        `SELECT 1 FROM learning_enrollments WHERE tenant_id = $1 AND user_id = $2 AND course_id = $3 AND status = 'enrolled' FOR UPDATE`,
        [tenantId, principal.userId, course.id],
      );
      if (!enrollment.rows[0]) throw new BadRequestException('Enroll in this course before submitting an assessment.');
      const lessonResult = await client.query(
        `SELECT lesson.id, lesson.position, lesson.assessment
         FROM course_lessons lesson WHERE lesson.course_id = $1 AND lesson.id = $2`, [course.id, lessonId],
      );
      const lesson = lessonResult.rows[0];
      if (!lesson) throw new NotFoundException('Lesson not found in this course.');
      const prior = await client.query(
        `SELECT id FROM course_lessons WHERE course_id = $1 AND position < $2 ORDER BY position`, [course.id, lesson.position],
      );
      if (prior.rows.length) {
        const passed = await client.query(
          `SELECT count(*)::int AS count FROM lesson_progress
           WHERE tenant_id = $1 AND user_id = $2 AND course_id = $3 AND passed = true
             AND lesson_id = ANY($4::uuid[])`,
          [tenantId, principal.userId, course.id, prior.rows.map((row) => row.id)],
        );
        if (passed.rows[0].count !== prior.rows.length) throw new BadRequestException('Pass the previous lesson assessment first.');
      }

      const assessment = lesson.assessment as AssessmentQuestion[];
      if (!assessment.length) throw new BadRequestException('This lesson has no assessment configured yet.');
      if (!Array.isArray(input.answers) || input.answers.length !== assessment.length) {
        throw new BadRequestException('Submit one answer for every assessment question.');
      }
      const answersById = new Map(input.answers.map((answer) => [answer.questionId, answer.answerIndex]));
      if (answersById.size !== assessment.length || assessment.some((question) => !answersById.has(question.id))) {
        throw new BadRequestException('Answers must match the lesson assessment question IDs exactly.');
      }
      for (const question of assessment) {
        const index = answersById.get(question.id)!;
        if (!Number.isInteger(index) || index < 0 || index >= question.options.length) throw new BadRequestException('An answer option is invalid.');
      }
      const correct = assessment.filter((question) => answersById.get(question.id) === question.answerIndex).length;
      const score = Math.round((correct / assessment.length) * 100);
      const passed = score >= 70;
      const attempt = await client.query(
        `INSERT INTO lesson_attempts (tenant_id, user_id, course_id, lesson_id, answers, score, passed)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7) RETURNING id, score, passed, attempted_at AS "attemptedAt"`,
        [tenantId, principal.userId, course.id, lesson.id,
          JSON.stringify(input.answers.map(({ questionId, answerIndex }) => ({ questionId, answerIndex }))), score, passed],
      );
      await client.query(
        `INSERT INTO lesson_progress (tenant_id, user_id, course_id, lesson_id, best_score, passed, last_attempt_id, completed_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, CASE WHEN $6 THEN now() ELSE NULL END)
         ON CONFLICT (tenant_id, user_id, course_id, lesson_id) DO UPDATE SET
           best_score = GREATEST(lesson_progress.best_score, EXCLUDED.best_score),
           passed = lesson_progress.passed OR EXCLUDED.passed,
           last_attempt_id = EXCLUDED.last_attempt_id,
           completed_at = CASE WHEN lesson_progress.passed OR EXCLUDED.passed THEN COALESCE(lesson_progress.completed_at, now()) ELSE NULL END,
           updated_at = now()`,
        [tenantId, principal.userId, course.id, lesson.id, score, passed, attempt.rows[0].id],
      );
      const status = await client.query(
        `SELECT count(*)::int AS total,
                count(progress.lesson_id) FILTER (WHERE progress.passed)::int AS completed
         FROM course_lessons lesson LEFT JOIN lesson_progress progress
           ON progress.course_id = lesson.course_id AND progress.lesson_id = lesson.id
           AND progress.tenant_id = $2 AND progress.user_id = $3
         WHERE lesson.course_id = $1`, [course.id, tenantId, principal.userId],
      );
      const total = Number(status.rows[0].total);
      const completed = Number(status.rows[0].completed);
      const percent = total ? Math.round((completed / total) * 10000) / 100 : 0;
      await client.query(
        `UPDATE learning_enrollments SET progress_percent = $4,
           status = CASE WHEN $4 = 100 THEN 'completed' ELSE 'enrolled' END,
           completed_at = CASE WHEN $4 = 100 THEN COALESCE(completed_at, now()) ELSE NULL END
         WHERE tenant_id = $1 AND user_id = $2 AND course_id = $3`, [tenantId, principal.userId, course.id, percent],
      );
      if (percent === 100) {
        const certificateCode = `VAXI-${randomBytes(12).toString('hex').toUpperCase()}`;
        await client.query(
          `INSERT INTO learning_certificates (certificate_code, tenant_id, user_id, course_id)
           VALUES ($1, $2, $3, $4) ON CONFLICT (tenant_id, user_id, course_id) DO NOTHING`,
          [certificateCode, tenantId, principal.userId, course.id],
        );
      }
      await client.query(
        `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome, details)
         VALUES ($1, $2, 'learning.assessment_submitted', 'course_lesson', $3, 'success', $4::jsonb)`,
        [tenantId, principal.userId, lesson.id, JSON.stringify({ score, passed })],
      );
      return {
        ...attempt.rows[0], progressPercent: percent, courseCompleted: percent === 100,
        feedback: assessment.map(({ id, answerIndex, explanation }) => ({
          questionId: id, correct: answersById.get(id) === answerIndex, explanation,
        })),
      };
    });
  }

  private requireTenant(principal: VaxiPrincipal): string {
    if (!principal.tenantId) throw new BadRequestException('Select a workspace with the X-Tenant-ID header.');
    return principal.tenantId;
  }

  private assertLearner(principal: VaxiPrincipal) {
    if (!['owner', 'admin', 'developer', 'researcher', 'learner'].includes(principal.tenantRole ?? '')) {
      throw new ForbiddenException('A learner, researcher, developer, or workspace administrator role is required.');
    }
  }

  private assertProjectReviewer(principal: VaxiPrincipal) {
    if (!['owner', 'admin', 'researcher'].includes(principal.tenantRole ?? '')) {
      throw new ForbiddenException('Workspace owner, admin, or researcher role is required to review projects.');
    }
  }

  private async courseId(client: PoolClient, slug: string): Promise<{ id: string }> {
    const result = await client.query(`SELECT id FROM courses WHERE slug = $1 AND status = 'published'`, [slug]);
    if (!result.rows[0]) throw new NotFoundException('Published course not found.');
    return result.rows[0];
  }
}
