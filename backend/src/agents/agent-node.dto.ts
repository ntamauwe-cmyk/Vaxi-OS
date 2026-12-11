import { IsIn, IsInt, IsUUID, Max, Min } from 'class-validator';

export const agentNodeTypes = [
  'Prompt', 'Search', 'Memory', 'Database', 'API', 'Logic',
  'Email', 'Decision', 'Tool', 'Workflow', 'Human Approval', 'Action',
];

export class AgentNodeDto {
  @IsUUID()
  clientId!: string;

  @IsIn(agentNodeTypes)
  nodeType!: string;

  @IsInt()
  @Min(0)
  @Max(100_000)
  x!: number;

  @IsInt()
  @Min(0)
  @Max(100_000)
  y!: number;
}
