import { ArrayMaxSize, ArrayMinSize, IsArray, IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';

export class EvaluateOutputDto {
  @IsString()
  @Length(1, 8_000)
  prompt!: string;

  @IsString()
  @Length(1, 12_000)
  output!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsString({ each: true })
  @MaxLength(4_000, { each: true })
  sourceContext?: string[];

  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(4)
  @IsUUID('all', { each: true })
  judgeModelRegistryIds!: string[];
}
