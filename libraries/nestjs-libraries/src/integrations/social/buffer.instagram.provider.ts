import { Integration } from '@prisma/client';
import {
  AnalyticsData,
  AuthTokenDetails,
  PostDetails,
  PostResponse,
  SocialProvider,
} from '@gitroom/nestjs-libraries/integrations/social/social.integrations.interface';
import { makeSecureId } from '@gitroom/nestjs-libraries/services/make.secure.id';
import {
  BadBody,
  SocialAbstract,
  ValidityMedia,
} from '@gitroom/nestjs-libraries/integrations/social.abstract';
import { BufferInstagramDto } from '@gitroom/nestjs-libraries/dtos/posts/providers-settings/buffer.instagram.dto';
import { Rules } from '@gitroom/nestjs-libraries/chat/rules.description.decorator';
import dayjs from 'dayjs';
import { loadBufferPostsAnalytics } from '@gitroom/nestjs-libraries/integrations/social/buffer.analytics';

const endpoint = 'https://api.buffer.com';

type BufferCredentials = { apiKey: string; channelId: string };

const decodeCredentials = (code: string): BufferCredentials => {
  try {
    return JSON.parse(Buffer.from(code, 'base64').toString());
  } catch (err) {
    return { apiKey: '', channelId: '' };
  }
};

const gqlObject = (value: unknown) =>
  JSON.stringify(value).replace(/"([^"\\]+)":/g, '$1:');

const mediaUrl = (media: { path: string; url?: string }) =>
  media.url || (media.path.indexOf('http') === 0 ? media.path : '');

