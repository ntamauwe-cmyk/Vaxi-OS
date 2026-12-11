import { IsIn, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class ReviewProjectDto {
  @IsIn(['reviewed', 'returned'])
  status!: 'reviewed' | 'returned';

  @IsString()
  @MinLength(1)
  @MaxLength(8_000)
  @Matches(/\S/)
  reviewerFeedback!: string;
}
