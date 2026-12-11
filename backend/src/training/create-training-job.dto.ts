import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsUUID, IsString, Length, IsInt, Min, Max } from 'class-validator';

const trainingMethods = ['instruction_tuning','supervised_fine_tuning','preference_optimization','rag'];

export class CreateTrainingJobDto {
  @IsString()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @Length(1, 160)
  name!: string;

  @IsIn(trainingMethods)
  method!: string;

  @IsOptional()
  @IsUUID()
  datasetSourceId?: string;

  @IsOptional()
  @IsUUID()
  modelRegistryId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  epochs?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  learningRateMultiplierPercent?: number;
}