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
import { BufferYoutubeDto } from '@gitroom/nestjs-libraries/dtos/posts/providers-settings/buffer.youtube.dto';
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

@Rules(
  'YouTube via Buffer uses the official Buffer GraphQL API. It supports YouTube channels connected in Buffer, without creating a Google Cloud application. Every media URL must be public, direct, HTTPS and stable until publication. Exactly one MP4/MOV video per post. The post text becomes the video description; the title setting is required. Supported settings are privacy, made-for-kids, license, subscriber notification, embedding, AI-generated disclosure and video type (regular or Short). Tags and custom thumbnails are not transmitted by Buffer. Separate threaded comments are not supported.'
)
export class BufferYoutubeProvider extends SocialAbstract implements SocialProvider {
  identifier = 'buffer-youtube';
  name = 'YouTube via Buffer';
  toolTip =
    'Uses your personal Buffer API key and YouTube channel id. Works without creating a Google Cloud application; Buffer is a verified Google app.';
  isBetweenSteps = false;
  scopes = [] as string[];
  editor = 'normal' as const;
  dto = BufferYoutubeDto;
  override maxConcurrentJob = 2;
  noRefreshBeforeCall = true;

  maxLength() {
    return 5000;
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
        label: 'Buffer YouTube channel id',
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
      if (!channel || channel.service !== 'youtube') {
        return 'The Buffer channel id is not a YouTube channel';
      }
      return {
        id: String(channel.id || body.channelId),
        name: channel.displayName || channel.name || 'YouTube via Buffer',
        accessToken: body.apiKey,
        refreshToken: body.apiKey,
        expiresIn: dayjs().add(100, 'years').unix() - dayjs().unix(),
        picture: channel.avatar || '',
        username: channel.name || channel.displayName || '',
        scopes: ['buffer:youtube'],
      };
    } catch (err) {
      return 'Invalid Buffer credentials or channel id';
    }
  }

  override async checkValidity(
    posts: Array<ValidityMedia[]>,
    settings?: BufferYoutubeDto
  ): Promise<string | true> {
    const first = posts?.[0] || [];
    if (!first.length) return 'YouTube requires exactly one video.';
    if (posts.length > 1) {
      return 'YouTube via Buffer does not support separate threaded comments.';
    }
    if (first.length !== 1) {
      return 'YouTube via Buffer accepts exactly one video per post.';
    }
    if (!isVideo(first[0].path)) {
      return 'YouTube via Buffer accepts only MP4/MOV videos.';
    }
    if (!settings?.title?.trim()) {
      return 'YouTube requires a video title.';
    }
    return true;
  }

  async post(
    id: string,
    accessToken: string,
    postDetails: PostDetails<BufferYoutubeDto>[],
    integration: Integration
  ): Promise<PostResponse[]> {
    const [firstPost] = postDetails;
    if (!firstPost || postDetails.length > 1) {
      throw new BadBody(
        this.identifier,
        '{}',
        '{}',
        'YouTube via Buffer does not support separate threaded comments.'
      );
    }

    const settings = firstPost.settings || ({} as BufferYoutubeDto);
    const media = firstPost.media || [];
    if (media.length !== 1) {
      throw new BadBody(
        this.identifier,
        '{}',
        '{}',
        'YouTube via Buffer accepts exactly one video per post.'
      );
    }

    const item: any = media[0];
    const url = publicHttpsUrl(item);
    if (!url) {
      throw new BadBody(
        this.identifier,
        '{}',
        '{}',
        'Buffer requires a public, direct, stable HTTPS media URL. Expose only the selected video through the temporary HTTPS sharing script before publishing.'
      );
    }
    if (!isVideo(url) && !isVideo(item.path || '')) {
      throw new BadBody(
        this.identifier,
        '{}',
        '{}',
        'YouTube via Buffer accepts only MP4/MOV videos.'
      );
    }
    if (!settings.title?.trim()) {
      throw new BadBody(this.identifier, '{}', '{}', 'YouTube requires a video title.');
    }

    const assets = [
      {
        video: {
          url,
          ...(typeof item.thumbnailTimestamp === 'number'
            ? { metadata: { thumbnailOffset: item.thumbnailTimestamp } }
            : {}),
        },
      },
    ];

    const metadataLines = [
      `title: ${JSON.stringify(settings.title.trim().slice(0, 100))}`,
      ...(settings.type ? [`privacy: ${settings.type}`] : []),
      ...(settings.selfDeclaredMadeForKids
        ? [`madeForKids: ${settings.selfDeclaredMadeForKids === 'yes'}`]
        : []),
      ...(settings.video_type === 'regular'
        ? ['type: regularVideo']
        : settings.video_type === 'short'
          ? ['type: short']
          : []),
      ...(settings.license ? [`license: ${settings.license}`] : []),
      `categoryId: ${JSON.stringify(settings.category_id?.trim() || '22')}`,
      ...(typeof settings.notify_subscribers === 'boolean'
        ? [`notifySubscribers: ${settings.notify_subscribers}`]
        : []),
      ...(typeof settings.embeddable === 'boolean'
        ? [`embeddable: ${settings.embeddable}`]
        : []),
      ...(this.assetBoolean(settings.made_with_ai) ? ['isAiGenerated: true'] : []),
    ];

    const mutation = `mutation CreatePost { createPost(input: { text: ${JSON.stringify(firstPost.message)} channelId: ${JSON.stringify(id)} schedulingType: automatic mode: shareNow needsApproval: false assets: ${gqlObject(assets)} metadata: { youtube: { ${metadataLines.join(' ')} } } }) { ... on PostActionSuccess { post { id text } } ... on MutationError { message } } }`;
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
    return 'youtube';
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
