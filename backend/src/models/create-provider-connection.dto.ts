import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsString, Matches, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export const modelProviders = ['openai', 'anthropic', 'google', 'deepseek', 'meta', 'mistral', 'xai', 'microsoft', 'cohere'] as const;

export class RegisterProviderModelDto {
  @IsString()
  @Matches(/^[A-Za-z0-9._:/-]{1,160}$/)
  providerModelId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  displayName!: string;
}

export class CreateProviderConnectionDto {
  @IsIn(modelProviders)
  provider!: (typeof modelProviders)[number];

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  displayName!: string;

  @IsString()
  @Matches(/^[A-Za-z0-9-]{1,36}$/)
  secretAlias!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => RegisterProviderModelDto)
  models!: RegisterProviderModelDto[];
}
