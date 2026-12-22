import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateOperationDto {
  @IsString()
  @MaxLength(40)
  type!: string;

  @IsString()
  @Matches(/^[A-Za-z0-9]{2,12}$/)
  symbol!: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;

  @IsString()
  @Matches(/^\d+(?:\.\d+)?$/)
  quantity!: string;

  @IsOptional()
  @IsBoolean()
  manualPrice?: boolean;

  @IsOptional()
  @IsString()
  @Matches(/^\d+(?:\.\d{1,12})?$/)
  unitPriceEur?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d+(?:\.\d{1,6})?$/)
  feeEur?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class ImportPurchasesDto {
  @IsString()
  @MaxLength(150_000)
  csv!: string;

  @IsOptional()
  @IsBoolean()
  includePotentialDuplicates?: boolean;
}

export class UpdateOperationDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  type?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date?: string;

  @IsOptional()
  @IsBoolean()
  manualPrice?: boolean;

  @IsOptional()
  @IsString()
  @Matches(/^\d+(?:\.\d{1,12})?$/)
  unitPriceEur?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d+(?:\.\d+)?$/)
  quantity?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d+(?:\.\d{1,6})?$/)
  feeEur?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class OperationTypeDto {
  @IsString()
  @MaxLength(80)
  name!: string;

  @IsIn(['BUY', 'SELL'])
  effect!: 'BUY' | 'SELL';

  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  color?: string | null;
}

export class AssetPreferencesDto {
  @IsObject()
  settings!: Record<string, unknown>;
}

export class SendOperationEmailDto {
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  recipient?: string;

  @IsOptional()
  @IsBoolean()
  attachPdf?: boolean;

  @IsOptional()
  @IsIn(['es', 'en'])
  language?: 'es' | 'en';
}

export class OperationPdfQueryDto {
  @IsOptional()
  @IsIn(['es', 'en'])
  language?: 'es' | 'en';
}
