import { IsString, MaxLength, MinLength } from 'class-validator';

export class SubmitProjectDto {
  @IsString()
  @MinLength(20)
  @MaxLength(8_000)
  submissionMarkdown!: string;
}
