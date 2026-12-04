'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import clsx from 'clsx';
import { useIntegrationList } from '@gitroom/frontend/components/launches/helpers/use.integration.list';
import { useStudioPosts } from '@gitroom/frontend/components/social-studio/studio-api';
import { useStudioProject } from '@gitroom/frontend/components/social-studio/studio.project.context';
import {
  StudioFiltersBar,
  StudioFilterValue,
} from '@gitroom/frontend/components/social-studio/studio.filters';
import {
  formatDateTime,
  StudioIntegration,
  studioPostStatusLabels,
} from '@gitroom/frontend/components/social-studio/studio.types';
import {
  NetworkBadge,
  StudioButton,
  StudioCard,
  StudioEmptyState,
  StudioErrorState,
  StudioHeader,
  StudioMetricsStatusBadge,
  StudioMetricValue,
  StudioPage,
  StudioPageSkeleton,
  StudioPostStatusBadge,
} from '@gitroom/frontend/components/social-studio/studio.ui';
import {
  PostMetricsInline,
  PostThumb,
} from '@gitroom/frontend/components/social-studio/studio-posts.shared';
import { StudioPostDetailDrawer } from '@gitroom/frontend/components/social-studio/studio-post-detail';

const inputClass =
  'h-[40px] rounded-[9px] border border-newTableBorder bg-newBgColor px-[11px] text-[13px] font-[700] text-newTextColor outline-none focus:border-[#00a884]';

const sortOptions = [
  ['date', 'Date'],
  ['views', 'Vues'],
  ['likes', 'J’aime'],
  ['engagement', 'Engagement'],
] as const;

