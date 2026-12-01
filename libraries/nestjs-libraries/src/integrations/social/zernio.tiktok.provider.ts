import { Integration } from '@prisma/client';
import {
  AnalyticsData,
  AuthTokenDetails,
  PostDetails,
  PostResponse,
  PendingCheckResponse,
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

const apiBase = 'https://zernio.com/api';

type ZernioCredentials = {
  apiKey: string;
  accountId: string;
};

const decodeCredentials = (code: string): ZernioCredentials => {
  try {
    return JSON.parse(Buffer.from(code, 'base64').toString());
  } catch (err) {
    return { apiKey: '', accountId: '' };
  }
};

const mediaUrl = (media: { path: string; url?: string }) =>
  media.url || (media.path.indexOf('http') === 0 ? media.path : '');

const missingPartnerConsent = (settings?: Partial<TikTokDto>) =>
  settings?.content_preview_confirmed !== true ||
  settings?.express_consent_given !== true;

const partnerConsentError =
  'Review the exact TikTok preview and explicitly confirm both publication consent checkboxes before publishing through Zernio.';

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

const metric = (
  label: string,
  value: number,
  days: number,
  percentageChange = 0
): AnalyticsData => ({
  label,
  percentageChange,
  data: [
    {
      total: String(value || 0),
      date: dayjs().subtract(days, 'day').format('YYYY-MM-DD'),
    },
    { total: String(value || 0), date: dayjs().format('YYYY-MM-DD') },
  ],
});

@Rules(
  'TikTok via Zernio publishes only through the official Zernio API. Every post requires one video or at least one photo. Before scheduling, ask the user to review the exact preview and explicitly confirm both content_preview_confirmed and express_consent_given; never set those attestations without that user validation. content_posting_method=UPLOAD is rejected because Postiz cannot accurately represent Creator Inbox draft progress for this connector; use the native TikTok connector for inbox uploads. DIRECT_POST publishes. Use privacy_level PUBLIC_TO_EVERYONE unless the user explicitly chose another privacy level supported by the TikTok account.'
)
export class ZernioTikTokProvider
  extends SocialAbstract
  implements SocialProvider
{
  identifier = 'zernio-tiktok';
  name = 'TikTok via Zernio';
  toolTip =
    'Uses your own Zernio API key and TikTok account id. The first two connected Zernio accounts are currently free; verify the live pricing before connecting more.';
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
        label: 'Zernio API key',
        validation: `/^.{10,}$/`,
        type: 'password' as const,
        hint: 'Created in your Zernio workspace. Stored encrypted by Postiz.',
      },
      {
        key: 'accountId',
        label: 'TikTok account id',
        validation: `/^[a-zA-Z0-9_-]{8,}$/`,
        type: 'text' as const,
        hint: 'The accounts[]._id value returned by GET /v1/accounts?platform=tiktok.',
      },
    ];
  }

  async generateAuthUrl() {
    const state = makeSecureId(6);
    return { url: state, codeVerifier: makeSecureId(10), state };
  }

  async refreshToken(refreshToken: string): Promise<AuthTokenDetails> {
    try {
      await this.fetch(`${apiBase}/v1/accounts`, {
        headers: { Authorization: `Bearer ${refreshToken}` },
      });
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

  async authenticate(params: {
    code: string;
    codeVerifier: string;
    refresh?: string;
  }) {
    const body = decodeCredentials(params.code);
    if (!body.apiKey || !body.accountId) {
      return 'Invalid credentials';
    }

    try {
      const response = await this.fetch(
        `${apiBase}/v1/accounts/${encodeURIComponent(body.accountId)}`,
        {
          headers: { Authorization: `Bearer ${body.apiKey}` },
        }
      );
      const payload: any = await response.json();
      const account = payload?.account || payload?.data?.account || payload?.data;
      if (!account || account.platform !== 'tiktok') {
        return 'The Zernio account id is not a TikTok account';
      }

      return {
        id: String(account._id || account.id || body.accountId),
        name: account.displayName || account.name || account.username || 'TikTok via Zernio',
        accessToken: body.apiKey,
        refreshToken: body.apiKey,
        expiresIn: dayjs().add(100, 'years').unix() - dayjs().unix(),
        picture: account.avatar || account.picture || '',
        username: account.username || account.displayName || '',
        scopes: ['zernio:tiktok'],
      };
    } catch (err) {
      return 'Invalid Zernio credentials or account id';
    }
  }

  override async checkValidity(
    posts: Array<ValidityMedia[]>,
    settings?: TikTokDto
  ): Promise<string | true> {
    if (!posts?.[0]?.length) {
      return 'TikTok requires at least one video or one photo.';
    }

    if (posts.length > 1) {
      return 'TikTok via Zernio does not support separate comments on the same post.';
    }

    const media = posts[0];
    const videos = media.filter((m) => /\.(mp4|mov|webm)(\?|#|$)/i.test(m.path));
    if (videos.length > 1 || (videos.length === 1 && media.length > 1)) {
      return 'TikTok accepts only one video per post.';
    }
    if (!videos.length && media.length > 35) {
      return 'TikTok accepts a maximum of 35 photos per post.';
    }
    if (settings?.content_posting_method === 'UPLOAD') {
      return 'Zernio Creator Inbox drafts cannot be represented accurately in the Postiz publishing state. Choose DIRECT_POST or use the native TikTok connector for inbox uploads.';
    }
    if ((settings?.music || settings?.location) && !videos.length) {
      return 'Zernio only transmits TikTok music and location settings on video posts from supported Business connections.';
    }
    if (missingPartnerConsent(settings)) {
      return partnerConsentError;
    }
    return true;
  }

  async postPending(
    id: string,
    accessToken: string,
    postDetails: PostDetails<TikTokDto>[],
    integration: Integration
  ): Promise<PostResponse[]> {
    const [firstPost] = postDetails;
    if (!firstPost || postDetails.length > 1) {
      throw new BadBody(
        this.identifier,
        '{}',
        '{}',
        'TikTok via Zernio supports one post without comments'
      );
    }
    if (firstPost.settings?.content_posting_method === 'UPLOAD') {
      throw new BadBody(
        this.identifier,
        '{}',
        '{}',
        'Zernio Creator Inbox drafts cannot be represented accurately in the Postiz publishing state. Choose DIRECT_POST or use the native TikTok connector for inbox uploads.'
      );
    }

    const media = (firstPost.media || []).map((item: any) => {
      const url = publicHttpsUrl(item);
      if (!url) {
        throw new BadBody(
          this.identifier,
          '{}',
          '{}',
          'The media URL is not publicly accessible. Deploy Postiz on a public HTTPS URL or upload the media to a public media host before publishing through Zernio.'
        );
      }
      return {
        type: /\.(mp4|mov|webm)(\?|#|$)/i.test(url) ? 'video' : 'image',
        url,
      };
    });

    if (missingPartnerConsent(firstPost.settings)) {
      throw new BadBody(this.identifier, '{}', '{}', partnerConsentError);
    }

    const isVideoPost = media.some((item) => item.type === 'video');
    if ((firstPost.settings?.music || firstPost.settings?.location) && !isVideoPost) {
      throw new BadBody(
        this.identifier,
        '{}',
        '{}',
        'Zernio only transmits TikTok music and location settings on video posts from supported Business connections.'
      );
    }
    const brandOrganic = this.assetBoolean(firstPost.settings?.brand_organic_toggle);
    const brandContent = this.assetBoolean(firstPost.settings?.brand_content_toggle);
    const music = firstPost.settings?.music;
    const location = firstPost.settings?.location;
    const tiktokSettings: Record<string, unknown> = {
      privacy_level: firstPost.settings?.privacy_level || 'PUBLIC_TO_EVERYONE',
      allow_comment: this.assetBoolean(firstPost.settings?.comment ?? true),
      allow_duet: this.assetBoolean(firstPost.settings?.duet),
      allow_stitch: this.assetBoolean(firstPost.settings?.stitch),
      content_preview_confirmed: firstPost.settings?.content_preview_confirmed === true,
      express_consent_given: firstPost.settings?.express_consent_given === true,
      draft: false,
      media_type: isVideoPost ? 'video' : 'photo',
      ...(!isVideoPost
        ? {
            description: firstPost.message,
            ...(firstPost.settings?.autoAddMusic === 'yes' ? { auto_add_music: true } : {}),
          }
        : {}),
      ...(isVideoPost && this.assetBoolean(firstPost.settings?.video_made_with_ai)
        ? { video_made_with_ai: true }
        : {}),
      ...(isVideoPost && firstPost.media?.[0]?.thumbnailTimestamp != null
        ? { video_cover_timestamp_ms: firstPost.media[0].thumbnailTimestamp }
        : {}),
      ...(isVideoPost && location?.id
        ? { locationId: location.id, locationName: location.name }
        : {}),
      ...(isVideoPost && music?.id
        ? {
            musicSoundInfo: {
              musicSoundId: music.id,
              ...(typeof music.audio_volume === 'number'
                ? { musicSoundVolume: music.audio_volume }
                : {}),
            },
            ...(typeof music.video_volume === 'number'
              ? { videoOriginalSoundVolume: music.video_volume }
              : {}),
          }
        : {}),
      ...(brandOrganic || brandContent
        ? {
            commercialContentType: brandContent ? 'brand_content' : 'brand_organic',
            ...(brandOrganic ? { isBrandOrganicPost: true } : {}),
            ...(brandContent ? { brandPartnerPromote: true } : {}),
          }
        : {}),
    };

    const payload = {
      content:
        !isVideoPost && firstPost.settings?.title
          ? firstPost.settings.title.slice(0, 90)
          : firstPost.message,
      mediaItems: media,
      platforms: [{ platform: 'tiktok', accountId: id }],
      tiktokSettings,
      publishNow: true,
    };

    const response = await this.fetch(`${apiBase}/v1/posts`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const body: any = await response.json();
    const post = body?.data?.post || body?.post || body?.data || body;
    const platformResult = Array.isArray(post?.platforms)
      ? post.platforms.find((p: any) => p.platform === 'tiktok') || post.platforms[0]
      : undefined;
    const status = String(platformResult?.status || post?.status || '').toLowerCase();
    if (body?.error || status === 'failed' || status === 'error') {
      throw new BadBody(
        this.identifier,
        JSON.stringify(body || {}),
        JSON.stringify(payload),
        body?.error || platformResult?.errorMessage || post?.errorMessage || 'Zernio rejected the TikTok post'
      );
    }

    const postId = String(post?._id || post?.id || '');
    if (!postId) {
      throw new BadBody(
        this.identifier,
        JSON.stringify(body || {}),
        JSON.stringify(payload),
        'Zernio accepted the request but returned no internal post id; the post is not marked as published.'
      );
    }
    const releaseURL =
      platformResult?.platformPostUrl || platformResult?.url || platformResult?.postUrl || post?.url || post?.postUrl || '';

    if (status === 'published') {
      return [
        {
          id: firstPost.id,
          postId,
          releaseURL,
          status: 'success',
        },
      ];
    }

    return [
      {
        id: firstPost.id,
        postId,
        releaseURL,
        status: 'pending',
        pendingData: {
          id: firstPost.id,
          zernioPostId: postId,
        },
      },
    ];
  }

  override async checkPostStatus(
    accessToken: string,
    pendingData: any,
    integration: Integration
  ): Promise<PendingCheckResponse> {
    const zernioPostId = String(pendingData?.zernioPostId || '');
    if (!zernioPostId) {
      throw new BadBody(
        this.identifier,
        JSON.stringify(pendingData || {}),
        '{}',
        'Zernio pending post data is missing its internal post id.'
      );
    }

    const response = await this.fetch(`${apiBase}/v1/posts/${encodeURIComponent(zernioPostId)}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const body: any = await response.json();
    const post = body?.data?.post || body?.post || body?.data || body;
    const platformResult = Array.isArray(post?.platforms)
      ? post.platforms.find((p: any) => p.platform === 'tiktok') || post.platforms[0]
      : undefined;
    const platformStatus = String(platformResult?.status || '').toLowerCase();
    const postStatus = String(post?.status || '').toLowerCase();
    const error =
      body?.error || platformResult?.errorMessage || post?.errorMessage || platformResult?.error || post?.error;

    if (
      ['failed', 'error', 'cancelled'].includes(platformStatus) ||
      ['failed', 'error', 'cancelled'].includes(postStatus)
    ) {
      throw new BadBody(
        this.identifier,
        JSON.stringify(body || {}),
        '{}',
        error || 'Zernio failed to publish the TikTok post'
      );
    }

    const releaseURL =
      platformResult?.platformPostUrl || platformResult?.url || platformResult?.postUrl || post?.url || post?.postUrl || '';
    if (platformStatus === 'published' || postStatus === 'published') {
      return {
        status: 'completed',
        postId: zernioPostId,
        releaseURL,
      };
    }

    return {
      status: 'pending',
      pendingData: {
        ...pendingData,
        zernioPostId,
      },
    };
  }

  override async finalizePost(
    accessToken: string,
    pendingData: any,
    integration: Integration
  ): Promise<PendingCheckResponse> {
    return this.checkPostStatus(accessToken, pendingData, integration);
  }

  async post(
    id: string,
    accessToken: string,
    postDetails: PostDetails<TikTokDto>[],
    integration: Integration
  ): Promise<PostResponse[]> {
    const [response] = await this.postPending(id, accessToken, postDetails, integration);
    if (response.status !== 'pending') {
      return [response];
    }

    let pendingData = response.pendingData;
    while (true) {
      const check = await this.checkPostStatus(accessToken, pendingData, integration);
      if (check.status === 'completed') {
        return [
          {
            id: response.id,
            postId: check.postId,
            releaseURL: check.releaseURL,
            status: 'completed',
          },
        ];
      }
      pendingData = check.pendingData;
      await new Promise((resolve) => setTimeout(resolve, 15000));
    }
  }

  analyticsDays() {
    return [7, 30];
  }

  async analytics(): Promise<AnalyticsData[]> {
    return [];
  }

  async postAnalytics(
    integrationId: string,
    accessToken: string,
    postId: string,
    date: number
  ): Promise<AnalyticsData[]> {
    const response = await this.fetch(
      `${apiBase}/v1/analytics?postId=${encodeURIComponent(postId)}&platform=tiktok`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const body: any = await response.json();
    const source = body?.data?.analytics || body?.analytics || body?.data || body;
    const read = (...names: string[]) => {
      for (const name of names) {
        const value = source?.[name] ?? source?.metrics?.[name];
        if (typeof value === 'number') return value;
        if (typeof value === 'string' && !Number.isNaN(Number(value))) return Number(value);
      }
      return 0;
    };
    return [
      metric('Views', read('views', 'impressions', 'plays'), date),
      metric('Likes', read('likes', 'reactions'), date),
      metric('Comments', read('comments'), date),
      metric('Shares', read('shares', 'reposts'), date),
      metric('Engagement rate', read('engagementRate', 'engagement_rate'), date),
    ].filter((m) => Number(m.data[m.data.length - 1].total) > 0);
  }
}
