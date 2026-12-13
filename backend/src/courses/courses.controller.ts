import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Req, UnauthorizedException } from '@nestjs/common';
import type { VaxiPrincipal } from '../auth/identity.service';
import { Public } from '../auth/public.decorator';
import { CoursesService } from './courses.service';
import { SubmitLessonDto } from './submit-lesson.dto';
import { SubmitProjectDto } from './submit-project.dto';
import { ReviewProjectDto } from './review-project.dto';
import { AuthorCourseDto, UpdateAuthorCourseDto } from './author-course.dto';
import { AuthorLearningPathDto, UpdateAuthorLearningPathDto } from './author-learning-path.dto';

type AuthenticatedRequest = { principal?: VaxiPrincipal };

@Controller('courses')
export class CoursesController {
  constructor(private readonly courses: CoursesService) {}

  @Get()
  @Public()
  list() {
    return this.courses.list();
  }

  @Get('learning-paths')
  @Public()
  paths() {
    return this.courses.paths();
  }

  @Get('workspace')
  workspaceCatalog(@Req() request: AuthenticatedRequest) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.courses.workspaceCatalog(request.principal);
  }

  @Get('authoring')
  authoringCatalog(@Req() request: AuthenticatedRequest) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.courses.authoringCatalog(request.principal);
  }

  @Post('authoring')
  createAuthoredCourse(@Req() request: AuthenticatedRequest, @Body() input: AuthorCourseDto) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.courses.createAuthoredCourse(request.principal, input);
  }

  @Patch('authoring/:slug')
  updateAuthoredCourse(@Req() request: AuthenticatedRequest, @Param('slug') slug: string, @Body() input: UpdateAuthorCourseDto) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.courses.updateAuthoredCourse(request.principal, slug, input);
  }

  @Post('authoring/paths')
  createAuthoredPath(@Req() request: AuthenticatedRequest, @Body() input: AuthorLearningPathDto) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.courses.createAuthoredPath(request.principal, input);
  }

  @Patch('authoring/paths/:slug')
  updateAuthoredPath(@Req() request: AuthenticatedRequest, @Param('slug') slug: string, @Body() input: UpdateAuthorLearningPathDto) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.courses.updateAuthoredPath(request.principal, slug, input);
  }

  @Post('learning-paths/:slug/enroll')
  enrollPath(@Req() request: AuthenticatedRequest, @Param('slug') slug: string) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.courses.enrollPath(request.principal, slug);
  }

  @Get('overview')
  overview(@Req() request: AuthenticatedRequest) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.courses.overview(request.principal);
  }

  @Get('certificates')
  certificates(@Req() request: AuthenticatedRequest) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.courses.certificates(request.principal);
  }

  @Get('project-submissions')
  projectSubmissions(@Req() request: AuthenticatedRequest) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.courses.projectSubmissions(request.principal);
  }

  @Patch('project-submissions/:submissionId/review')
  reviewProject(
    @Req() request: AuthenticatedRequest,
    @Param('submissionId', new ParseUUIDPipe()) submissionId: string,
    @Body() input: ReviewProjectDto,
  ) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.courses.reviewProject(request.principal, submissionId, input);
  }

  @Get('certificate/:code')
  @Public()
  verifyCertificate(@Param('code') code: string) {
    return this.courses.verifyCertificate(code);
  }

  @Get(':slug')
  @Public()
  get(@Param('slug') slug: string) {
    return this.courses.publicCourse(slug);
  }

  @Get(':slug/progress')
  progress(@Req() request: AuthenticatedRequest, @Param('slug') slug: string) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.courses.get(request.principal, slug);
  }

  @Post(':slug/enroll')
  enroll(@Req() request: AuthenticatedRequest, @Param('slug') slug: string) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.courses.enroll(request.principal, slug);
  }

  @Post(':slug/lessons/:lessonId/attempts')
  submit(@Req() request: AuthenticatedRequest, @Param('slug') slug: string, @Param('lessonId') lessonId: string, @Body() input: SubmitLessonDto) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.courses.submit(request.principal, slug, lessonId, input);
  }

  @Post(':slug/lessons/:lessonId/projects')
  submitProject(@Req() request: AuthenticatedRequest, @Param('slug') slug: string, @Param('lessonId') lessonId: string, @Body() input: SubmitProjectDto) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.courses.submitProject(request.principal, slug, lessonId, input);
  }
}
