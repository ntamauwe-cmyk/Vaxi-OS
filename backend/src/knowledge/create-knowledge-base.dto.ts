import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length } from 'class-validator';

export class CreateKnowledgeBaseDto {
  @IsString()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @Length(1, 160)
  name!: string;

  @IsOptional()
  @IsString()
  @Length(0, 4_000)
  description?: string;
}
