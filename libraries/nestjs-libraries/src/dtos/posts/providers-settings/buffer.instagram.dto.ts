import { IsOptional, IsString, MaxLength } from 'class-validator';
import { InstagramDto } from '@gitroom/nestjs-libraries/dtos/posts/providers-settings/instagram.dto';

export class BufferInstagramDto extends InstagramDto {
  @IsOptional()
  @IsString()
  @MaxLength(2200)
  first_comment?: string;
}