export const StudioPublicationsComponent = () => {
  const searchParams = useSearchParams();
  const { customerId, selectedCustomer } = useStudioProject();
  const integrationsQuery = useIntegrationList();
  const [filters, setFilters] = useState<StudioFilterValue>({
    period: '30',
    network: '',
    integrationId: '',
  });
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState<'date' | 'views' | 'likes' | 'engagement'>('date');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const [viewMode, setViewMode] = useState<'gallery' | 'table'>('gallery');
  const [page, setPage] = useState(0);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(0);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const post = searchParams.get('post');
    if (post) setSelectedKey(post);
  }, [searchParams]);

  useEffect(() => {
    setPage(0);
  }, [filters, status, sort, order, customerId]);

  const query = useMemo(
    () => ({
      ...filters,
      customerId: customerId === 'all' ? undefined : customerId,
      search,
      status,
      sort,
      order,
      page,
      limit: 24,
    }),
    [filters, customerId, search, status, sort, order, page]
  );
  const postsQuery = useStudioPosts(query);
  const integrations = useMemo(
    () => (integrationsQuery.data || []) as StudioIntegration[],
    [integrationsQuery.data]
  );
  const integrationById = useMemo(
    () => new Map(integrations.map((integration) => [integration.id, integration])),
    [integrations]
  );
  const posts = postsQuery.data?.posts || [];
  const total = postsQuery.data?.total || 0;
  const pages = Math.max(1, Math.ceil(total / 24));
  const selectedPost = posts.find((post) => post.key === selectedKey);

  if ((postsQuery.isLoading && !postsQuery.data) || integrationsQuery.isLoading) {
    return <StudioPageSkeleton />;
  }

  return (
    <StudioPage>
      <StudioHeader
        eyebrow="Studio Publication"
        title="Publications"
        description={
          selectedCustomer
            ? `Publications réelles du projet ${selectedCustomer.name}, avec statut et métriques explicitement distingués.`
            : 'Publications réelles de tous les projets, avec statut et métriques explicitement distingués.'
        }
      />

      <div className="flex flex-col gap-[12px]">
        <StudioFiltersBar value={filters} onChange={setFilters} integrations={integrations} />
        <div className="rounded-[15px] border border-newTableBorder bg-newBgColor p-[12px] flex flex-wrap items-center gap-[10px]">
          <div className="relative flex-1 min-w-[220px]">
            <svg className="absolute start-[11px] top-1/2 -translate-y-1/2 text-textItemBlur" width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path d="m21 21-4.7-4.7m1.7-5.3a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Rechercher un texte, un titre ou une source…"
              className={clsx(inputClass, 'w-full ps-[35px]')}
            />
          </div>
          <select value={status} onChange={(event) => setStatus(event.target.value)} className={clsx(inputClass, 'w-[170px] mobile:flex-1')} aria-label="Filtrer par statut">
            <option value="">Tous les statuts</option>
            {Object.entries(studioPostStatusLabels).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
          <select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} className={clsx(inputClass, 'w-[155px] mobile:flex-1')} aria-label="Trier les publications">
            {sortOptions.map(([key, label]) => (
              <option key={key} value={key}>Tri : {label}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setOrder(order === 'desc' ? 'asc' : 'desc')}
            className="h-[40px] px-[12px] rounded-[9px] bg-btnSimple text-[13px] font-[800] text-newTextColor flex items-center gap-[6px]"
            title="Inverser l’ordre"
          >
            {order === 'desc' ? 'Décroissant' : 'Croissant'}
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" className={order === 'asc' ? 'rotate-180' : ''}>
              <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <div className="flex items-center rounded-[9px] border border-newTableBorder overflow-hidden bg-newBgColorInner" aria-label="Mode d’affichage">
            {([
              ['gallery', 'Galerie'],
              ['table', 'Tableau'],
            ] as const).map(([key, label]) => (
              <button
                type="button"
                key={key}
                onClick={() => setViewMode(key)}
                className={clsx(
                  'h-[38px] px-[11px] text-[12px] font-[800] whitespace-nowrap',
                  viewMode === key ? 'bg-[#00a884] text-white' : 'text-textItemBlur hover:text-newTextColor hover:bg-boxHover'
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {postsQuery.error && <StudioErrorState error={postsQuery.error} onRetry={() => postsQuery.mutate()} />}

      {!postsQuery.error && !posts.length && (
        <StudioEmptyState
          title="Aucune publication ne correspond"
          description="Ajustez la recherche, la période ou les filtres. Aucune donnée fictive n’est affichée."
        />
      )}

      {!!posts.length && (
        <>
          <div className="flex items-center justify-between gap-[10px] text-[13px] text-textItemBlur">
            <span><strong className="text-newTextColor">{total}</strong> publication(s) trouvée(s)</span>
            <span>Page {page + 1} / {pages}</span>
          </div>
          {viewMode === 'gallery' ? (
            <div className="grid grid-cols-3 tablet:grid-cols-2 mobile:grid-cols-1 gap-[14px]">
              {posts.map((post) => {
                const integration = integrationById.get(post.integrationId);
                return (
                  <button
                    type="button"
                    key={post.key}
                    data-testid="studio-publication-card"
                    onClick={() => setSelectedKey(post.key)}
                    className="rounded-[16px] border border-newTableBorder bg-newBgColor overflow-hidden text-start transition-all hover:border-[#00a884]/55 hover:shadow-menu flex flex-col min-h-full"
                  >
                  <div className="relative">
                    <PostThumb post={post} large className="rounded-none border-0 aspect-[16/9]" />
                    <div className="absolute start-[10px] top-[10px] flex gap-[6px]">
                      <StudioPostStatusBadge status={post.status} small />
                    </div>
                  </div>
                  <div className="p-[13px] flex flex-col flex-1 gap-[9px] min-w-0">
                    <div className="flex items-center gap-[7px] min-w-0">
                      <NetworkBadge network={post.network || integration?.identifier} />
                      <span className="text-[12px] text-textItemBlur truncate">{integration?.name || 'Compte inconnu'}</span>
                      <StudioMetricsStatusBadge status={post.metricsStatus} date={post.metricsUpdatedAt || post.capturedAt} />
                    </div>
                    <div className="text-[15px] leading-[1.35] font-[800] text-newTextColor line-clamp-2 min-h-[40px]">
                      {post.title || post.text || 'Publication sans texte'}
                    </div>
                    <div className="text-[12px] text-textItemBlur">{formatDateTime(post.publishedAt)}</div>
                    <PostMetricsInline post={post} className="mt-auto" keys={['views', 'likes', 'comments', 'engagementRate']} />
                  </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-[15px] border border-newTableBorder bg-newBgColor overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] border-collapse text-start">
                  <thead className="bg-newTableHeader text-[11px] uppercase tracking-[0.06em] text-textItemBlur">
                    <tr>
                      <th className="text-start px-[13px] py-[11px] font-[800]">Publication</th>
                      <th className="text-start px-[13px] py-[11px] font-[800]">Réseau / projet</th>
                      <th className="text-start px-[13px] py-[11px] font-[800]">Date</th>
                      <th className="text-start px-[13px] py-[11px] font-[800]">Statut</th>
                      <th className="text-end px-[13px] py-[11px] font-[800]">Vues</th>
                      <th className="text-end px-[13px] py-[11px] font-[800]">J’aime</th>
                      <th className="text-end px-[13px] py-[11px] font-[800]">Commentaires</th>
                      <th className="text-end px-[13px] py-[11px] font-[800]">Engagement</th>
                    </tr>
                  </thead>
                  <tbody>
                    {posts.map((post) => {
                      const integration = integrationById.get(post.integrationId);
                      return (
                        <tr
                          key={post.key}
                          data-testid="studio-publication-row"
                          onClick={() => setSelectedKey(post.key)}
                          className="border-t border-newTableBorder cursor-pointer transition-colors hover:bg-boxHover/60"
                        >
                          <td className="px-[13px] py-[10px] max-w-[330px]">
                            <div className="flex items-center gap-[10px] min-w-0">
                              <PostThumb post={post} className="w-[54px] h-[54px] shrink-0" />
                              <div className="min-w-0">
                                <div className="text-[13px] font-[800] text-newTextColor truncate">
                                  {post.title || post.text || 'Publication sans texte'}
                                </div>
                                <div className="text-[11px] text-textItemBlur truncate mt-[2px]">
                                  {integration?.name || 'Compte inconnu'}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-[13px] py-[10px]">
                            <div className="flex items-center gap-[6px] whitespace-nowrap">
                              <NetworkBadge network={post.network || integration?.identifier} />
                              <span className="text-[12px] text-textItemBlur">{post.customer?.name || 'Tous projets'}</span>
                            </div>
                          </td>
                          <td className="px-[13px] py-[10px] text-[12px] text-textItemBlur whitespace-nowrap">
                            {formatDateTime(post.publishedAt)}
                          </td>
                          <td className="px-[13px] py-[10px] whitespace-nowrap">
                            <div className="flex flex-col gap-[4px] items-start">
                              <StudioPostStatusBadge status={post.status} small />
                              <StudioMetricsStatusBadge status={post.metricsStatus} date={post.metricsUpdatedAt || post.capturedAt} />
                            </div>
                          </td>
                          {(['views', 'likes', 'comments', 'engagementRate'] as const).map((metric) => (
                            <td key={metric} className="px-[13px] py-[10px] text-end text-[13px] font-[800] text-newTextColor whitespace-nowrap">
                              <StudioMetricValue metric={metric} value={post.metrics?.[metric]} status={post.metricsStatus} />
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex items-center justify-center gap-[10px]">
            <StudioButton disabled={page <= 0 || postsQuery.isLoading} onClick={() => setPage((current) => Math.max(0, current - 1))}>
              Précédent
            </StudioButton>
            <span className="text-[13px] font-[800] text-textItemBlur">{page + 1} / {pages}</span>
            <StudioButton disabled={page + 1 >= pages || postsQuery.isLoading} onClick={() => setPage((current) => current + 1)}>
              Suivant
            </StudioButton>
          </div>
        </>
      )}

      {postsQuery.isLoading && !!postsQuery.data && (
        <div className="fixed bottom-[18px] end-[18px] rounded-full bg-newBgColorInner border border-newTableBorder px-[12px] py-[8px] text-[12px] font-[800] text-textItemBlur shadow-menu z-[120]">
          Chargement…
        </div>
      )}

      <StudioPostDetailDrawer
        postKey={selectedKey}
        integration={selectedPost ? integrationById.get(selectedPost.integrationId) : undefined}
        onClose={() => setSelectedKey(null)}
      />
    </StudioPage>
  );
};
