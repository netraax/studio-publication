'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useIntegrationList } from '@gitroom/frontend/components/launches/helpers/use.integration.list';
import {
  useStudioCapabilities,
  useStudioOverview,
  useStudioSyncStatus,
} from '@gitroom/frontend/components/social-studio/studio-api';
import { useStudioProject } from '@gitroom/frontend/components/social-studio/studio.project.context';
import {
  StudioFiltersBar,
  StudioFilterValue,
} from '@gitroom/frontend/components/social-studio/studio.filters';
import {
  compactNumber,
  formatDateTime,
  formatStudioMetric,
  networkDisplayName,
  StudioIntegration,
  StudioMetricKey,
  studioMetricLabels,
  studioSyncStatusLabels,
} from '@gitroom/frontend/components/social-studio/studio.types';
import {
  KpiCard,
  NetworkBadge,
  StudioButton,
  StudioCard,
  StudioEmptyState,
  StudioErrorState,
  StudioHeader,
  StudioMetricValue,
  StudioAccountAvatar,
  StudioPage,
  StudioPageSkeleton,
} from '@gitroom/frontend/components/social-studio/studio.ui';
import {
  StudioBarChart,
  StudioLineChart,
} from '@gitroom/frontend/components/social-studio/studio.charts';
import { StudioPostListItem } from '@gitroom/frontend/components/social-studio/studio-posts.shared';

const metricChoices: StudioMetricKey[] = ['views', 'likes', 'comments', 'shares', 'engagementRate'];

const MetricUnavailableHint = ({ comparisonNote }: { comparisonNote?: string }) => (
  <span title={comparisonNote || 'La métrique n’est pas disponible pour cette sélection'}>
    {comparisonNote || 'Valeur non fournie par le réseau'}
  </span>
);

