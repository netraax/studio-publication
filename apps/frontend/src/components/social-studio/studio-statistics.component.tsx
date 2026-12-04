'use client';

import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { useIntegrationList } from '@gitroom/frontend/components/launches/helpers/use.integration.list';
import {
  useStudioAdvanced,
  useStudioProjectComparisons,
} from '@gitroom/frontend/components/social-studio/studio-api';
import { useStudioProject } from '@gitroom/frontend/components/social-studio/studio.project.context';
import {
  StudioFiltersBar,
  StudioFilterValue,
} from '@gitroom/frontend/components/social-studio/studio.filters';
import {
  compactNumber,
  networkDisplayName,
  StudioIntegration,
  StudioMetricKey,
  studioMetricLabels,
} from '@gitroom/frontend/components/social-studio/studio.types';
import {
  KpiCard,
  StudioCard,
  StudioEmptyState,
  StudioErrorState,
  StudioHeader,
  StudioMetricValue,
  StudioPage,
  StudioPageSkeleton,
} from '@gitroom/frontend/components/social-studio/studio.ui';
import { StudioPostListItem } from '@gitroom/frontend/components/social-studio/studio-posts.shared';

const dayNames = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const bestMetrics: StudioMetricKey[] = ['views', 'likes', 'comments', 'engagementRate'];


const sumAdvancedMetric = (
  rows: Array<{ views: number | null }> | undefined
) => {
  let found = false;
  const value = (rows || []).reduce((all, row) => {
    if (typeof row.views === 'number') {
      found = true;
      return all + row.views;
    }
    return all;
  }, 0);
  return found ? value : null;
};

const orderedRows = <T extends { key: number }>(rows: T[], max: number) => {
  const map = new Map(rows.map((row) => [row.key, row]));
  return Array.from({ length: max }, (_, index) => map.get(index)).filter(Boolean) as T[];
};

