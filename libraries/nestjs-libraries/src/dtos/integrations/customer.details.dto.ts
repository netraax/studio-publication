import { IsHexColor, IsOptional, IsString, IsUrl, MinLength } from 'class-validator';

export class CustomerDetailsDto {
  @IsString()
  @MinLength(1)
  name: string;

  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  logoUrl?: string;

  @IsOptional()
  @IsHexColor()
  color?: string;
}
