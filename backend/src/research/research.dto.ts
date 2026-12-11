import { IsIn, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class GenerateResearchArtifactDto {
  @IsUUID('4') modelId!: string;
  @IsIn(['summary', 'tutorial', 'report']) format!: 'summary' | 'tutorial' | 'report';
  @IsString() @MinLength(1) @MaxLength(300) title!: string;
  @IsString() @MinLength(1) @MaxLength(2500) sourceItemIds!: string;
}
