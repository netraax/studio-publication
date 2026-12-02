'use client';

import {
  PostComment,
  withProvider,
} from '@gitroom/frontend/components/new-launch/providers/high.order.provider';
import { BufferInstagramDto } from '@gitroom/nestjs-libraries/dtos/posts/providers-settings/buffer.instagram.dto';
import { InstagramCollaborators } from '@gitroom/frontend/components/new-launch/providers/instagram/instagram.collaborators';
import { InstagramPreview } from '@gitroom/frontend/components/new-launch/providers/instagram/instagram.preview';

export default withProvider<BufferInstagramDto>({
  postComment: PostComment.COMMENT,
  minimumCharacters: [],
  SettingsComponent: InstagramCollaborators,
  CustomPreviewComponent: InstagramPreview,
  dto: BufferInstagramDto,
  maximumCharacters: 2200,
  comments: false,
});
