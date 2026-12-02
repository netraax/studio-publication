import assert from 'node:assert/strict';
import { ZernioTikTokProvider } from '../libraries/nestjs-libraries/src/integrations/social/zernio.tiktok.provider';
import { BufferTikTokProvider } from '../libraries/nestjs-libraries/src/integrations/social/buffer.tiktok.provider';
import { BufferInstagramProvider } from '../libraries/nestjs-libraries/src/integrations/social/buffer.instagram.provider';
import { BufferYoutubeProvider } from '../libraries/nestjs-libraries/src/integrations/social/buffer.youtube.provider';
import { integrationWorkerMappings } from '../libraries/nestjs-libraries/src/temporal/integration.worker.mapping';

const integration: any = { id: 'integration-1' };
const validSettings = {
  privacy_level: 'PUBLIC_TO_EVERYONE',
  comment: true,
  duet: false,
  stitch: false,
  autoAddMusic: 'no',
  brand_content_toggle: false,
  brand_organic_toggle: false,
  video_made_with_ai: true,
  content_posting_method: 'DIRECT_POST',
  content_preview_confirmed: true,
  express_consent_given: true,
} as any;
const post: any = {
  id: 'post-1',
  message: 'Description test #vintalyze',
  settings: validSettings,
  media: [{ path: 'https://cdn.example.com/video.mp4', url: 'https://cdn.example.com/video.mp4' }],
};

