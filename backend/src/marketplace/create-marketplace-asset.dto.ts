import { Transform } from 'class-transformer';
import { IsIn, IsString, Length, MaxLength } from 'class-validator';

export class CreateMarketplaceAssetDto {
  @IsIn(['agent', 'prompt_pack', 'course', 'template', 'workflow', 'dataset', 'automation'])
  assetType!: string;

  @IsString()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @Length(1, 160)
  name!: string;

  @IsString()
  @MaxLength(4_000)
  description!: string;

  @IsIn(['all_rights_reserved', 'cc_by_4', 'cc_by_sa_4', 'mit'])
  license!: string;
}