export const StudioStatisticsComponent = () => {
  const { customerId, selectedCustomer, customers } = useStudioProject();
  const integrationsQuery = useIntegrationList();
  const [filters, setFilters] = useState<StudioFilterValue>({ period: '30', network: '', integrationId: '' });
  const [metric, setMetric] = useState<StudioMetricKey>('views');
  const query = useMemo(
    () => ({
      ...filters,
      customerId: customerId === 'all' ? undefined : customerId,
    }),
    [filters, customerId]
  );
  const advanced = useStudioAdvanced(query);
  const projectComparisons = useStudioProjectComparisons(customers, query);
  const integrations = useMemo(() => (integrationsQuery.data || []) as StudioIntegration[], [integrationsQuery.data]);
  const integrationById = useMemo(
    () => new Map(integrations.map((integration) => [integration.id, integration])),
    [integrations]
  );

  const dayRows = useMemo(() => orderedRows(advanced.data?.byDayOfWeek || [], 7), [advanced.data]);
  const hourRows = useMemo(() => orderedRows(advanced.data?.byHour || [], 24), [advanced.data]);
  const maxDayViews = Math.max(1, ...(dayRows.map((row) => row.views || 0)));
  const maxHourViews = Math.max(1, ...(hourRows.map((row) => row.views || 0)));

  if ((advanced.isLoading && !advanced.data) || integrationsQuery.isLoading) {
    return <StudioPageSkeleton />;
  }

  if (advanced.error) {
    return (
      <StudioPage>
        <StudioErrorState error={advanced.error} onRetry={() => advanced.mutate()} />
      </StudioPage>
    );
  }

  const networkRows = advanced.data?.byNetwork || [];
  const sumMetric = (key: 'views' | 'likes' | 'comments' | 'shares') => {
    let found = false;
    const value = networkRows.reduce((all, row) => {
      if (typeof row[key] === 'number') {
        found = true;
        return all + row[key]!;
      }
      return all;
    }, 0);
    return found ? value : null;
  };
  const measuredTotals = {
    views: sumMetric('views'),
    likes: sumMetric('likes'),
    comments: sumMetric('comments'),
    shares: sumMetric('shares'),
  };
  const engagementPosts = networkRows.reduce(
    (all, row) => all + (typeof row.engagementRate === 'number' ? row.posts : 0),
    0
  );
  const engagementRate = engagementPosts
    ? networkRows.reduce(
        (all, row) => all + (typeof row.engagementRate === 'number' ? row.engagementRate * row.posts : 0),
        0
      ) / engagementPosts
    : null;

  return (
    <StudioPage>
      <StudioHeader
        eyebrow="Studio Publication"
        title="Statistiques"
        description={
          selectedCustomer
            ? `Analyse réelle et agrégée du projet ${selectedCustomer.name}.`
            : 'Analyse réelle et agrégée de tous les projets.'
        }
      />

      <StudioFiltersBar value={filters} onChange={setFilters} integrations={integrations} />

      {!!advanced.data?.volumeWarning && (
        <div className="rounded-[12px] border border-[#f2a600]/25 bg-[#f2a600]/10 px-[14px] py-[11px] text-[13px] text-[#f2c14e]">
          Moins de 5 publications disposent de relevés valides : les tendances affichées restent indicatives et ne doivent pas être extrapolées.
        </div>
      )}

      <div className="grid grid-cols-4 tablet:grid-cols-2 mobile:grid-cols-1 gap-[12px]">
        <KpiCard label="Publications analysées" value={compactNumber(advanced.data?.periodPosts || 0)} hint="Volumétrie réelle sur la période" accent />
        <KpiCard
          label="Vues cumulées"
          value={<StudioMetricValue metric="views" value={measuredTotals.views} status={measuredTotals.views === null ? 'unavailable' : 'ok'} />}
          hint="Les relevés absents ne sont pas convertis en zéro"
        />
        <KpiCard
          label="Engagement moyen"
          value={<StudioMetricValue metric="engagementRate" value={engagementRate} status={engagementRate === null ? 'unavailable' : 'ok'} />}
          hint="Moyenne des publications avec métrique exploitable"
        />
        <KpiCard
          label="Réseaux actifs"
          value={compactNumber(networkRows.filter((row) => row.posts > 0).length)}
          hint="Comptes ayant publié dans la sélection"
        />
      </div>

      {customers.length > 1 && customerId === 'all' && (
        <StudioCard
          title="Comparaison entre projets"
          description="Volumétrie et vues réelles agrégées sur la même période et les mêmes filtres réseau."
        >
          {projectComparisons.isLoading && !projectComparisons.data ? (
            <div className="text-[13px] text-textItemBlur">Chargement des comparaisons…</div>
          ) : (
            <div className="grid grid-cols-3 tablet:grid-cols-2 mobile:grid-cols-1 gap-[9px]">
              {(projectComparisons.data || []).map((comparison) => {
                const views = sumAdvancedMetric(comparison.data?.byNetwork);
                return (
                  <div key={comparison.customer.id} className="rounded-[12px] border border-newTableBorder bg-newBgColorInner/55 p-[11px]">
                    <div className="text-[14px] font-[800] text-newTextColor truncate">{comparison.customer.name}</div>
                    {comparison.error ? (
                      <div className="text-[12px] text-[#f2c14e] mt-[6px]">{comparison.error}</div>
                    ) : (
                      <div className="flex items-end justify-between gap-[8px] mt-[8px]">
                        <div>
                          <div className="text-[19px] font-[900] text-newTextColor">{comparison.data?.periodPosts || 0}</div>
                          <div className="text-[10px] uppercase tracking-[0.06em] font-[800] text-textItemBlur">publications</div>
                        </div>
                        <div className="text-end">
                          <div className="text-[19px] font-[900] text-newTextColor">
                            <StudioMetricValue metric="views" value={views} status={views === null ? 'unavailable' : 'ok'} />
                          </div>
                          <div className="text-[10px] uppercase tracking-[0.06em] font-[800] text-textItemBlur">vues mesurées</div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </StudioCard>
      )}

      <StudioCard
        title="Meilleures publications"
        description="Classement calculé sur les relevés disponibles, avec repli sur les métriques réseau supportées."
        actions={
          <div className="flex flex-wrap gap-[5px]">
            {bestMetrics.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setMetric(key)}
                className={clsx(
                  'h-[30px] px-[9px] rounded-[7px] text-[11px] font-[800]',
                  metric === key ? 'bg-[#00a884] text-white' : 'bg-btnSimple text-textItemBlur hover:text-newTextColor'
                )}
              >
                {studioMetricLabels[key]}
              </button>
            ))}
          </div>
        }
      >
        {!(advanced.data?.bestPosts || []).length ? (
          <StudioEmptyState compact title="Aucun classement disponible" description="Il n’existe pas encore assez de relevés valides pour classer les publications." />
        ) : (
          <div className="grid grid-cols-2 mobile:grid-cols-1 gap-[10px]">
            {advanced.data!.bestPosts.slice(0, 6).map((post, index) => (
              <StudioPostListItem
                key={post.key}
                rank={index + 1}
                post={post}
                integration={integrationById.get(post.integrationId)}
                metric={metric}
                href={`/studio/publications?post=${encodeURIComponent(post.key)}`}
              />
            ))}
          </div>
        )}
      </StudioCard>

      <div className="grid grid-cols-2 tablet:grid-cols-1 gap-[16px]">
        <StudioCard title="Performance par jour" description="Moyenne observée selon le jour de publication ; les échantillons insuffisants sont estompés.">
          {!dayRows.length ? (
            <StudioEmptyState compact title="Aucune donnée par jour" description="Aucune publication mesurable sur la période." />
          ) : (
            <div className="flex flex-col gap-[8px]">
              {dayRows.sort((a, b) => (a.key + 6) % 7 - ((b.key + 6) % 7)).map((row) => {
                const width = Math.max(4, Math.round(((row.views || 0) / maxDayViews) * 100));
                return (
                  <div key={row.key} className={clsx('grid grid-cols-[92px_1fr_86px] mobile:grid-cols-[74px_1fr_70px] items-center gap-[9px]', !row.sufficient && 'opacity-55')}>
                    <span className="text-[12px] font-[800] text-newTextColor">{dayNames[row.key] || `Jour ${row.key}`}</span>
                    <div className="h-[27px] rounded-[8px] bg-newBgColorInner overflow-hidden relative">
                      <div className="h-full rounded-[8px] bg-gradient-to-r from-[#008f73] to-[#00c896]" style={{ width: `${width}%` }} />
                      <span className="absolute inset-0 flex items-center px-[8px] text-[11px] font-[800] text-white mix-blend-difference">
                        {row.views === null || typeof row.views === 'undefined' ? 'Indisponible' : compactNumber(row.views)}
                      </span>
                    </div>
                    <span className="text-[11px] text-textItemBlur text-end">{row.posts} pub.</span>
                  </div>
                );
              })}
              <div className="text-[11px] text-textItemBlur">Échantillon faible : moins de 3 publications mesurables.</div>
            </div>
          )}
        </StudioCard>

        <StudioCard title="Performance par heure" description="Distribution horaire des publications et de leurs vues moyennes.">
          {!hourRows.length ? (
            <StudioEmptyState compact title="Aucune donnée horaire" description="Aucune publication mesurable sur la période." />
          ) : (
            <div className="grid grid-cols-6 mobile:grid-cols-4 gap-[6px]">
              {Array.from({ length: 24 }, (_, hour) => {
                const row = hourRows.find((item) => item.key === hour);
                const strength = row ? Math.max(0.08, (row.views || 0) / maxHourViews) : 0;
                return (
                  <div
                    key={hour}
                    className={clsx('rounded-[9px] border border-newTableBorder p-[7px] min-h-[57px]', !row?.sufficient && 'opacity-60')}
                    style={{ backgroundColor: row ? `rgba(0, 168, 132, ${0.08 + strength * 0.45})` : 'rgba(30,29,29,0.35)' }}
                    title={row ? `${row.posts} publication(s), ${row.views === null ? 'vues indisponibles' : `${compactNumber(row.views)} vues`}` : 'Aucune publication'}
                  >
                    <div className="text-[11px] font-[900] text-newTextColor">{hour}h</div>
                    <div className="text-[10px] text-textItemBlur mt-[4px]">{row?.posts || 0} pub.</div>
                    <div className="text-[10px] text-textItemBlur">{row?.views === null || typeof row?.views === 'undefined' ? '—' : compactNumber(row.views)} vues</div>
                  </div>
                );
              })}
            </div>
          )}
        </StudioCard>
      </div>

      <div className="grid grid-cols-[1.2fr_0.8fr] tablet:grid-cols-1 gap-[16px]">
        <StudioCard title="Comparaison par réseau" description="Agrégats réels par compte/réseau connecté.">
          {!(advanced.data?.byNetwork || []).some((row) => row.posts > 0) ? (
            <StudioEmptyState compact title="Aucun réseau mesurable" description="Les statistiques apparaîtront lorsque des publications synchronisées existeront." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-start">
                <thead>
                  <tr className="text-[11px] uppercase tracking-[0.06em] text-textItemBlur border-b border-newTableBorder">
                    <th className="text-start py-[9px] font-[800]">Compte</th>
                    <th className="text-end py-[9px] font-[800]">Publications</th>
                    <th className="text-end py-[9px] font-[800]">Vues</th>
                    <th className="text-end py-[9px] font-[800]">J’aime</th>
                    <th className="text-end py-[9px] font-[800]">Commentaires</th>
                    <th className="text-end py-[9px] font-[800]">Engagement</th>
                  </tr>
                </thead>
                <tbody>
                  {advanced.data!.byNetwork.filter((row) => row.posts > 0).map((row) => (
                    <tr key={row.network} className="border-b border-newTableBorder/60 last:border-0">
                      <td className="py-[10px] text-[13px] font-[800] text-newTextColor">
                        {networkDisplayName(row.network)}
                        <div className="text-[11px] font-[500] text-textItemBlur">Agrégat réseau</div>
                      </td>
                      <td className="py-[10px] text-end text-[13px] text-newTextColor">{row.posts}</td>
                      {(['views', 'likes', 'comments', 'engagementRate'] as const).map((key) => (
                        <td key={key} className="py-[10px] text-end text-[13px] text-newTextColor">
                          <StudioMetricValue metric={key} value={row[key]} status="ok" />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </StudioCard>

        <StudioCard title="Comparaisons par âge" description="Évolution attendue après 24 h, 48 h, 7 jours, 14 jours et 30 jours.">
          {!(advanced.data?.ageComparisons || []).some((item) => item.available) ? (
            <StudioEmptyState
              compact
              title="Historique encore insuffisant"
              description={advanced.data?.ageComparisons?.[0]?.note || 'Les comparaisons par âge deviendront disponibles lorsque plusieurs relevés espacés dans le temps seront synchronisés.'}
            />
          ) : (
            <div className="flex flex-col gap-[9px]">
              {advanced.data!.ageComparisons.map((comparison) => (
                <div key={comparison.days} className="rounded-[11px] border border-newTableBorder bg-newBgColorInner p-[10px]">
                  <div className="text-[13px] font-[800] text-newTextColor">Après {comparison.days} jour(s)</div>
                  <div className="text-[12px] text-textItemBlur mt-[3px]">
                    {comparison.note || `${comparison.posts || 0} publication(s) comparable(s)`}
                  </div>
                </div>
              ))}
            </div>
          )}
        </StudioCard>
      </div>
    </StudioPage>
  );
};
