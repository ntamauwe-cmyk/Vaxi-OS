import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  Length,
  ValidateNested,
} from 'class-validator';
import { AgentEdgeDto } from './agent-edge.dto';
import { AgentNodeDto } from './agent-node.dto';

export class CreateAgentDto {
  @IsString()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @Length(1, 160)
  name!: string;

  @IsString()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @Length(1, 4_000)
  purpose!: string;

  @IsOptional()
  @IsString()
  @Length(0, 24_000)
  instructions?: string;

  @IsIn(['low', 'standard', 'elevated'])
  riskTier!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => AgentNodeDto)
  nodes?: AgentNodeDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => AgentEdgeDto)
  edges?: AgentEdgeDto[];
}
