'use client';

import { FC, useMemo, useState } from 'react';
import clsx from 'clsx';
import { useStudioPostDetail } from '@gitroom/frontend/components/social-studio/studio-api';
import {
  formatDateTime,
  formatStudioMetric,
  StudioIntegration,
  StudioMetricKey,
  studioMetricLabels,
} from '@gitroom/frontend/components/social-studio/studio.types';
import {
  NetworkBadge,
  StudioButton,
  StudioEmptyState,
  StudioErrorState,
  StudioMetricValue,
  StudioMetricsStatusBadge,
  StudioPostStatusBadge,
  StudioSkeleton,
} from '@gitroom/frontend/components/social-studio/studio.ui';
import { StudioLineChart } from '@gitroom/frontend/components/social-studio/studio.charts';
import { PostThumb } from '@gitroom/frontend/components/social-studio/studio-posts.shared';

const detailMetrics: StudioMetricKey[] = [
  'views',
  'likes',
  'comments',
  'shares',
  'saves',
  'engagementRate',
  'reach',
  'impressions',
];

const isVideo = (source?: string, type?: string) =>
  type === 'video' || /\.(mp4|mov|webm|m4v)(\?|#|$)/i.test(source || '');

export const StudioPostDetailDrawer: FC<{
  postKey?: string | null;
  integration?: StudioIntegration;
  onClose: () => void;
}> = ({ postKey, integration, onClose }) => {
  const detail = useStudioPostDetail(postKey);
  const [metric, setMetric] = useState<StudioMetricKey>('views');

  const historyPoints = useMemo(
    () =>
      (detail.data?.history || []).map((point) => ({
        date: point.capturedAt,
        value: point.metrics?.[metric],
      })),
    [detail.data, metric]
  );

  if (!postKey) return null;
  const post = detail.data?.post;

  return (
    <div className="fixed inset-0 z-[150] flex justify-end bg-newBackdrop/60 backdrop-blur-[2px]" onClick={onClose}>
      <aside
        className="w-[620px] mobile:w-full max-w-full h-full bg-newBgColorInner border-s border-newTableBorder shadow-menu overflow-y-auto"
        onClick={(event) => event.stopPropagation()}
        aria-label="Détail de la publication"
      >
        <div className="sticky top-0 z-10 bg-newBgColorInner/95 backdrop-blur border-b border-newTableBorder px-[18px] py-[14px] flex items-center justify-between gap-[10px]">
          <div className="min-w-0">
            <div className="text-[12px] uppercase tracking-[0.12em] font-[800] text-[#00c896]">
              Publication
            </div>
            <div className="text-[17px] font-[800] text-newTextColor truncate">
              {post?.title || post?.text?.slice(0, 80) || 'Détail'}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-[36px] h-[36px] rounded-[9px] bg-btnSimple text-textItemBlur hover:text-newTextColor flex items-center justify-center"
            aria-label="Fermer le détail"
          >
            <svg width="17" height="17" viewBox="0 0 20 20" fill="none">
              <path d="M15 5 5 15M5 5l10 10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="p-[18px] flex flex-col gap-[16px]">
          {detail.isLoading && (
            <>
              <StudioSkeleton className="aspect-video w-full" />
              <div className="grid grid-cols-4 mobile:grid-cols-2 gap-[8px]">
                {[0, 1, 2, 3].map((item) => <StudioSkeleton key={item} className="h-[76px]" />)}
              </div>
              <StudioSkeleton className="h-[280px]" />
            </>
          )}

          {detail.error && <StudioErrorState error={detail.error} onRetry={() => detail.mutate()} />}

          {!!post && (
            <>
              <div className="flex flex-wrap items-center gap-[8px]">
                <NetworkBadge network={post.network || integration?.identifier} showLabel />
                <StudioPostStatusBadge status={post.status} small />
                <StudioMetricsStatusBadge status={post.metricsStatus} date={post.metricsUpdatedAt || post.capturedAt} />
                {!!post.url && (
                  <a
                    href={post.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-[5px] rounded-full bg-[#00a884]/10 px-[9px] py-[4px] text-[11px] font-[800] text-[#00c896] hover:bg-[#00a884]/20"
                  >
                    Ouvrir sur le réseau
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none">
                      <path d="M7 17 17 7M9 7h8v8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </a>
                )}
              </div>

              {post.source && isVideo(post.source, post.mediaType) ? (
                <video
                  src={post.source}
                  poster={post.thumbnail || undefined}
                  controls
                  className="w-full aspect-video rounded-[14px] border border-newTableBorder bg-black object-cover"
                />
              ) : post.thumbnail || post.source ? (
                <img
                  src={post.thumbnail || post.source}
                  alt=""
                  className="w-full max-h-[430px] rounded-[14px] border border-newTableBorder object-cover bg-newTableHeader"
                />
              ) : (
                <PostThumb post={post} large />
              )}

              <section className="rounded-[14px] border border-newTableBorder bg-newBgColor p-[14px]">
                <div className="flex flex-wrap gap-x-[16px] gap-y-[5px] text-[12px] text-textItemBlur mb-[10px]">
                  <span>Publié : <strong className="text-newTextColor">{formatDateTime(post.publishedAt)}</strong></span>
                  <span>Relevé : <strong className="text-newTextColor">{formatDateTime(post.metricsUpdatedAt || post.capturedAt)}</strong></span>
                  {!!integration?.name && <span>Compte : <strong className="text-newTextColor">{integration.name}</strong></span>}
                </div>
                <div className="whitespace-pre-wrap text-[14px] leading-[1.65] text-newTextColor">
                  {post.text || post.local?.content || 'Publication sans texte'}
                </div>
                {!!post.error && (
                  <div className="mt-[10px] rounded-[10px] border border-red-500/25 bg-red-500/10 p-[10px] text-[13px] text-red-200">
                    {post.error}
                  </div>
                )}
              </section>

              <section>
                <div className="text-[15px] font-[800] text-newTextColor mb-[9px]">Statistiques actuelles</div>
                <div className="grid grid-cols-4 mobile:grid-cols-2 gap-[8px]">
                  {detailMetrics.map((key) => (
                    <div key={key} className="rounded-[12px] border border-newTableBorder bg-newBgColor p-[11px] min-w-0">
                      <div className="text-[10px] uppercase tracking-[0.06em] font-[800] text-textItemBlur truncate">
                        {studioMetricLabels[key]}
                      </div>
                      <div className="text-[19px] font-[800] text-newTextColor mt-[4px] truncate">
                        <StudioMetricValue metric={key} value={post.metrics?.[key]} status={post.metricsStatus} />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-[14px] border border-newTableBorder bg-newBgColor p-[14px]">
                <div className="flex flex-wrap items-center justify-between gap-[8px] mb-[10px]">
                  <div>
                    <div className="text-[15px] font-[800] text-newTextColor">Historique des relevés</div>
                    <div className="text-[12px] text-textItemBlur">Chaque point correspond à une synchronisation réelle.</div>
                  </div>
                  <div className="flex flex-wrap gap-[5px]">
                    {(['views', 'likes', 'engagementRate'] as StudioMetricKey[]).map((key) => (
                      <button
                        type="button"
                        key={key}
                        onClick={() => setMetric(key)}
                        className={clsx(
                          'h-[29px] px-[9px] rounded-[7px] text-[11px] font-[800]',
                          metric === key ? 'bg-[#00a884] text-white' : 'bg-btnSimple text-textItemBlur hover:text-newTextColor'
                        )}
                      >
                        {studioMetricLabels[key]}
                      </button>
                    ))}
                  </div>
                </div>
                <StudioLineChart
                  points={historyPoints}
                  label={studioMetricLabels[metric]}
                  formatValue={(value) => formatStudioMetric(metric, value) || ''}
                  className="h-[230px] mobile:h-[180px]"
                />
                {!!detail.data?.history?.length && (
                  <div className="mt-[10px] max-h-[150px] overflow-y-auto flex flex-col gap-[5px]">
                    {[...detail.data.history].reverse().slice(0, 6).map((point, index) => (
                      <div key={`${point.capturedAt}-${index}`} className="flex items-center justify-between gap-[8px] rounded-[8px] bg-newBgColorInner px-[9px] py-[7px] text-[12px]">
                        <span className="text-textItemBlur">{formatDateTime(point.capturedAt)}</span>
                        <span className="font-[800] text-newTextColor">
                          <StudioMetricValue metric={metric} value={point.metrics?.[metric]} status={point.metricsStatus} />
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-[14px] border border-newTableBorder bg-newBgColor p-[14px]">
                <div className="text-[15px] font-[800] text-newTextColor">Publications liées</div>
                <div className="text-[12px] text-textItemBlur mt-[2px] mb-[10px]">
                  Comparaison des versions partageant le même groupe de publication.
                </div>
                {!(detail.data?.related || []).length ? (
                  <StudioEmptyState compact title="Aucune publication liée" description="Cette publication n’a pas de version synchronisée sur un autre compte dans le même groupe." />
                ) : (
                  <div className="flex flex-col gap-[8px]">
                    {detail.data!.related.map((related) => (
                      <div key={related.key} className="rounded-[11px] border border-newTableBorder bg-newBgColorInner p-[10px] flex items-center gap-[10px]">
                        <PostThumb post={related} className="w-[54px] h-[54px]" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-[6px]">
                            <NetworkBadge network={related.network} />
                            <span className="text-[12px] text-textItemBlur truncate">{formatDateTime(related.publishedAt)}</span>
                          </div>
                          <div className="text-[13px] font-[700] text-newTextColor truncate mt-[3px]">
                            {related.title || related.text || 'Publication sans texte'}
                          </div>
                          <div className="flex gap-[10px] text-[11px] text-textItemBlur mt-[3px]">
                            <span>Vues <StudioMetricValue metric="views" value={related.metrics?.views} status={related.metricsStatus} className="text-newTextColor font-[800]" /></span>
                            <span>J’aime <StudioMetricValue metric="likes" value={related.metrics?.likes} status={related.metricsStatus} className="text-newTextColor font-[800]" /></span>
                          </div>
                        </div>
                        <StudioMetricsStatusBadge status={related.metricsStatus} date={related.metricsUpdatedAt || related.capturedAt} />
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </aside>
    </div>
  );
};