export const SocialStudioComponent = () => {
  const fetch = useFetch();
  const toaster = useToaster();
  const { customerId, selectedCustomer } = useStudioProject();
  const integrationsQuery = useIntegrationList();
  const capabilities = useStudioCapabilities();
  const syncStatus = useStudioSyncStatus();
  const [filterValue, setFilterValue] = useState<StudioFilterValue>({
    period: '30',
    network: '',
    integrationId: '',
  });
  const [chartMetric, setChartMetric] = useState<StudioMetricKey>('views');
  const [syncing, setSyncing] = useState(false);

  const integrations = useMemo(
    () => (integrationsQuery.data || []) as StudioIntegration[],
    [integrationsQuery.data]
  );
  const filters = useMemo(
    () => ({
      period: filterValue.period,
      start: filterValue.start,
      end: filterValue.end,
      network: filterValue.network,
      integrationId: filterValue.integrationId,
      customerId: customerId === 'all' ? undefined : customerId,
    }),
    [filterValue, customerId]
  );
  const overview = useStudioOverview(filters);

  const integrationById = useMemo(
    () => new Map(integrations.map((integration) => [integration.id, integration])),
    [integrations]
  );
  const capabilityById = useMemo(
    () =>
      new Map(
        (capabilities.data?.integrations || []).map((integration) => [
          integration.id,
          integration,
        ])
      ),
    [capabilities.data]
  );
  const networkRows = useMemo(
    () => new Map((overview.data?.networks || []).map((row) => [row.integrationId, row])),
    [overview.data]
  );
  const latestRunByIntegration = useMemo(() => {
    const map = new Map<string, any>();
    for (const run of syncStatus.data?.runs || overview.data?.sync?.runs || []) {
      if (run.integrationId && !map.has(run.integrationId)) {
        map.set(run.integrationId, run);
      }
    }
    return map;
  }, [syncStatus.data, overview.data]);

  const chartPoints = useMemo(
    () =>
      (overview.data?.chart || []).map((point) => ({
        date: point.date,
        value: point[chartMetric],
      })),
    [overview.data, chartMetric]
  );
  const postBars = useMemo(
    () =>
      (overview.data?.postsByDay || []).map((point) => ({
        date: point.date,
        value: Number(point.total) || 0,
      })),
    [overview.data]
  );

  const visibleAccounts = useMemo(() => {
    return integrations.filter((integration) => {
      if (customerId !== 'all' && integration.customer?.id !== customerId) return false;
      if (filterValue.integrationId && integration.id !== filterValue.integrationId) return false;
      if (filterValue.network) {
        const capability = capabilityById.get(integration.id);
        const network = capability?.network || integration.identifier;
        if (network !== filterValue.network && integration.identifier !== filterValue.network) {
          return false;
        }
      }
      return true;
    });
  }, [integrations, customerId, filterValue, capabilityById]);

  const latestRun = useMemo(() => {
    return (syncStatus.data?.runs || overview.data?.sync?.runs || [])[0];
  }, [syncStatus.data, overview.data]);

  const refreshAnalytics = useCallback(async () => {
    setSyncing(true);
    try {
      const suffix = filterValue.integrationId
        ? `?integrationId=${encodeURIComponent(filterValue.integrationId)}`
        : '';
      const response = await fetch(`/studio-analytics/sync${suffix}`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload?.message || 'La synchronisation a échoué');
      }
      await Promise.all([overview.mutate(), syncStatus.mutate()]);
      const results = Array.isArray(payload?.results) ? payload.results : [];
      const errors = results.filter((result: any) => result.status === 'error').length;
      const unsupported = results.filter((result: any) => result.status === 'unsupported').length;
      toaster.show(
        errors
          ? `Synchronisation terminée avec ${errors} erreur(s)`
          : unsupported === results.length && results.length
            ? 'Synchronisation terminée : analytics non pris en charge par ces comptes'
            : 'Synchronisation des analytics terminée',
        errors ? 'warning' : 'success'
      );
    } catch (err: any) {
      toaster.show(err?.message || 'La synchronisation a échoué', 'warning');
    } finally {
      setSyncing(false);
    }
  }, [fetch, filterValue.integrationId, overview, syncStatus, toaster]);

  if (overview.isLoading || integrationsQuery.isLoading) {
    return <StudioPageSkeleton />;
  }

  if (overview.error) {
    return (
      <StudioPage>
        <StudioErrorState error={overview.error} onRetry={() => overview.mutate()} />
      </StudioPage>
    );
  }

  const totals = overview.data?.totals;
  const kpis: Array<{ key?: StudioMetricKey; label: string; value?: number | null; count?: boolean }> = [
    { label: 'Publications', value: totals?.posts || 0, count: true },
    { key: 'views', label: studioMetricLabels.views, value: totals?.views },
    { key: 'likes', label: studioMetricLabels.likes, value: totals?.likes },
    { key: 'comments', label: studioMetricLabels.comments, value: totals?.comments },
    { key: 'shares', label: studioMetricLabels.shares, value: totals?.shares },
    { key: 'saves', label: studioMetricLabels.saves, value: totals?.saves },
    { key: 'engagementRate', label: 'Engagement moyen', value: totals?.engagementRate },
    { key: 'clicks', label: studioMetricLabels.clicks, value: totals?.clicks },
  ];

  return (
    <StudioPage>
      <StudioHeader
        eyebrow="Studio Publication"
        title="Tableau de bord"
        description={
          selectedCustomer
            ? `Vue analytique réelle du projet ${selectedCustomer.name}. Les métriques non fournies restent explicitement indisponibles.`
            : 'Vue analytique réelle de tous les projets. Les métriques non fournies restent explicitement indisponibles.'
        }
        actions={
          <>
            <Link
              href="/studio/publications"
              className="h-[40px] px-[14px] rounded-[9px] bg-btnSimple text-btnText flex items-center text-[13px] font-[800] hover:bg-boxHover"
            >
              Publications
            </Link>
            <StudioButton variant="primary" onClick={refreshAnalytics} loading={syncing}>
              Actualiser
            </StudioButton>
          </>
        }
      />

      <StudioFiltersBar
        value={filterValue}
        onChange={setFilterValue}
        integrations={integrations}
      />

      <div className="grid grid-cols-4 tablet:grid-cols-2 mobile:grid-cols-1 gap-[12px]">
        {kpis.map((kpi, index) => (
          <KpiCard
            key={kpi.label}
            accent={index === 0}
            label={kpi.label}
            value={
              kpi.count ? (
                compactNumber(kpi.value || 0)
              ) : (
                <StudioMetricValue
                  metric={kpi.key!}
                  value={kpi.value}
                  status={kpi.value === null || typeof kpi.value === 'undefined' ? 'unavailable' : 'ok'}
                />
              )
            }
            hint={
              kpi.count ? (
                `${formatDate(overview.data?.period?.start)} — ${formatDate(overview.data?.period?.end)}`
              ) : kpi.value === null || typeof kpi.value === 'undefined' ? (
                <MetricUnavailableHint comparisonNote="Non agrégé : la valeur absente n’est pas comptée comme zéro" />
              ) : (
                'Données réelles synchronisées'
              )
            }
          />
        ))}
      </div>

      {!overview.data?.comparison?.available && (
        <div className="rounded-[12px] border border-[#f2a600]/25 bg-[#f2a600]/10 px-[14px] py-[10px] text-[13px] text-[#f2c14e]">
          {overview.data?.comparison?.note || 'Historique insuffisant : aucune variation fiable n’est affichée.'}
        </div>
      )}

      <div className="grid grid-cols-[1.45fr_0.85fr] tablet:grid-cols-1 gap-[16px]">
        <StudioCard
          title="Évolution des performances"
          description="Choisissez une métrique ; les jours sans relevé conservent une interruption plutôt qu’un zéro."
          actions={
            <div className="flex flex-wrap gap-[5px]">
              {metricChoices.map((metric) => (
                <button
                  type="button"
                  key={metric}
                  onClick={() => setChartMetric(metric)}
                  className={clsx(
                    'h-[30px] px-[9px] rounded-[7px] text-[11px] font-[800]',
                    chartMetric === metric
                      ? 'bg-[#00a884] text-white'
                      : 'bg-btnSimple text-textItemBlur hover:text-newTextColor'
                  )}
                >
                  {studioMetricLabels[metric]}
                </button>
              ))}
            </div>
          }
        >
          <StudioLineChart
            points={chartPoints}
            label={studioMetricLabels[chartMetric]}
            formatValue={(value) => formatStudioMetric(chartMetric, value) || ''}
          />
        </StudioCard>

        <StudioCard
          title="Publications par jour"
          description="Volume réel de publications correspondant aux filtres."
        >
          <StudioBarChart points={postBars} label="Publications" />
          <div className="mt-[14px] rounded-[11px] bg-newBgColorInner p-[12px] text-[12px] leading-[1.5] text-textItemBlur">
            {overview.data?.operations ? (
              <div className="grid grid-cols-3 mobile:grid-cols-2 gap-[8px]">
                <span><strong className="text-newTextColor">{overview.data.operations.drafts}</strong> brouillon(s)</span>
                <span><strong className="text-newTextColor">{overview.data.operations.scheduled}</strong> programmée(s)</span>
                <span><strong className="text-newTextColor">{overview.data.operations.errors}</strong> erreur(s)</span>
                <span><strong className="text-newTextColor">{overview.data.operations.transmitted}</strong> transmise(s)</span>
                <span><strong className="text-newTextColor">{overview.data.operations.confirmed}</strong> confirmée(s)</span>
                <span><strong className="text-newTextColor">{overview.data.operations.processing}</strong> en cours</span>
              </div>
            ) : (
              'Suivi opérationnel indisponible.'
            )}
          </div>
        </StudioCard>
      </div>

      <div className="grid grid-cols-[0.95fr_1.05fr] tablet:grid-cols-1 gap-[16px] items-start">
        <StudioCard
          title="Comptes et réseaux"
          description="État des connexions, capacités analytics et dernier relevé connu."
          actions={
            <Link href="/studio/comptes" className="text-[12px] font-[800] text-[#00c896] hover:underline">
              Gérer
            </Link>
          }
        >
          {!visibleAccounts.length ? (
            <StudioEmptyState
              compact
              title="Aucun compte dans cette sélection"
              description="Associez des comptes à un projet ou élargissez les filtres."
              action={
                <Link href="/studio/comptes" className="text-[13px] font-[800] text-[#00c896]">
                  Ouvrir les connexions
                </Link>
              }
            />
          ) : (
            <div className="flex flex-col gap-[9px] max-h-[462px] overflow-y-auto pr-[2px]">
              {visibleAccounts.map((integration) => {
                const capability = capabilityById.get(integration.id);
                const aggregate = networkRows.get(integration.id);
                const run = latestRunByIntegration.get(integration.id);
                const supported = !!(capability?.supportsBulkPostAnalytics || capability?.supportsPostAnalytics);
                return (
                  <div key={integration.id} className="rounded-[13px] border border-newTableBorder bg-newBgColorInner/55 p-[11px]">
                    <div className="flex items-center gap-[10px] min-w-0">
                      <StudioAccountAvatar
                        src={integration.picture}
                        name={integration.name}
                        size={38}
                        className="rounded-[10px]"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-[14px] font-[800] text-newTextColor truncate">{integration.name}</div>
                        <div className="flex items-center gap-[6px] text-[12px] text-textItemBlur min-w-0">
                          <NetworkBadge network={capability?.network || integration.identifier} />
                          <span className="truncate">{networkDisplayName(capability?.network || integration.identifier)}</span>
                          {!!integration.customer?.name && <span className="truncate">· {integration.customer.name}</span>}
                        </div>
                      </div>
                      <span
                        className={clsx(
                          'rounded-full px-[8px] py-[3px] text-[11px] font-[800] whitespace-nowrap',
                          integration.disabled || integration.refreshNeeded
                            ? 'bg-[#f2a600]/10 text-[#f2c14e]'
                            : supported
                              ? 'bg-[#00a884]/10 text-[#00c896]'
                              : 'bg-btnSimple text-textItemBlur'
                        )}
                      >
                        {integration.refreshNeeded
                          ? 'À reconnecter'
                          : integration.disabled
                            ? 'Désactivé'
                            : supported
                              ? 'Analytics prêts'
                              : 'Analytics limités'}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 mobile:grid-cols-2 gap-[7px] mt-[10px] text-center">
                      <div className="rounded-[9px] bg-newBgColor p-[8px]">
                        <div className="text-[15px] font-[800] text-newTextColor">{aggregate?.posts || 0}</div>
                        <div className="text-[10px] text-textItemBlur">publications</div>
                      </div>
                      {(['views', 'likes', 'engagementRate'] as StudioMetricKey[]).map((metric) => (
                        <div key={metric} className="rounded-[9px] bg-newBgColor p-[8px] min-w-0">
                          <div className="text-[14px] font-[800] text-newTextColor truncate">
                            {aggregate ? (
                              <StudioMetricValue
                                metric={metric}
                                value={aggregate[metric as 'views' | 'likes' | 'engagementRate']}
                                status="ok"
                              />
                            ) : (
                              <span className="text-[11px] text-textItemBlur">Non synchronisé</span>
                            )}
                          </div>
                          <div className="text-[10px] text-textItemBlur truncate">{studioMetricLabels[metric]}</div>
                        </div>
                      ))}
                    </div>
                    <div className="text-[11px] text-textItemBlur mt-[8px] truncate">
                      {run
                        ? `Dernier relevé : ${formatDateTime(run.finishedAt || run.startedAt)} · ${studioSyncStatusLabels[run.status] || run.status}`
                        : 'Aucun relevé de synchronisation enregistré'}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </StudioCard>

        <div className="grid grid-cols-1 gap-[16px]">
          <StudioCard
            title="Dernières publications"
            description="Les plus récentes dans la sélection courante."
            actions={
              <Link href="/studio/publications" className="text-[12px] font-[800] text-[#00c896] hover:underline">
                Tout voir
              </Link>
            }
          >
            {!(overview.data?.latestPosts || []).length ? (
              <StudioEmptyState compact title="Aucune publication trouvée" description="Les publications réelles apparaîtront ici après leur création ou leur synchronisation." />
            ) : (
              <div className="flex flex-col gap-[9px]">
                {overview.data!.latestPosts.slice(0, 4).map((post) => (
                  <StudioPostListItem
                    key={post.key}
                    post={post}
                    integration={integrationById.get(post.integrationId)}
                    href={`/studio/publications?post=${encodeURIComponent(post.key)}`}
                  />
                ))}
              </div>
            )}
          </StudioCard>

          <StudioCard
            title="Meilleures publications"
            description="Classement actuel par vues, uniquement sur les relevés marqués disponibles."
            actions={
              <Link href="/studio/statistiques" className="text-[12px] font-[800] text-[#00c896] hover:underline">
                Statistiques
              </Link>
            }
          >
            {!(overview.data?.topPosts || []).length ? (
              <StudioEmptyState compact title="Aucune mesure exploitable" description="Les publications sans relevé valide ne sont pas classées artificiellement." />
            ) : (
              <div className="flex flex-col gap-[9px]">
                {overview.data!.topPosts.slice(0, 4).map((post, index) => (
                  <StudioPostListItem
                    key={post.key}
                    rank={index + 1}
                    post={post}
                    integration={integrationById.get(post.integrationId)}
                    href={`/studio/publications?post=${encodeURIComponent(post.key)}`}
                  />
                ))}
              </div>
            )}
          </StudioCard>
        </div>
      </div>

      <StudioCard
        title="Suivi opérationnel et synchronisation"
        description="Aucune action de publication n’est déclenchée depuis ce tableau de bord ; Actualiser relève uniquement les analytics."
      >
        <div className="grid grid-cols-[1fr_auto] mobile:grid-cols-1 gap-[16px] items-start">
          <div className="min-w-0">
            <div className="text-[14px] font-[800] text-newTextColor">
              {latestRun
                ? `Dernière synchronisation : ${formatDateTime(latestRun.finishedAt || latestRun.startedAt)}`
                : 'Aucune synchronisation enregistrée'}
            </div>
            <div className="text-[13px] text-textItemBlur mt-[4px]">
              {latestRun
                ? `Statut : ${studioSyncStatusLabels[latestRun.status] || latestRun.status}${latestRun.error ? ` · ${latestRun.error}` : ''}`
                : 'Lancez une actualisation pour créer le premier relevé analytics.'}
            </div>
            {!!overview.data?.operations?.upcoming?.length && (
              <div className="mt-[13px] flex flex-col gap-[7px]">
                <div className="text-[12px] uppercase tracking-[0.08em] font-[800] text-textItemBlur">
                  Prochaines programmations
                </div>
                {overview.data.operations.upcoming.slice(0, 3).map((post) => (
                  <div key={post.id} className="rounded-[10px] bg-newBgColorInner p-[9px] text-[12px] text-textItemBlur">
                    <span className="text-newTextColor font-[700]">{formatDateTime(post.publishDate)}</span> —{' '}
                    {post.content || 'Publication sans texte'}
                  </div>
                ))}
              </div>
            )}
          </div>
          <StudioButton variant="primary" onClick={refreshAnalytics} loading={syncing}>
            Actualiser les analytics
          </StudioButton>
        </div>
      </StudioCard>
    </StudioPage>
  );
};

const formatDate = (value?: string | Date | null) => {
  if (!value) return 'date inconnue';
  const date = new Date(value);
  if (Number.isNaN(+date)) return 'date inconnue';
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(date);
};
