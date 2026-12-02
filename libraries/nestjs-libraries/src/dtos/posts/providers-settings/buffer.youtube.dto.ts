import { IsBoolean, IsIn, IsOptional, IsString, Matches } from 'class-validator';
import { JSONSchema } from 'class-validator-jsonschema';
import { YoutubeSettingsDto } from '@gitroom/nestjs-libraries/dtos/posts/providers-settings/youtube.settings.dto';

export class BufferYoutubeDto extends YoutubeSettingsDto {
  @IsOptional()
  @IsIn(['regular', 'short', 'auto'])
  @JSONSchema({
    description:
      'Whether the video is a regular YouTube video or a Short. Auto lets Buffer decide from the video format.',
  })
  video_type?: 'regular' | 'short' | 'auto';

  @IsOptional()
  @IsIn(['youtube', 'creativeCommon'])
  license?: 'youtube' | 'creativeCommon';

  @IsOptional()
  @IsString()
  @Matches(/^\d{1,2}$/)
  @JSONSchema({
    description:
      'YouTube video category id (required by Buffer). 22 = People & Blogs, 24 = Entertainment, 27 = Education, 28 = Science & Technology, 20 = Gaming, 10 = Music.',
  })
  category_id?: string;

  @IsOptional()
  @IsBoolean()
  notify_subscribers?: boolean;

  @IsOptional()
  @IsBoolean()
  embeddable?: boolean;
}
