import { IsString, Length, Matches } from 'class-validator';
import { Transform } from 'class-transformer';

export class CreateTenantDto {
  @IsString()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @Length(2, 160)
  name!: string;

  @IsString()
  @Matches(/^[a-z0-9][a-z0-9-]{1,62}$/)
  slug!: string;
}
