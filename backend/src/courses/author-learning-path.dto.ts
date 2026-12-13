import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class AuthorLearningPathDto {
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

  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  skillTags!: string[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @Matches(/^[a-z0-9][a-z0-9-]{1,100}$/, { each: true })
  courseSlugs!: string[];

  @IsOptional()
  @IsIn(['draft', 'published', 'archived'])
  status?: string;
}

export class UpdateAuthorLearningPathDto {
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
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  skillTags?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @Matches(/^[a-z0-9][a-z0-9-]{1,100}$/, { each: true })
  courseSlugs?: string[];

  @IsOptional()
  @IsIn(['draft', 'published', 'archived'])
  status?: string;
}
