import { IsOptional, IsString, IsUUID, Length } from 'class-validator';

export class AgentEdgeDto {
  @IsUUID()
  sourceClientId!: string;

  @IsUUID()
  targetClientId!: string;

  @IsOptional()
  @IsString()
  @Length(1, 80)
  sourcePort?: string;

  @IsOptional()
  @IsString()
  @Length(1, 80)
  targetPort?: string;
}
