'use client';

import { FC, useMemo } from 'react';
import {
  PostComment,
  withProvider,
} from '@gitroom/frontend/components/new-launch/providers/high.order.provider';
import { BufferYoutubeDto } from '@gitroom/nestjs-libraries/dtos/posts/providers-settings/buffer.youtube.dto';
import { useSettings } from '@gitroom/frontend/components/launches/helpers/use.values';
import { Input } from '@gitroom/react/form/input';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Select } from '@gitroom/react/form/select';
import { Checkbox } from '@gitroom/react/form/checkbox';
import { YoutubePreview } from '@gitroom/frontend/components/new-launch/providers/youtube/youtube.preview';
import { useIntegration } from '@gitroom/frontend/components/launches/helpers/use.integration';
import { stripHtmlValidation } from '@gitroom/helpers/utils/strip.html.validation';

const privacyOptions = [
  { label: 'Public', value: 'public' },
  { label: 'Private', value: 'private' },
  { label: 'Unlisted', value: 'unlisted' },
];

const madeForKidsOptions = [
  { label: 'No', value: 'no' },
  { label: 'Yes', value: 'yes' },
];

const videoTypeOptions = [
  { label: 'Auto (Buffer decides)', value: 'auto' },
  { label: 'Regular video', value: 'regular' },
  { label: 'Short', value: 'short' },
];

const categoryOptions = [
  { label: 'People & Blogs', value: '22' },
  { label: 'Entertainment', value: '24' },
  { label: 'Education', value: '27' },
  { label: 'Science & Technology', value: '28' },
  { label: 'Gaming', value: '20' },
  { label: 'Music', value: '10' },
  { label: 'Howto & Style', value: '26' },
  { label: 'Comedy', value: '23' },
  { label: 'Film & Animation', value: '1' },
  { label: 'News & Politics', value: '25' },
];

const licenseOptions = [
  { label: 'Standard YouTube license', value: 'youtube' },
  { label: 'Creative Commons', value: 'creativeCommon' },
];

const BufferYoutubeSettings: FC = () => {
  const t = useT();
  const { register } = useSettings();
  const { value } = useIntegration();
  const description = useMemo(() => {
    const content = value?.[0]?.content || '';
    return stripHtmlValidation(
      'normal',
      content,
      true,
      false,
      !/<\/?[a-z][\s\S]*>/i.test(content)
    ).trim();
  }, [value]);
  return (
    <div className="flex flex-col">
      <div className="mb-[18px] rounded-[8px] border border-newTableBorder bg-newBgColorInner px-[16px] py-[10px] text-[12px] opacity-80">
        {t(
          'buffer_youtube_info',
          'Published through Buffer. Tags and custom thumbnails are not transmitted; set them on YouTube after publication if needed.'
        )}
      </div>
      <Input label="Title" {...register('title')} maxLength={100} />
      <div className="flex flex-col gap-[6px] mb-[18px]">
        <div className="text-[14px]">
          {t('label_description', 'Description')}
        </div>
        {!!description && (
          <div
            dir="auto"
            className="bg-newBgColorInner border-newTableBorder border rounded-[8px] px-[16px] py-[10px] text-[14px] text-textColor whitespace-pre-line break-words line-clamp-3"
          >
            {description}
          </div>
        )}
        <div className="text-[12px] opacity-70">
          {t(
            'youtube_description_is_post_text',
            'Your post text is the video description. Edit it in the editor.'
          )}
        </div>
      </div>
      <Select
        label="Privacy Status"
        {...register('type', {
          value: 'public',
        })}
      >
        {privacyOptions.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
      </Select>
      <Select
        label="Video type"
        {...register('video_type', {
          value: 'auto',
        })}
      >
        {videoTypeOptions.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
      </Select>
      <Select
        label="Made for kids"
        {...register('selfDeclaredMadeForKids', {
          value: 'no',
        })}
      >
        {madeForKidsOptions.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
      </Select>
      <Select
        label="Category"
        {...register('category_id', {
          value: '22',
        })}
      >
        {categoryOptions.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
      </Select>
      <Select
        label="License"
        {...register('license', {
          value: 'youtube',
        })}
      >
        {licenseOptions.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
      </Select>
      <div className="mt-[18px]">
        <Checkbox
          label={t(
            'youtube_made_with_ai',
            'Made with AI (realistic altered or synthetic content)'
          )}
          {...register('made_with_ai')}
        />
      </div>
      <div className="mt-[10px]">
        <Checkbox
          label={t('youtube_notify_subscribers', 'Notify subscribers')}
          {...register('notify_subscribers')}
        />
      </div>
      <div className="mt-[10px]">
        <Checkbox
          label={t('youtube_embeddable', 'Allow embedding')}
          {...register('embeddable')}
        />
      </div>
    </div>
  );
};

export default withProvider<BufferYoutubeDto>({
  postComment: PostComment.COMMENT,
  comments: false,
  minimumCharacters: [],
  SettingsComponent: BufferYoutubeSettings,
  CustomPreviewComponent: YoutubePreview,
  dto: BufferYoutubeDto,
  maximumCharacters: 5000,
});
