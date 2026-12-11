import { Body, Controller, Get, Param, Post, Req, UnauthorizedException } from '@nestjs/common';
import type { VaxiPrincipal } from '../auth/identity.service';
import { Public } from '../auth/public.decorator';
import { CoursesService } from './courses.service';
import { SubmitLessonDto } from './submit-lesson.dto';

type AuthenticatedRequest = { principal?: VaxiPrincipal };

@Controller('courses')
export class CoursesController {
  constructor(private readonly courses: CoursesService) {}

  @Get()
  @Public()
  list() {
    return this.courses.list();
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
}
