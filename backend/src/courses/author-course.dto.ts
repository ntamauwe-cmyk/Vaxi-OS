import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class AuthorAssessmentQuestionDto {
  @IsString()
  @Matches(/^[a-zA-Z0-9_-]{1,80}$/)
  id!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(2_000)
  question!: string;

  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(8)
  @IsString({ each: true })
  @MaxLength(800, { each: true })
  options!: string[];

  @IsInt()
  @Min(0)
  @Max(7)
  answerIndex!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(2_000)
  explanation!: string;
}

export class AuthorCourseLessonDto {
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  title!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(30_000)
  contentMarkdown!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8_000)
  projectPrompt?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => AuthorAssessmentQuestionDto)
  assessment?: AuthorAssessmentQuestionDto[];
}

export class AuthorCourseDto {
  @IsString()
  @Matches(/^[a-z0-9][a-z0-9-]{1,100}$/)
  slug!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(180)
  title!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(2_000)
  summary!: string;

  @IsIn(['beginner', 'intermediate', 'advanced', 'expert', 'enterprise'])
  level!: string;

  @IsInt()
  @Min(1)
  @Max(20_000)
  estimatedMinutes!: number;

  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(180, { each: true })
  objectives!: string[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => AuthorCourseLessonDto)
  lessons!: AuthorCourseLessonDto[];

  @IsOptional()
  @IsIn(['draft', 'published', 'archived'])
  status?: string;
}

export class UpdateAuthorCourseDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  title?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(2_000)
  summary?: string;

  @IsOptional()
  @IsIn(['beginner', 'intermediate', 'advanced', 'expert', 'enterprise'])
  level?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20_000)
  estimatedMinutes?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(180, { each: true })
  objectives?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => AuthorCourseLessonDto)
  lessons?: AuthorCourseLessonDto[];

  @IsOptional()
  @IsIn(['draft', 'published', 'archived'])
  status?: string;
}