const isVideo = (path: string) => /\.(mp4|mov)(\?|#|$)/i.test(path);
const isImage = (path: string) => /\.(png|jpe?g|webp)(\?|#|$)/i.test(path);

const publicHttpsUrl = (media: { path: string; url?: string }) => {
  const value = mediaUrl(media);
  try {
    const parsed = new URL(value);
    const host = parsed.hostname.toLowerCase();
    const privateIpv4 =
      /^0\./.test(host) ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(host);
    const privateIpv6 =
      host === '[::]' ||
      host === '[::1]' ||
      host.startsWith('[fc') ||
      host.startsWith('[fd') ||
      host.startsWith('[fe80:') ||
      host.startsWith('[::ffff:');
    if (
      parsed.protocol !== 'https:' ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === '0.0.0.0' ||
      host === '::1' ||
      privateIpv4 ||
      privateIpv6
    ) {
      return '';
    }
    return value;
  } catch (err) {
    return '';
  }
};

const stripHandle = (label: string) =>
  String(label || '').trim().replace(/^@+/, '').replace(/\s.*$/, '');

@Rules(
  'Instagram via Buffer uses the official Buffer GraphQL API. It supports professional Instagram channels connected in Buffer through Instagram login, without requiring a Facebook Page. Every media URL must be public, direct, HTTPS and stable until publication. Supported settings are post type, collaborators, trial reels, AI-generated disclosure and a first_comment field written into Buffer metadata. Instagram audio, locations, sticker fields and separate threaded comments are not supported. Media must be MP4/MOV video or PNG/JPEG/WebP images. Stories accept exactly one media item; feed posts accept one item or a carousel.'
)
export class BufferInstagramProvider extends SocialAbstract implements SocialProvider {
  identifier = 'buffer-instagram';
  name = 'Instagram via Buffer';
  toolTip =
    'Uses your personal Buffer API key and Instagram channel id. Supports Instagram professional accounts connected in Buffer through Instagram login, without a Facebook Page.';
  isBetweenSteps = false;
  scopes = [] as string[];
  editor = 'normal' as const;
  dto = BufferInstagramDto;
  override maxConcurrentJob = 2;
  noRefreshBeforeCall = true;

  maxLength() {
    return 2200;
  }

  async customFields() {
    return [
      {
        key: 'apiKey',
        label: 'Buffer personal API key',
        validation: `/^.{10,}$/`,
        type: 'password' as const,
        hint: 'Created in Buffer > Settings > API. Stored encrypted by Postiz.',
      },
      {
        key: 'channelId',
        label: 'Buffer Instagram channel id',
        validation: `/^[a-fA-F0-9]{24}$/`,
        type: 'text' as const,
        hint: 'The 24-character channel id returned by the Buffer GetChannels API call.',
      },
    ];
  }

  async generateAuthUrl() {
    const state = makeSecureId(6);
    return { url: state, codeVerifier: makeSecureId(10), state };
  }

  async refreshToken(refreshToken: string): Promise<AuthTokenDetails> {
    try {
      await this.graphql(refreshToken, 'query GetAccount { account { id } }');
    } catch (err) {
      return {
        refreshToken: '',
        expiresIn: 0,
        accessToken: '',
        id: '',
        name: '',
        picture: '',
        username: '',
      };
    }
    return {
      refreshToken,
      expiresIn: dayjs().add(100, 'years').unix() - dayjs().unix(),
      accessToken: refreshToken,
      id: '',
      name: '',
      picture: '',
      username: '',
    };
  }

  private async graphql(accessToken: string, query: string) {
    const response = await this.fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query }),
    });
    const body: any = await response.json();
    if (body?.errors?.length) {
      throw new BadBody(
        this.identifier,
        JSON.stringify(body.errors),
        query,
        body.errors[0]?.message || 'Buffer API error'
      );
    }
    return body?.data;
  }

  async authenticate(params: {
    code: string;
    codeVerifier: string;
    refresh?: string;
  }) {
    const body = decodeCredentials(params.code);
    if (!body.apiKey || !body.channelId) return 'Invalid credentials';

    try {
      const data = await this.graphql(
        body.apiKey,
        `query GetChannel { channel(input: { id: ${JSON.stringify(body.channelId)} }) { id name displayName service type avatar } }`
      );
      const channel = data?.channel;
      if (!channel || channel.service !== 'instagram') {
        return 'The Buffer channel id is not an Instagram channel';
      }
      if (channel.type === 'profile') {
        return 'Buffer can publish automatically only to Instagram professional accounts. Reconnect this account in Buffer as a professional Instagram channel.';
      }
      return {
        id: String(channel.id || body.channelId),
        name: channel.displayName || channel.name || 'Instagram via Buffer',
        accessToken: body.apiKey,
        refreshToken: body.apiKey,
        expiresIn: dayjs().add(100, 'years').unix() - dayjs().unix(),
        picture: channel.avatar || '',
        username: channel.name || channel.displayName || '',
        scopes: ['buffer:instagram'],
      };
    } catch (err) {
      return 'Invalid Buffer credentials or channel id';
    }
  }

  override async checkValidity(
    posts: Array<ValidityMedia[]>,
    settings?: BufferInstagramDto
  ): Promise<string | true> {
    const first = posts?.[0] || [];
    if (!first.length) return 'Instagram requires at least one image or one video.';
    if (posts.length > 1) {
      return 'Instagram via Buffer does not support separate threaded comments. Use the First comment setting instead.';
    }
    if (first.some((m) => !isVideo(m.path) && !isImage(m.path))) {
      return 'Instagram via Buffer accepts only MP4/MOV videos and PNG/JPEG/WebP images.';
    }
    if (settings?.post_type === 'story') {
      if (first.length !== 1) return 'Instagram stories accept exactly one media item.';
      if (settings?.collaborators?.length) return 'Instagram stories do not support collaborators.';
      if (settings?.first_comment) return 'Instagram stories do not support a first comment.';
      if (settings?.is_trial_reel) return 'Trial reels are available only for a single feed video, not stories.';
    } else {
      if (first.length > 10) return 'Instagram carousels accept at most 10 media items.';
      if (settings?.is_trial_reel && !(first.length === 1 && isVideo(first[0].path))) {
        return 'Trial reels require exactly one MP4/MOV feed video.';
      }
    }
    if (settings?.audio?.id) {
      return 'Buffer does not transmit Instagram audio selections. Remove the audio or publish that Reel manually.';
    }
    if ((settings?.collaborators?.length || 0) > 5) {
      return 'Buffer supports at most 5 Instagram collaborators.';
    }
    return true;
  }

  async post(
    id: string,
    accessToken: string,
    postDetails: PostDetails<BufferInstagramDto>[],
    integration: Integration
  ): Promise<PostResponse[]> {
    const [firstPost] = postDetails;
    if (!firstPost || postDetails.length > 1) {
      throw new BadBody(
        this.identifier,
        '{}',
        '{}',
        'Instagram via Buffer does not support separate threaded comments. Use the First comment setting instead.'
      );
    }

    const settings = firstPost.settings || ({} as BufferInstagramDto);
    const media = firstPost.media || [];
    if (!media.length) {
      throw new BadBody(this.identifier, '{}', '{}', 'Instagram requires at least one image or one video.');
    }
    if (settings.audio?.id) {
      throw new BadBody(
        this.identifier,
        '{}',
        '{}',
        'Buffer does not transmit Instagram audio selections. Remove the audio or publish that Reel manually.'
      );
    }

    const assets = media.map((item: any) => {
      const url = publicHttpsUrl(item);
      if (!url) {
        throw new BadBody(
          this.identifier,
          '{}',
          '{}',
          'Buffer requires a public, direct, stable HTTPS media URL. Expose only the selected video through the temporary HTTPS sharing script before publishing.'
        );
      }
      if (isVideo(url) || isVideo(item.path || '')) {
        return {
          video: {
            url,
            ...(typeof item.thumbnailTimestamp === 'number'
              ? { metadata: { thumbnailOffset: item.thumbnailTimestamp } }
              : {}),
          },
        };
      }
      return { image: { url } };
    });

    const hasVideo = assets.some((asset) => 'video' in asset);
    const postType =
      settings.post_type === 'story'
        ? 'story'
        : assets.length > 1
          ? 'carousel'
          : hasVideo
            ? 'reel'
            : 'post';
    if (postType === 'story' && assets.length !== 1) {
      throw new BadBody(this.identifier, '{}', '{}', 'Instagram stories accept exactly one media item.');
    }
    if (postType === 'carousel' && assets.length > 10) {
      throw new BadBody(this.identifier, '{}', '{}', 'Instagram carousels accept at most 10 media items.');
    }

    const collaborators = (settings.collaborators || [])
      .map((p) => stripHandle(p.label))
      .filter(Boolean)
      .slice(0, 5);
    const metadataLines = [
      `type: ${postType}`,
      'shouldShareToFeed: true',
      ...(settings.first_comment?.trim() && postType !== 'story'
        ? [`firstComment: ${JSON.stringify(settings.first_comment.trim())}`]
        : []),
      ...(collaborators.length && postType !== 'story'
        ? [`collaborators: [${collaborators.map((p) => JSON.stringify(p)).join(', ')}]`]
        : []),
      ...(this.assetBoolean(settings.made_with_ai) ? ['isAiGenerated: true'] : []),
      ...(this.assetBoolean(settings.is_trial_reel) && postType === 'reel'
        ? [
            `trialReelGraduationStrategy: ${
              settings.graduation_strategy === 'SS_PERFORMANCE' ? 'automatic' : 'manual'
            }`,
          ]
        : []),
    ];

    const mutation = `mutation CreatePost { createPost(input: { text: ${JSON.stringify(firstPost.message)} channelId: ${JSON.stringify(id)} schedulingType: automatic mode: shareNow needsApproval: false assets: ${gqlObject(assets)} metadata: { instagram: { ${metadataLines.join(' ')} } } }) { ... on PostActionSuccess { post { id text } } ... on MutationError { message } } }`;
    const data = await this.graphql(accessToken, mutation);
    const result = data?.createPost;
    if (result?.message) {
      throw new BadBody(this.identifier, JSON.stringify(result), mutation, result.message);
    }
    const postId = String(result?.post?.id || '');
    if (!postId) {
      throw new BadBody(
        this.identifier,
        JSON.stringify(result || {}),
        mutation,
        'Buffer accepted the request but returned no post id; the post is not marked as published.'
      );
    }

    return [
      {
        id: firstPost.id,
        postId,
        releaseURL: '',
        status: 'success',
      },
    ];
  }

  analyticsNetwork() {
    return 'instagram';
  }

  async postsAnalytics(
    integrationId: string,
    accessToken: string,
    limit = 100
  ) {
    return loadBufferPostsAnalytics(
      this.graphql.bind(this),
      integrationId,
      accessToken,
      limit
    );
  }

  analyticsDays() {
    return [7, 30];
  }

  async analytics(
    integrationId: string,
    accessToken: string,
    date: number
  ): Promise<AnalyticsData[]> {
    const channelData = await this.graphql(
      accessToken,
      `query ChannelOrganization { channel(input: { id: ${JSON.stringify(integrationId)} }) { organizationId } }`
    );
    const organizationId = channelData?.channel?.organizationId;
    if (!organizationId) return [];

    const startDateTime = dayjs()
      .subtract(Math.max(date, 1) - 1, 'day')
      .startOf('day')
      .toISOString();
    const endDateTime = dayjs().toISOString();
    const data = await this.graphql(
      accessToken,
      `query ChannelMetrics { aggregatedPostMetrics(input: { organizationId: ${JSON.stringify(organizationId)}, channelIds: [${JSON.stringify(integrationId)}], startDateTime: ${JSON.stringify(startDateTime)}, endDateTime: ${JSON.stringify(endDateTime)} }) { metrics { type name value unit } metricsUpdatedAt } }`
    );
    return (data?.aggregatedPostMetrics?.metrics || []).map((m: any) => ({
      label: m.name || m.type,
      percentageChange: 0,
      data: [
        {
          total: String(m.value ?? 0),
          date: dayjs(
            data?.aggregatedPostMetrics?.metricsUpdatedAt || undefined
          ).format('YYYY-MM-DD'),
        },
      ],
      ...(m.unit === 'percentage' ? { average: true } : {}),
    }));
  }

  async postAnalytics(
    integrationId: string,
    accessToken: string,
    postId: string,
    date: number
  ): Promise<AnalyticsData[]> {
    const data = await this.graphql(
      accessToken,
      `query PostMetrics { post(input: { id: ${JSON.stringify(postId)} }) { metrics { type name value unit } metricsUpdatedAt } }`
    );
    return (data?.post?.metrics || []).map((m: any) => ({
      label: m.name || m.type,
      percentageChange: 0,
      data: [
        {
          total: String(m.value ?? 0),
          date: dayjs(data?.post?.metricsUpdatedAt || undefined).format('YYYY-MM-DD'),
        },
      ],
      ...(m.unit === 'percentage' ? { average: true } : {}),
    }));
  }
}
