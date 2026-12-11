import { IsString, IsUUID, Length } from 'class-validator';

export class RunAgentDto {
  @IsUUID()
  modelRegistryId!: string;

  @IsString()
  @Length(1, 8_000)
  input!: string;
}
