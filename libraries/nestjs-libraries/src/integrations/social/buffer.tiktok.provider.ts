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
import { TikTokDto } from '@gitroom/nestjs-libraries/dtos/posts/providers-settings/tiktok.dto';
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

const missingPartnerConsent = (settings?: Partial<TikTokDto>) =>
  settings?.content_preview_confirmed !== true ||
  settings?.express_consent_given !== true;

const partnerConsentError =
  'Review the exact TikTok preview and explicitly confirm both publication consent checkboxes before publishing through Buffer.';

const unsupportedInteractionSettings = (
  settings?: Partial<TikTokDto> & { disclose?: boolean }
) =>
  settings?.comment === false ||
  settings?.autoAddMusic === 'yes' ||
  !!settings?.music ||
  !!settings?.location ||
  settings?.duet === true ||
  settings?.stitch === true ||
  settings?.disclose === true ||
  settings?.brand_content_toggle === true ||
  settings?.brand_organic_toggle === true;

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
  'TikTok via Buffer uses the official Buffer GraphQL API. It supports DIRECT_POST only; it cannot create TikTok Creator Inbox uploads. Every media URL must be public, direct, HTTPS and stable until publication. Do not use expiring signed URLs. Before scheduling, ask the user to review the exact preview and explicitly confirm both content_preview_confirmed and express_consent_given. Buffer transmits only the photo title and video AI-generated label; privacy, interaction, music, location and commercial-content settings are rejected rather than silently ignored.'
)
export class BufferTikTokProvider extends SocialAbstract implements SocialProvider {
  identifier = 'buffer-tiktok';
  name = 'TikTok via Buffer';
  toolTip =
    'Uses your personal Buffer API key and TikTok channel id. Buffer Free currently includes API access, automatic publishing, 3 channels and 10 scheduled posts per channel.';
  isBetweenSteps = false;
  scopes = [] as string[];
  editor = 'normal' as const;
  dto = TikTokDto;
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
        label: 'Buffer TikTok channel id',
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
        `query GetChannel { channel(input: { id: ${JSON.stringify(body.channelId)} }) { id name displayName service avatar } }`
      );
      const channel = data?.channel;
      if (!channel || channel.service !== 'tiktok') {
        return 'The Buffer channel id is not a TikTok channel';
      }
      return {
        id: String(channel.id || body.channelId),
        name: channel.displayName || channel.name || 'TikTok via Buffer',
        accessToken: body.apiKey,
        refreshToken: body.apiKey,
        expiresIn: dayjs().add(100, 'years').unix() - dayjs().unix(),
        picture: channel.avatar || '',
        username: channel.name || channel.displayName || '',
        scopes: ['buffer:tiktok'],
      };
    } catch (err) {
      return 'Invalid Buffer credentials or channel id';
    }
  }

  override async checkValidity(
    posts: Array<ValidityMedia[]>,
    settings?: TikTokDto
  ): Promise<string | true> {
    if (!posts?.[0]?.length) return 'TikTok requires at least one video or one photo.';
    if (posts.length > 1) return 'TikTok via Buffer does not support separate comments.';
    const videos = posts[0].filter((m) => /\.(mp4|mov|webm|m4v|avi)(\?|#|$)/i.test(m.path));
    if (videos.length > 1 || (videos.length === 1 && posts[0].length > 1)) {
      return 'TikTok accepts only one video per post.';
    }
    if (settings?.content_posting_method === 'UPLOAD') {
      return 'Buffer does not support TikTok Creator Inbox uploads. Choose DIRECT_POST or use the native TikTok/Zernio connector.';
    }
    if (missingPartnerConsent(settings)) {
      return partnerConsentError;
    }
    if (settings?.privacy_level && settings.privacy_level !== 'PUBLIC_TO_EVERYONE') {
      return 'Buffer does not expose TikTok privacy settings. Leave the visibility as Public to everyone instead of silently publishing with a different privacy level.';
    }
    if (unsupportedInteractionSettings(settings)) {
      return 'Buffer does not transmit TikTok interaction, music, location or commercial-content settings. Reset them or use the native TikTok/Zernio connector.';
    }
    return true;
  }

  async post(
    id: string,
    accessToken: string,
    postDetails: PostDetails<TikTokDto>[],
    integration: Integration
  ): Promise<PostResponse[]> {
    const [firstPost] = postDetails;
    if (!firstPost || postDetails.length > 1) {
      throw new BadBody(this.identifier, '{}', '{}', 'TikTok via Buffer supports one post without comments');
    }
    if (firstPost.settings?.content_posting_method === 'UPLOAD') {
      throw new BadBody(
        this.identifier,
        '{}',
        '{}',
        'Buffer does not support TikTok Creator Inbox uploads. Choose DIRECT_POST or use the native TikTok/Zernio connector.'
      );
    }
    if (missingPartnerConsent(firstPost.settings)) {
      throw new BadBody(this.identifier, '{}', '{}', partnerConsentError);
    }
    if (firstPost.settings?.privacy_level && firstPost.settings.privacy_level !== 'PUBLIC_TO_EVERYONE') {
      throw new BadBody(
        this.identifier,
        '{}',
        '{}',
        'Buffer does not expose TikTok privacy settings. Leave the visibility as Public to everyone instead of silently publishing with a different privacy level.'
      );
    }
    if (unsupportedInteractionSettings(firstPost.settings)) {
      throw new BadBody(
        this.identifier,
        '{}',
        '{}',
        'Buffer does not transmit TikTok interaction, music, location or commercial-content settings. Reset them or use the native TikTok/Zernio connector.'
      );
    }

    const assets = (firstPost.media || []).map((item: any) => {
      const url = publicHttpsUrl(item);
      if (!url) {
        throw new BadBody(
          this.identifier,
          '{}',
          '{}',
          'Buffer requires a public, direct, stable HTTPS media URL. Deploy Postiz on a public HTTPS URL or use a public media host before publishing.'
        );
      }
      return /\.(mp4|mov|webm|m4v|avi)(\?|#|$)/i.test(url)
        ? { video: { url } }
        : { image: { url } };
    });

    const isVideoPost = assets.some((asset) => 'video' in asset);
    const tiktokMetadata = {
      ...(isVideoPost && this.assetBoolean(firstPost.settings?.video_made_with_ai)
        ? { isAiGenerated: true }
        : {}),
      ...(!isVideoPost && firstPost.settings?.title
        ? { title: firstPost.settings.title.slice(0, 90) }
        : {}),
    };
    const metadata = Object.keys(tiktokMetadata).length
      ? ` metadata: ${gqlObject({ tiktok: tiktokMetadata })}`
      : '';

    const mutation = `mutation CreatePost { createPost(input: { text: ${JSON.stringify(firstPost.message)} channelId: ${JSON.stringify(id)} schedulingType: automatic mode: shareNow needsApproval: false assets: ${gqlObject(assets)}${metadata} }) { ... on PostActionSuccess { post { id text } } ... on MutationError { message } } }`;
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
    return 'tiktok';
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
