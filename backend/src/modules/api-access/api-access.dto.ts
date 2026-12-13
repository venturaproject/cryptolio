import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export const API_SCOPES = [
  'assets:read',
  'portfolio:read',
  'operations:read',
  'operations:write',
] as const;

export class CreateApiClientDto {
  @IsString()
  @MaxLength(100)
  name!: string;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(API_SCOPES.length)
  @IsIn(API_SCOPES, { each: true })
  scopes!: string[];
}

export class AdminCreateApiClientDto extends CreateApiClientDto {
  @IsUUID()
  ownerId!: string;
}

export class ClientCredentialsDto {
  @IsString()
  @MaxLength(40)
  clientId!: string;

  @IsString()
  @MaxLength(128)
  clientSecret!: string;
}

export class RefreshApiTokenDto {
  @IsString()
  @MaxLength(128)
  refreshToken!: string;
}
