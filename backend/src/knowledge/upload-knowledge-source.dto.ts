import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';

export const knowledgeContentTypes = ['text/plain', 'text/markdown', 'text/csv', 'application/json'] as const;

export class UploadKnowledgeSourceDto {
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  fileName!: string;

  @IsIn(knowledgeContentTypes)
  contentType!: (typeof knowledgeContentTypes)[number];

  @IsString()
  @MinLength(1)
  @MaxLength(87_384)
  contentBase64!: string;
}
