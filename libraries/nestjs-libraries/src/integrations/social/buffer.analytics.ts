import { ProviderPostAnalytics } from '@gitroom/nestjs-libraries/integrations/social/social.integrations.interface';

type BufferGraphql = (accessToken: string, query: string) => Promise<any>;

export const loadBufferPostsAnalytics = async (
  graphql: BufferGraphql,
  integrationId: string,
  accessToken: string,
  limit = 100
): Promise<ProviderPostAnalytics[]> => {
  const channelData = await graphql(
    accessToken,
    `query ChannelOrganization { channel(input: { id: ${JSON.stringify(integrationId)} }) { organizationId } }`
  );
  const organizationId = channelData?.channel?.organizationId;
  if (!organizationId) return [];

  const posts: ProviderPostAnalytics[] = [];
  let cursor: string | undefined;
  while (posts.length < limit) {
    const first = Math.min(50, limit - posts.length);
    const after = cursor ? ` after: ${JSON.stringify(cursor)}` : '';
    const data = await graphql(
      accessToken,
      `query PostsMetrics { posts(first: ${first}${after}, input: { organizationId: ${JSON.stringify(organizationId)}, filter: { channelIds: [${JSON.stringify(integrationId)}] }, sort: [{ field: createdAt, direction: desc }] }) { edges { node { id text status createdAt dueAt sentAt externalLink error { message } metricsUpdatedAt metrics { type name value unit description } assets { type mimeType source status thumbnail } } } pageInfo { hasNextPage endCursor } } }`
    );

    const edges = data?.posts?.edges || [];
    posts.push(
      ...edges.map((edge: any) => {
        const node = edge?.node || {};
        return {
          remotePostId: String(node.id || ''),
          text: node.text || '',
          status: node.status || undefined,
          createdAt: node.createdAt || undefined,
          sentAt: node.sentAt || undefined,
          dueAt: node.dueAt || undefined,
          externalLink: node.externalLink || undefined,
          metricsUpdatedAt: node.metricsUpdatedAt || null,
          metrics: Array.isArray(node.metrics)
            ? node.metrics.map((metric: any) => ({
                type: String(metric.type || ''),
                name: String(metric.name || metric.type || ''),
                value: Number(metric.value),
                unit: String(metric.unit || 'count'),
                ...(metric.description ? { description: String(metric.description) } : {}),
              }))
            : null,
          ...(node.error?.message ? { error: String(node.error.message) } : {}),
          assets: (node.assets || []).map((asset: any) => ({
            type: asset.type,
            mimeType: asset.mimeType,
            source: asset.source,
            thumbnail: asset.thumbnail,
            status: asset.status,
          })),
        } satisfies ProviderPostAnalytics;
      }).filter((post: ProviderPostAnalytics) => post.remotePostId)
    );

    const pageInfo = data?.posts?.pageInfo;
    if (!pageInfo?.hasNextPage || !pageInfo?.endCursor || !edges.length) {
      break;
    }
    cursor = pageInfo.endCursor;
  }

  return posts.slice(0, limit);
};