async function main() {
  assert.deepEqual(
    integrationWorkerMappings([
      { identifier: 'main' },
      { identifier: 'linkedin' },
      { identifier: 'linkedin-page' },
      { identifier: 'zernio-tiktok' },
      { identifier: 'buffer-tiktok' },
      { identifier: 'buffer-instagram' },
      { identifier: 'buffer-youtube' },
      { identifier: 'tiktok' },
      { identifier: 'tiktok-business' },
    ]).map((item) => item.taskQueue),
    ['main', 'linkedin', 'zernio', 'buffer', 'tiktok']
  );

  const zernio = new ZernioTikTokProvider();
  assert.equal(await zernio.checkValidity([[]], validSettings), 'TikTok requires at least one video or one photo.');
  assert.equal(await zernio.checkValidity([[{ path: 'video.mp4' }]], validSettings), true);
  assert.match(
    String(await zernio.checkValidity([[{ path: 'video.mp4' }]], { ...validSettings, express_consent_given: false })),
    /explicitly confirm/
  );

  let zernioPayload: any;
  let zernioUrl = '';
  let zernioCalls = 0;
  (zernio as any).fetch = async (url: string, init: any) => {
    zernioCalls += 1;
    zernioUrl = url;
    zernioPayload = init?.body ? JSON.parse(init.body) : undefined;
    return {
      json: async () => ({
        post: {
          _id: 'zernio-post-1',
          status: 'published',
          platforms: [{ platform: 'tiktok', status: 'published', platformPostId: 'tt-1', platformPostUrl: 'https://tiktok.example/1' }],
        },
      }),
    } as any;
  };
  const [zernioResult] = await zernio.post('account-1', 'key', [post], integration);
  assert.equal(zernioResult.postId, 'zernio-post-1');
  assert.equal(zernioResult.releaseURL, 'https://tiktok.example/1');
  assert.equal(zernioPayload.tiktokSettings.content_preview_confirmed, true);
  assert.equal(zernioPayload.tiktokSettings.express_consent_given, true);
  assert.equal(zernioPayload.tiktokSettings.video_made_with_ai, true);
  assert.equal(zernioPayload.tiktokSettings.draft, false);
  assert.equal(zernioPayload.publishNow, true);

  await assert.rejects(
    zernio.post('account-1', 'key', [{
      ...post,
      settings: { ...validSettings, content_posting_method: 'UPLOAD' },
    }], integration),
    /Creator Inbox drafts/
  );
  assert.match(
    String(await zernio.checkValidity([[{ path: 'video.mp4' }]], { ...validSettings, content_posting_method: 'UPLOAD' })),
    /Creator Inbox drafts/
  );

  const callsBeforeRejectedPost = zernioCalls;
  await assert.rejects(
    zernio.post('account-1', 'key', [{
      ...post,
      settings: { ...validSettings, content_preview_confirmed: false },
    }], integration),
    /explicitly confirm/
  );
  assert.equal(zernioCalls, callsBeforeRejectedPost);

  (zernio as any).fetch = async () => ({ json: async () => ({ post: { status: 'published', platforms: [] } }) } as any);
  await assert.rejects(
    zernio.post('account-1', 'key', [post], integration),
    /returned no internal post id/
  );

  (zernio as any).fetch = async () => ({
    json: async () => ({
      post: { _id: 'zernio-pending-1', status: 'publishing', platforms: [{ platform: 'tiktok', status: 'uploading' }] },
    }),
  } as any);
  const [pending] = await zernio.postPending('account-1', 'key', [post], integration);
  assert.equal(pending.status, 'pending');
  assert.equal(pending.pendingData.zernioPostId, 'zernio-pending-1');
  (zernio as any).fetch = async () => ({
    json: async () => ({
      post: { _id: 'zernio-pending-1', status: 'published', platforms: [{ platform: 'tiktok', status: 'published', platformPostUrl: 'https://tiktok.example/pending' }] },
    }),
  } as any);
  const completed = await zernio.checkPostStatus('key', pending.pendingData, integration);
  assert.equal(completed.status, 'completed');

  (zernio as any).fetch = async (url: string) => {
    zernioUrl = url;
    return { json: async () => ({ data: { analytics: { views: 10 } } }) } as any;
  };
  await zernio.postAnalytics('integration-1', 'key', 'zernio-post-1', 7);
  assert.match(zernioUrl, /\/v1\/analytics\?postId=zernio-post-1&platform=tiktok/);
  await assert.rejects(
    zernio.post('account-1', 'key', [{
      ...post,
      media: [{ path: 'https://localhost:3100/uploads/video.mp4', url: 'https://localhost:3100/uploads/video.mp4' }],
    }], integration),
    /publicly accessible/
  );
  await assert.rejects(
    zernio.post('account-1', 'key', [{
      ...post,
      media: [{ path: 'https://[fd00::1]/uploads/video.mp4', url: 'https://[fd00::1]/uploads/video.mp4' }],
    }], integration),
    /publicly accessible/
  );

  const buffer = new BufferTikTokProvider();
  assert.equal(await buffer.checkValidity([[{ path: 'video.mp4' }]], validSettings), true);
  assert.match(
    String(await buffer.checkValidity([[{ path: 'video.mp4' }]], { ...validSettings, content_posting_method: 'UPLOAD' })),
    /does not support TikTok Creator Inbox/
  );
  assert.match(
    String(await buffer.checkValidity([[{ path: 'video.mp4' }]], { ...validSettings, privacy_level: 'SELF_ONLY' })),
    /does not expose TikTok privacy settings/
  );

  let bufferQuery = '';
  (buffer as any).fetch = async (_url: string, init: any) => {
    bufferQuery = JSON.parse(init.body).query;
    return { json: async () => ({ data: { createPost: { post: { id: 'buffer-post-1' } } } }) } as any;
  };
  const [bufferResult] = await buffer.post('0123456789abcdef01234567', 'key', [post], integration);
  assert.equal(bufferResult.postId, 'buffer-post-1');
  assert.match(bufferQuery, /mode: shareNow/);
  assert.match(bufferQuery, /needsApproval: false/);
  assert.match(bufferQuery, /video:/);
  assert.match(bufferQuery, /isAiGenerated:\s*true/);
  await assert.rejects(
    buffer.post('0123456789abcdef01234567', 'key', [{
      ...post,
      settings: { ...validSettings, content_posting_method: 'UPLOAD' },
    }], integration),
    /Creator Inbox/
  );
  await assert.rejects(
    buffer.post('0123456789abcdef01234567', 'key', [{
      ...post,
      settings: { ...validSettings, express_consent_given: false },
    }], integration),
    /explicitly confirm/
  );
  await assert.rejects(
    buffer.post('0123456789abcdef01234567', 'key', [{
      ...post,
      settings: { ...validSettings, privacy_level: 'SELF_ONLY' },
    }], integration),
    /does not expose TikTok privacy settings/
  );
  (buffer as any).fetch = async (_url: string, init: any) => {
    bufferQuery = JSON.parse(init.body).query;
    return { json: async () => ({ data: { createPost: { post: {} } } }) } as any;
  };
  await assert.rejects(
    buffer.post('0123456789abcdef01234567', 'key', [post], integration),
    /returned no post id/
  );
  (buffer as any).fetch = async () => ({ json: async () => ({ data: { createPost: { post: { id: 'buffer-post-1' } } } }) } as any;
  await assert.rejects(
    buffer.post('0123456789abcdef01234567', 'key', [{
      ...post,
      media: [{ path: 'https://192.168.1.20/uploads/video.mp4', url: 'https://192.168.1.20/uploads/video.mp4' }],
    }], integration),
    /public, direct, stable HTTPS/
  );
  await assert.rejects(
    buffer.post('0123456789abcdef01234567', 'key', [{
      ...post,
      media: [{ path: 'https://[::ffff:127.0.0.1]/uploads/video.mp4', url: 'https://[::ffff:127.0.0.1]/uploads/video.mp4' }],
    }], integration),
    /public, direct, stable HTTPS/
  );

  const bufferInstagram = new BufferInstagramProvider();
  const instagramSettings = {
    post_type: 'post',
    collaborators: [{ label: '@creatorone' }],
    made_with_ai: true,
    is_trial_reel: true,
    graduation_strategy: 'SS_PERFORMANCE',
    first_comment: 'Premier commentaire',
  } as any;
  const instagramPost: any = {
    id: 'instagram-post-1',
    message: 'Reel test #vintalyze',
    settings: instagramSettings,
    media: [{ path: 'https://cdn.example.com/reel.mp4', url: 'https://cdn.example.com/reel.mp4', thumbnailTimestamp: 1200 }],
  };

  assert.equal(await bufferInstagram.checkValidity([[{ path: 'video.mp4' }]], instagramSettings), true);
  assert.match(
    String(await bufferInstagram.checkValidity([[{ path: 'video.webm' }]], instagramSettings)),
    /MP4\/MOV/
  );
  assert.match(
    String(await bufferInstagram.checkValidity([[{ path: 'video.mp4' }], []], instagramSettings)),
    /First comment setting/
  );
  assert.match(
    String(await bufferInstagram.checkValidity([[{ path: 'video.mp4' }]], { ...instagramSettings, audio: { id: 'audio-1' } })),
    /does not transmit Instagram audio/
  );
  assert.match(
    String(await bufferInstagram.checkValidity([[{ path: 'video.mp4' }, { path: 'image.jpg' }]], { ...instagramSettings, post_type: 'story' })),
    /exactly one media item/
  );

  let bufferInstagramQuery = '';
  let bufferInstagramCalls = 0;
  (bufferInstagram as any).fetch = async (_url: string, init: any) => {
    bufferInstagramCalls += 1;
    bufferInstagramQuery = JSON.parse(init.body).query;
    return { json: async () => ({ data: { createPost: { post: { id: 'buffer-instagram-post-1' } } } }) } as any;
  };
  const [bufferInstagramResult] = await bufferInstagram.post('0123456789abcdef01234568', 'key', [instagramPost], integration);
  assert.equal(bufferInstagramResult.postId, 'buffer-instagram-post-1');
  assert.match(bufferInstagramQuery, /type: reel/);
  assert.match(bufferInstagramQuery, /shouldShareToFeed: true/);
  assert.match(bufferInstagramQuery, /firstComment:/);
  assert.match(bufferInstagramQuery, /collaborators: \["creatorone"\]/);
  assert.match(bufferInstagramQuery, /isAiGenerated: true/);
  assert.match(bufferInstagramQuery, /trialReelGraduationStrategy: automatic/);
  assert.match(bufferInstagramQuery, /thumbnailOffset:\s*1200/);

  const instagramCallsBeforeRejection = bufferInstagramCalls;
  await assert.rejects(
    bufferInstagram.post('0123456789abcdef01234568', 'key', [{
      ...instagramPost,
      settings: { ...instagramSettings, audio: { id: 'audio-1' } },
    }], integration),
    /does not transmit Instagram audio/
  );
  assert.equal(bufferInstagramCalls, instagramCallsBeforeRejection);
  await assert.rejects(
    bufferInstagram.post('0123456789abcdef01234568', 'key', [{
      ...instagramPost,
      media: [{ path: 'https://localhost:3100/uploads/reel.mp4', url: 'https://localhost:3100/uploads/reel.mp4' }],
    }], integration),
    /public, direct, stable HTTPS/
  );
  assert.equal(bufferInstagramCalls, instagramCallsBeforeRejection);


  const bufferYoutube = new BufferYoutubeProvider();
  const youtubeSettings = {
    title: 'Titre video test',
    type: 'public',
    selfDeclaredMadeForKids: 'no',
    video_type: 'short',
    license: 'youtube',
    notify_subscribers: true,
    embeddable: true,
    made_with_ai: true,
  } as any;
  const youtubePost: any = {
    id: 'youtube-post-1',
    message: 'Description video #vintalyze',
    settings: youtubeSettings,
    media: [{ path: 'https://cdn.example.com/video.mp4', url: 'https://cdn.example.com/video.mp4', thumbnailTimestamp: 800 }],
  };

  assert.equal(await bufferYoutube.checkValidity([[{ path: 'video.mp4' }]], youtubeSettings), true);
  assert.match(
    String(await bufferYoutube.checkValidity([[]], youtubeSettings)),
    /exactly one video/
  );
  assert.match(
    String(await bufferYoutube.checkValidity([[{ path: 'video.mp4' }, { path: 'video2.mp4' }]], youtubeSettings)),
    /exactly one video/
  );
  assert.match(
    String(await bufferYoutube.checkValidity([[{ path: 'video.webm' }]], youtubeSettings)),
    /MP4\/MOV/
  );
  assert.match(
    String(await bufferYoutube.checkValidity([[{ path: 'video.mp4' }]], { ...youtubeSettings, title: '' })),
    /requires a video title/
  );
  assert.match(
    String(await bufferYoutube.checkValidity([[{ path: 'video.mp4' }], []], youtubeSettings)),
    /threaded comments/
  );

  let bufferYoutubeQuery = '';
  let bufferYoutubeCalls = 0;
  (bufferYoutube as any).fetch = async (_url: string, init: any) => {
    bufferYoutubeCalls += 1;
    bufferYoutubeQuery = JSON.parse(init.body).query;
    return { json: async () => ({ data: { createPost: { post: { id: 'buffer-youtube-post-1' } } } }) } as any;
  };
  const [bufferYoutubeResult] = await bufferYoutube.post('0123456789abcdef01234569', 'key', [youtubePost], integration);
  assert.equal(bufferYoutubeResult.postId, 'buffer-youtube-post-1');
  assert.match(bufferYoutubeQuery, /youtube: \{/);
  assert.match(bufferYoutubeQuery, /title: "Titre video test"/);
  assert.match(bufferYoutubeQuery, /privacy: public/);
  assert.match(bufferYoutubeQuery, /madeForKids: false/);
  assert.match(bufferYoutubeQuery, /type: short/);
  assert.match(bufferYoutubeQuery, /license: youtube/);
  assert.match(bufferYoutubeQuery, /notifySubscribers: true/);
  assert.match(bufferYoutubeQuery, /embeddable: true/);
  assert.match(bufferYoutubeQuery, /isAiGenerated: true/);
  assert.match(bufferYoutubeQuery, /thumbnailOffset:\s*800/);

  const youtubeAutoPost: any = { ...youtubePost, settings: { ...youtubeSettings, video_type: 'auto' } };
  await bufferYoutube.post('0123456789abcdef01234569', 'key', [youtubeAutoPost], integration);
  assert.ok(!/type: short/.test(bufferYoutubeQuery), 'auto must not send a video type');
  assert.ok(!/type: regularVideo/.test(bufferYoutubeQuery), 'auto must not send a video type');

  const youtubeCallsBeforeRejection = bufferYoutubeCalls;
  await assert.rejects(
    bufferYoutube.post('0123456789abcdef01234569', 'key', [{
      ...youtubePost,
      media: [{ path: 'https://localhost:3100/uploads/video.mp4', url: 'https://localhost:3100/uploads/video.mp4' }],
    }], integration),
    /public, direct, stable HTTPS/
  );
  await assert.rejects(
    bufferYoutube.post('0123456789abcdef01234569', 'key', [{
      ...youtubePost,
      media: [{ path: 'https://cdn.example.com/image.png', url: 'https://cdn.example.com/image.png' }],
    }], integration),
    /MP4\/MOV/
  );
  assert.equal(bufferYoutubeCalls, youtubeCallsBeforeRejection);

  console.log('social connector smoke tests passed');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
