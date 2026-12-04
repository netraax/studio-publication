import { Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { AnalyticsRepository } from '@gitroom/nestjs-libraries/database/prisma/analytics/analytics.repository';
import { IntegrationRepository } from '@gitroom/nestjs-libraries/database/prisma/integrations/integration.repository';
import { IntegrationManager } from '@gitroom/nestjs-libraries/integrations/integration.manager';
import { RefreshIntegrationService } from '@gitroom/nestjs-libraries/integrations/refresh.integration.service';
import { timer } from '@gitroom/helpers/utils/timer';
import { stripHtmlValidation } from '@gitroom/helpers/utils/strip.html.validation';
import { StudioAnalyticsQueryDto, StudioPostsQueryDto } from '@gitroom/nestjs-libraries/dtos/analytics/studio.analytics.dto';

dayjs.extend(utc);

const metricKeys = [
    'views',
    'likes',
    'comments',
    'shares',
    'saves',
    'reach',
    'impressions',
    'engagementRate',
    'follows',
    'totalTimeWatched',
    'averageTimeWatched',
    'clicks',
];

type MetricKey = (typeof metricKeys)[number];
const emptyMetrics = () => Object.fromEntries(metricKeys.map((key) => [key, null]));
const findMetric = (metrics: any[] | null | undefined, names: string[]) => {
    const metric = (metrics || []).find((item) => names.includes(String(item?.type || '')));
    const value = Number(metric?.value);
    return metric && Number.isFinite(value) ? value : null;
};
const normalizeMetrics = (metrics: any[] | null | undefined) => ({
    ...emptyMetrics(),
    views: findMetric(metrics, ['views', 'viewers']),
    likes: findMetric(metrics, ['likes', 'reactions']),
    comments: findMetric(metrics, ['comments']),
    shares: findMetric(metrics, ['shares']),
    saves: findMetric(metrics, ['saves']),
    reach: findMetric(metrics, ['reach']),
    impressions: findMetric(metrics, ['impressions']),
    engagementRate: findMetric(metrics, ['engagementRate']),
    follows: findMetric(metrics, ['follows']),
    totalTimeWatched: findMetric(metrics, ['totalTimeWatched']),
    averageTimeWatched: findMetric(metrics, ['averageTimeWatched']),
    clicks: findMetric(metrics, ['clicks']),
});
const validDate = (value?: string | Date | null) => {
    if (!value)
        return undefined;
    const date = dayjs(value);
    return date.isValid() ? date.toDate() : undefined;
};
const cleanText = (value?: string | null) => Array.from(stripHtmlValidation('normal', value || '', true)).join('').trim();
const postKey = (row: any) => `${row.integrationId}:${row.remotePostId}`;
const latestByPost = (rows: any[]) => {
    const map = new Map();
    for (const row of rows) {
        const key = postKey(row);
        if (!map.has(key))
            map.set(key, row);
    }
    return [...map.values()];
};
const sum = (rows: any[], key: MetricKey) => {
    let value = 0;
    let found = false;
    for (const row of rows) {
        const current = row[key] ?? row.metrics?.[key];
        if (typeof current === 'number' && Number.isFinite(current)) {
            value += current;
            found = true;
        }
    }
    return found ? value : null;
};
const average = (rows: any[], key: MetricKey) => {
    const values = rows
        .map((row) => row[key] ?? row.metrics?.[key])
        .filter((value) => typeof value === 'number' && Number.isFinite(value));
    return values.length ? values.reduce((all, value) => all + value, 0) / values.length : null;
};
const periodFor = (query: StudioAnalyticsQueryDto) => {
    const now = dayjs().utc();
    const custom = query.period === 'custom' || query.start || query.end;
    if (custom) {
        const start = validDate(query.start) || now.subtract(29, 'day').startOf('day').toDate();
        const endInput = validDate(query.end) || now.toDate();
        return {
            key: 'custom',
            start,
            end: dayjs(endInput).isBefore(now) ? endInput : now.toDate(),
        };
    }
    const days = query.period === 'today' ? 1 : Number(query.period || 30);
    const safeDays = [1, 7, 30, 90].includes(days) ? days : 30;
    return {
        key: String(safeDays),
        start: now.subtract(safeDays - 1, 'day').startOf('day').toDate(),
        end: now.toDate(),
    };
};
const rowDate = (row: any) => validDate(row.remoteSentAt) ||
    validDate(row.remoteCreatedAt) ||
    validDate(row.publishDate) ||
    validDate(row.publishedAt) ||
    validDate(row.capturedAt);
const mediaOf = (row: any, local?: any) => {
    const videoPath = (value?: string) => /\.(mp4|mov|webm|m4v)(\?|#|$)/i.test(value || '');
    const ephemeralUrl = (value?: string) => /trycloudflare\.com/i.test(value || '');
    try {
        const localMedia = JSON.parse(local?.image || '[]')?.[0];
        const localPath = localMedia?.path || '';
        const localThumbnail = localMedia?.thumbnail || '';
        if ((localPath || localThumbnail) && !ephemeralUrl(localPath) && !ephemeralUrl(localThumbnail)) {
            const video = videoPath(localPath);
            return {
                thumbnail: localThumbnail || (!video ? localPath : ''),
                source: localPath || localThumbnail,
                type: video ? 'video' : 'image',
            };
        }
    }
    catch (err: any) {}
    const remoteAsset = row.media?.assets?.[0] || row.media?.[0];
    const remoteThumbnail = remoteAsset?.thumbnail && !ephemeralUrl(String(remoteAsset.thumbnail)) ? remoteAsset.thumbnail : '';
    const remoteSource = remoteAsset?.source && !ephemeralUrl(String(remoteAsset.source)) ? remoteAsset.source : '';
    if (remoteThumbnail || remoteSource) {
        const source = remoteSource || remoteThumbnail;
        const video = remoteAsset.type === 'video' || videoPath(source);
        return {
            thumbnail: video ? remoteThumbnail : remoteThumbnail || source,
            source,
            type: video ? 'video' : remoteAsset.type || 'image',
        };
    }
    return { thumbnail: '', source: '', type: 'video' };
};
@Injectable()
export class StudioAnalyticsService {
  constructor(
    private _analyticsRepository: AnalyticsRepository,
    private _integrationRepository: IntegrationRepository,
    private _integrationManager: IntegrationManager,
    private _refreshIntegrationService: RefreshIntegrationService
  ) {}


    async syncAllOrganizations(trigger = 'schedule') {
        const integrations = await this._integrationRepository.getSocialIntegrationsWithTokens();
        const results = [];
        for (const integration of integrations) {
            results.push(await this.syncIntegration(integration, trigger));
        }
        return results;
    }
    async syncOrganization(organizationId: string, trigger = 'manual', integrationId?: string, customerId?: string) {
        const integrations = (await this._integrationRepository.getSocialIntegrationsWithTokens(organizationId)).filter((integration) => (!integrationId || integration.id === integrationId) &&
            (!customerId || integration.customerId === customerId));
        const results = [];
        for (const integration of integrations) {
            results.push(await this.syncIntegration(integration, trigger));
        }
        return { results };
    }
    private async syncIntegration(integration: any, trigger: string) {
        const provider = this._integrationManager.getSocialIntegration(integration.providerIdentifier);
        const network = provider?.analyticsNetwork?.() || integration.providerIdentifier;
        const run = await this._analyticsRepository.createRun({
            organizationId: integration.organizationId,
            integrationId: integration.id,
            trigger,
        });
        const summary: any = { network, channelMetrics: 0, posts: 0, releaseUrlsUpdated: 0, unsupported: [] };
        try {
            if (!provider?.analytics && !provider?.postsAnalytics) {
                summary.unsupported.push('analytics');
                await this._analyticsRepository.finishRun(run.id, 'unsupported', summary);
                return { integrationId: integration.id, network, status: 'unsupported' };
            }
            let usable = integration;
            if (dayjs(integration.tokenExpiration).isBefore(dayjs()) && !provider.noRefreshBeforeCall) {
                const refreshed = await this._refreshIntegrationService.refresh(integration);
                if (!refreshed)
                    throw new Error('Impossible de rafraîchir le token du compte');
                usable = { ...integration, token: refreshed.accessToken };
                if (provider.refreshWait)
                    await timer(10000);
            }
            if (provider.analytics) {
                try {
                    const channelMetrics = await provider.analytics(usable.internalId, usable.token, 30);
                    await this._analyticsRepository.createChannelSnapshot({
                        organizationId: integration.organizationId,
                        integrationId: integration.id,
                        syncRunId: run.id,
                        network,
                        metricsStatus: channelMetrics?.length ? 'ok' : 'unavailable',
                        metrics: channelMetrics || null,
                        metricsUpdatedAt: new Date(),
                    });
                    summary.channelMetrics = channelMetrics?.length || 0;
                }
                catch (err: any) {
                    await this._analyticsRepository.createChannelSnapshot({
                        organizationId: integration.organizationId,
                        integrationId: integration.id,
                        syncRunId: run.id,
                        network,
                        metricsStatus: 'error',
                        metrics: null,
                        error: err?.message || 'Erreur de récupération',
                    });
                    summary.channelError = err?.message || 'Erreur de récupération';
                }
            }
            else {
                summary.unsupported.push('channelAnalytics');
            }
            if (provider.postsAnalytics) {
                try {
                    const remotePosts = await provider.postsAnalytics(usable.internalId, usable.token, 100);
                    const localPosts = await this._analyticsRepository.localPosts(integration.organizationId);
                    const localByRelease = new Map(localPosts.filter((post) => post.releaseId).map((post) => [post.releaseId, post]));
                    for (const remote of remotePosts) {
                        const local = localByRelease.get(remote.remotePostId);
                        const normalized = normalizeMetrics(remote.metrics);
                        const metricsStatus = remote.error
                            ? 'error'
                            : remote.metrics === null
                                ? 'unavailable'
                                : remote.metrics.length
                                    ? 'ok'
                                    : 'unsupported';
                        if (local && remote.externalLink) {
                            summary.releaseUrlsUpdated += await this._analyticsRepository.updateMissingReleaseUrl(integration.organizationId, integration.id, remote.remotePostId, remote.externalLink);
                        }
                        await this._analyticsRepository.createPostSnapshot({
                            organizationId: integration.organizationId,
                            integrationId: integration.id,
                            postId: local?.id || null,
                            syncRunId: run.id,
                            remotePostId: remote.remotePostId,
                            network,
                            remoteCreatedAt: validDate(remote.createdAt) || null,
                            remoteSentAt: validDate(remote.sentAt) || null,
                            remoteStatus: remote.status || null,
                            remoteUrl: remote.externalLink || null,
                            text: remote.text || null,
                            media: { assets: remote.assets || [] },
                            metrics: remote.metrics,
                            metricsStatus,
                            metricsUpdatedAt: validDate(remote.metricsUpdatedAt) || null,
                            error: remote.error || null,
                            ...normalized,
                        });
                    }
                    summary.posts = remotePosts.length;
                }
                catch (err: any) {
                    summary.postsError = err?.message || 'Erreur de récupération';
                }
            }
            else {
                summary.unsupported.push('postsAnalytics');
            }
            const status = summary.postsError || summary.channelError ? 'partial' : 'success';
            await this._analyticsRepository.finishRun(run.id, status, summary);
            return { integrationId: integration.id, network, status, ...summary };
        }
        catch (err: any) {
            await this._analyticsRepository.finishRun(run.id, 'error', summary, err?.message || 'Erreur de synchronisation');
            return { integrationId: integration.id, network, status: 'error', error: err?.message || 'Erreur de synchronisation' };
        }
    }
    async syncStatus(organizationId: string) {
        return { runs: await this._analyticsRepository.latestRuns(organizationId, 30) };
    }
    private parseJson(value: any, fallback: any = {}) {
        try {
            return value ? JSON.parse(value) : fallback;
        }
        catch (err: any) {
            return fallback;
        }
    }
    private statusOf(row: any, local?: any) {
        if (local?.state === 'DRAFT')
            return 'draft';
        if (local?.state === 'ERROR')
            return 'error';
        if (local?.state === 'QUEUE') {
            return dayjs(local.publishDate).isAfter(dayjs()) ? 'scheduled' : 'processing';
        }
        if (row.remoteStatus === 'sent' || row.remoteUrl || local?.releaseURL)
            return 'confirmed';
        if (local?.state === 'PUBLISHED')
            return 'transmitted';
        if (row.remoteStatus === 'scheduled')
            return 'scheduled';
        if (row.remoteStatus === 'error')
            return 'error';
        return 'published_remote';
    }
    private async rowsFor(organizationId: string, query: StudioAnalyticsQueryDto) {
        const period = periodFor(query);
        const snapshots = await this._analyticsRepository.postSnapshots(organizationId, {
            integrationId: query.integrationId,
            network: query.network,
            before: period.end,
            take: 10000,
        });
        const integrations = await this._integrationRepository.getIntegrationsList(organizationId);
        const integrationInfo = new Map(integrations.map((integration) => [integration.id, integration]));
        const allowedIntegrationIds = query.customerId
            ? new Set(integrations.filter((integration) => integration.customer?.id === query.customerId).map((integration) => integration.id))
            : null;
        const filteredSnapshots = snapshots.filter((row) => !allowedIntegrationIds || allowedIntegrationIds.has(row.integrationId));
        const localPosts = (await this._analyticsRepository.localPosts(organizationId)).filter((post) => !allowedIntegrationIds || allowedIntegrationIds.has(post.integrationId));
        const localById = new Map(localPosts.map((post) => [post.id, post]));
        const localByRelease = new Map(localPosts.filter((post) => post.releaseId).map((post) => [`${post.integrationId}:${post.releaseId}`, post]));
        const latest = latestByPost(filteredSnapshots).map((row) => {
            const local = (row.postId && localById.get(row.postId)) || localByRelease.get(postKey(row));
            const media = mediaOf(row, local);
            const publishedAt = rowDate(row);
            return {
                key: row.postId || row.remotePostId,
                snapshotId: row.id,
                postId: row.postId || local?.id || null,
                remotePostId: row.remotePostId,
                integrationId: row.integrationId,
                network: row.network,
                customer: integrationInfo.get(row.integrationId)?.customer || null,
                text: cleanText(row.text || local?.content),
                title: local?.title || '',
                publishedAt,
                remoteCreatedAt: row.remoteCreatedAt || null,
                remoteSentAt: row.remoteSentAt || null,
                publishDate: local?.publishDate || null,
                capturedAt: row.capturedAt,
                metricsUpdatedAt: row.metricsUpdatedAt,
                metricsStatus: row.metricsStatus,
                remoteStatus: row.remoteStatus || null,
                localState: local?.state || null,
                status: this.statusOf(row, local),
                url: row.remoteUrl || local?.releaseURL || '',
                thumbnail: media.thumbnail,
                source: media.source,
                mediaType: media.type,
                error: row.error || (local?.state === 'ERROR' ? local?.error : null),
                group: local?.group || null,
                metrics: Object.fromEntries(metricKeys.map((key) => [key, row[key] ?? null])),
                local: local
                    ? {
                        content: cleanText(local.content),
                        publishDate: local.publishDate,
                        state: local.state,
                        releaseId: local.releaseId,
                        releaseURL: local.releaseURL,
                        settings: this.parseJson(local.settings),
                        image: this.parseJson(local.image, []),
                    }
                    : null,
            };
        });
        return { period, rows: latest, snapshots: filteredSnapshots, localPosts, integrations };
    }
    private filteredPeriodRows(rows: any[], period: { start: Date; end: Date }) {
        return rows.filter((row) => {
            const date = rowDate(row);
            return date && date >= period.start && date <= period.end;
        });
    }
    async overview(organizationId: string, query: StudioAnalyticsQueryDto) {
        const { period, rows, snapshots, localPosts, integrations } = await this.rowsFor(organizationId, query);
        const periodRows = this.filteredPeriodRows(rows, period);
        const totals = { posts: periodRows.length };
        for (const key of metricKeys) {
            totals[key] = key === 'engagementRate' || key === 'averageTimeWatched'
                ? average(periodRows, key)
                : sum(periodRows, key);
        }
        const baselineRows = latestByPost(await this._analyticsRepository.postSnapshots(organizationId, {
            integrationId: query.integrationId,
            network: query.network,
            before: period.start,
            take: 10000,
        }));
        const baselineKeys = new Set(baselineRows.map((row) => postKey(row)));
        const canCompare = periodRows.some((row) => baselineKeys.has(`${row.integrationId}:${row.remotePostId}`));
        const comparison = canCompare
            ? {
                available: true,
                note: 'Comparaison calculée uniquement sur les publications déjà synchronisées au début de la période.',
            }
            : { available: false, note: 'Historique de début de période insuffisant : aucune variation affichée.' };
        const channelSnapshots = await this._analyticsRepository.channelSnapshots(organizationId, {
            integrationId: query.integrationId,
            network: query.network,
            before: period.end,
            take: 1000,
        });
        const latestChannel = new Map();
        for (const snapshot of channelSnapshots) {
            if (!latestChannel.has(snapshot.integrationId))
                latestChannel.set(snapshot.integrationId, snapshot);
        }
        const integrationById = new Map(integrations.map((integration) => [integration.id, integration]));
        const networks = Object.values(rows.reduce((all: any, row: any) => {
            const integration: any = integrationById.get(row.integrationId) || {};
            const channel = latestChannel.get(row.integrationId);
            const item = (all[row.integrationId] ||= {
                integrationId: row.integrationId,
                network: row.network,
                name: integration.customName || integration.name || row.network,
                picture: integration.picture || '',
                customer: integration.customer || null,
                connection: {
                    disabled: !!integration.disabled,
                    refreshNeeded: !!integration.refreshNeeded,
                    status: integration.disabled ? 'disabled' : integration.refreshNeeded ? 'refresh_needed' : 'connected',
                },
                channelMetrics: channel?.metrics || null,
                channelMetricsStatus: channel?.metricsStatus || 'not_synced',
                channelMetricsUpdatedAt: channel?.capturedAt || null,
                posts: 0,
                metricValues: {
                    views: [],
                    likes: [],
                    comments: [],
                    shares: [],
                    saves: [],
                },
                engagementValues: [],
                lastSyncAt: row.capturedAt,
            });
            if (!this.filteredPeriodRows([row], period).length)
                return all;
            item.posts += 1;
            for (const metric of ['views', 'likes', 'comments', 'shares', 'saves']) {
                if (typeof row.metrics[metric] === 'number')
                    item.metricValues[metric].push(row.metrics[metric]);
            }
            if (typeof row.metrics.engagementRate === 'number')
                item.engagementValues.push(row.metrics.engagementRate);
            if (row.capturedAt > item.lastSyncAt)
                item.lastSyncAt = row.capturedAt;
            return all;
        }, {})).map((item: any) => ({
            ...item,
            views: item.metricValues.views.length ? item.metricValues.views.reduce((a, b) => a + b, 0) : null,
            likes: item.metricValues.likes.length ? item.metricValues.likes.reduce((a, b) => a + b, 0) : null,
            comments: item.metricValues.comments.length ? item.metricValues.comments.reduce((a, b) => a + b, 0) : null,
            shares: item.metricValues.shares.length ? item.metricValues.shares.reduce((a, b) => a + b, 0) : null,
            saves: item.metricValues.saves.length ? item.metricValues.saves.reduce((a, b) => a + b, 0) : null,
            engagementRate: item.engagementValues.length
                ? item.engagementValues.reduce((a, b) => a + b, 0) / item.engagementValues.length
                : null,
            metricValues: undefined,
            engagementValues: undefined,
        }));
        const represented = new Set(networks.map((item) => item.integrationId));
        for (const integration of integrations) {
            if (integration.type !== 'social' ||
                represented.has(integration.id) ||
                (query.integrationId && integration.id !== query.integrationId) ||
                (query.customerId && integration.customer?.id !== query.customerId) ||
                (query.network && integration.providerIdentifier !== query.network && !integration.providerIdentifier?.includes(query.network))) {
                continue;
            }
            const channel = latestChannel.get(integration.id);
            networks.push({
                integrationId: integration.id,
                network: integration.providerIdentifier?.replace('buffer-', '') || integration.providerIdentifier,
                name: integration.customName || integration.name || integration.providerIdentifier,
                picture: integration.picture || '',
                customer: integration.customer || null,
                connection: {
                    disabled: !!integration.disabled,
                    refreshNeeded: !!integration.refreshNeeded,
                    status: integration.disabled ? 'disabled' : integration.refreshNeeded ? 'refresh_needed' : 'connected',
                },
                channelMetrics: channel?.metrics || null,
                channelMetricsStatus: channel?.metricsStatus || 'not_synced',
                channelMetricsUpdatedAt: channel?.capturedAt || null,
                posts: 0,
                views: null,
                likes: null,
                comments: null,
                shares: null,
                saves: null,
                engagementRate: null,
                lastSyncAt: channel?.capturedAt || null,
            });
        }
        return {
            period,
            totals,
            comparison,
            networks,
            chart: this.chartSeries(snapshots, period),
            postsByDay: this.postsByDay(periodRows),
            latestPosts: [...rows].sort((a, b) => +rowDate(b) - +rowDate(a)).slice(0, 8),
            topPosts: [...rows]
                .filter((row) => row.metricsStatus === 'ok')
                .sort((a, b) => (b.metrics.views || 0) - (a.metrics.views || 0))
                .slice(0, 8),
            operations: this.operations(localPosts, rows, query),
            sync: await this.syncStatus(organizationId),
        };
    }
    private chartSeries(snapshots: any[], period: { start: Date; end: Date }) {
        const inPeriod = snapshots.filter((row) => row.capturedAt >= period.start && row.capturedAt <= period.end);
        const days = new Map();
        for (const row of inPeriod) {
            const day = dayjs(row.capturedAt).format('YYYY-MM-DD');
            days.set(day, [...(days.get(day) || []), row]);
        }
        return [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, values]) => {
            const latest = latestByPost(values);
            const point = { date };
            for (const key of metricKeys) {
                point[key] = key === 'engagementRate' || key === 'averageTimeWatched' ? average(latest, key) : sum(latest, key);
            }
            return point;
        });
    }
    private postsByDay(rows: any[]) {
        const days = new Map();
        for (const row of rows) {
            const date = dayjs(rowDate(row)).format('YYYY-MM-DD');
            const item: any = days.get(date) || { date, total: 0 };
            item.total += 1;
            if (row.network)
                item[row.network] = (item[row.network] || 0) + 1;
            days.set(date, item);
        }
        return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
    }
    private operations(localPosts: any[], rows: any[], query: StudioAnalyticsQueryDto = {}) {
        const scopedPosts = localPosts.filter((post: any) => {
            const network = post.integration?.providerIdentifier || '';
            return (!query.integrationId || post.integrationId === query.integrationId) &&
                (!query.network || network === query.network || network.includes(query.network));
        });
        const rowByPostId = new Map(rows.filter((row) => row.postId).map((row) => [row.postId, row]));
        const enriched = scopedPosts.map((post: any) => ({ post, remote: rowByPostId.get(post.id) }));
        const count = (fn: (item: any) => boolean) => enriched.filter(fn).length;
        return {
            drafts: count(({ post }) => post.state === 'DRAFT'),
            scheduled: count(({ post }) => post.state === 'QUEUE' && dayjs(post.publishDate).isAfter(dayjs())),
            processing: count(({ post }) => post.state === 'QUEUE' && !dayjs(post.publishDate).isAfter(dayjs())),
            transmitted: count(({ post, remote }) => post.state === 'PUBLISHED' && !(remote?.remoteStatus === 'sent' || remote?.remoteUrl || post.releaseURL)),
            confirmed: count(({ post, remote }) => post.state === 'PUBLISHED' && !!(remote?.remoteStatus === 'sent' || remote?.remoteUrl || post.releaseURL)),
            errors: count(({ post }) => post.state === 'ERROR'),
            upcoming: enriched
                .filter(({ post }) => post.state === 'QUEUE' && dayjs(post.publishDate).isAfter(dayjs()))
                .sort((a, b) => +new Date(a.post.publishDate) - +new Date(b.post.publishDate))
                .slice(0, 8)
                .map(({ post }) => ({
                id: post.id,
                content: cleanText(post.content).slice(0, 180),
                publishDate: post.publishDate,
                integrationId: post.integrationId,
                network: post.integration?.providerIdentifier,
            })),
        };
    }
    async listPosts(organizationId: string, query: StudioPostsQueryDto) {
        const { rows, localPosts } = await this.rowsFor(organizationId, query);
        const linkedIds = new Set(rows.filter((row) => row.postId).map((row) => row.postId));
        const localOnly = localPosts
            .filter((post) => !linkedIds.has(post.id))
            .map((post) => {
            const media = mediaOf({}, post);
            return {
                key: post.id,
                postId: post.id,
                remotePostId: post.releaseId || null,
                integrationId: post.integrationId,
                network: post.integration?.providerIdentifier || '',
                text: cleanText(post.content),
                title: post.title || '',
                publishedAt: post.publishDate,
                publishDate: post.publishDate,
                metricsStatus: 'not_synced',
                remoteStatus: null,
                localState: post.state,
                status: post.state === 'DRAFT' ? 'draft' : post.state === 'ERROR' ? 'error' : post.state === 'QUEUE' ? (dayjs(post.publishDate).isAfter(dayjs()) ? 'scheduled' : 'processing') : 'transmitted',
                url: post.releaseURL || '',
                thumbnail: media.thumbnail,
                source: media.source,
                mediaType: media.type,
                error: post.error,
                group: post.group,
                metrics: emptyMetrics(),
            };
        });
        let list = [...rows, ...localOnly];
        if (query.network)
            list = list.filter((row) => row.network === query.network || row.network?.includes(query.network));
        if (query.integrationId)
            list = list.filter((row) => row.integrationId === query.integrationId);
        if (query.status && query.status !== 'all')
            list = list.filter((row) => row.status === query.status);
        if (query.search) {
            const search = query.search.toLowerCase();
            list = list.filter((row) => `${row.text} ${row.title}`.toLowerCase().includes(search));
        }
        const period = periodFor(query);
        if (query.start || query.end || query.period) {
            list = list.filter((row) => {
                const date = rowDate(row);
                return date && date >= period.start && date <= period.end;
            });
        }
        const direction = query.order === 'asc' ? 1 : -1;
        const metric = query.sort === 'likes' ? 'likes' : query.sort === 'engagement' ? 'engagementRate' : 'views';
        list.sort((a, b) => {
            if (query.sort === 'date')
                return (+rowDate(a) - +rowDate(b)) * direction;
            return ((a.metrics[metric] || 0) - (b.metrics[metric] || 0)) * direction;
        });
        const page = query.page || 0;
        const limit = query.limit || 24;
        return {
            posts: list.slice(page * limit, page * limit + limit),
            total: list.length,
            page,
            limit,
            hasMore: (page + 1) * limit < list.length,
        };
    }
    async postDetail(organizationId: string, key: string) {
        const { rows, snapshots, localPosts } = await this.rowsFor(organizationId, {});
        let row: any = rows.find((item) => item.key === key || item.postId === key || item.remotePostId === key);
        if (!row) {
            const local = localPosts.find((post: any) => post.id === key);
            if (local) {
                const media = mediaOf({}, local);
                row = {
                    key: local.id,
                    postId: local.id,
                    remotePostId: local.releaseId || null,
                    integrationId: local.integrationId,
                    network: local.integration?.providerIdentifier || '',
                    customer: local.integration?.customer || null,
                    text: cleanText(local.content),
                    title: local.title || '',
                    publishedAt: local.publishDate,
                    publishDate: local.publishDate,
                    capturedAt: null,
                    metricsUpdatedAt: null,
                    metricsStatus: 'not_synced',
                    remoteStatus: null,
                    localState: local.state,
                    status: this.statusOf({}, local),
                    url: local.releaseURL || '',
                    thumbnail: media.thumbnail,
                    source: media.source,
                    mediaType: media.type,
                    error: local.error,
                    group: local.group,
                    metrics: emptyMetrics(),
                    local: {
                        content: cleanText(local.content),
                        publishDate: local.publishDate,
                        state: local.state,
                        releaseId: local.releaseId,
                        releaseURL: local.releaseURL,
                        settings: this.parseJson(local.settings),
                        image: this.parseJson(local.image, []),
                    },
                };
            }
        }
        if (!row)
            return null;
        const history = snapshots
            .filter((item) => item.integrationId === row.integrationId && item.remotePostId === row.remotePostId)
            .map((item) => ({
            capturedAt: item.capturedAt,
            metricsStatus: item.metricsStatus,
            metricsUpdatedAt: item.metricsUpdatedAt,
            metrics: Object.fromEntries(metricKeys.map((metric) => [metric, item[metric] ?? null])),
        }))
            .sort((a, b) => +new Date(a.capturedAt) - +new Date(b.capturedAt));
        const related = row.group
            ? rows.filter((item) => item.group === row.group && item.key !== row.key)
            : [];
        return { post: row, history, related };
    }
    async advanced(organizationId: string, query: StudioAnalyticsQueryDto) {
        const { rows, snapshots, period } = await this.rowsFor(organizationId, query);
        const valid = rows.filter((row) => row.metricsStatus === 'ok');
        const periodRows = this.filteredPeriodRows(valid, period);
        const bestPosts = [...periodRows].sort((a, b) => (b.metrics.views || 0) - (a.metrics.views || 0)).slice(0, 12);
        const networkNames = [...new Set(periodRows.map((row: any) => row.network).filter(Boolean))].sort();
        const byNetwork = networkNames.map((network) => {
            const items = periodRows.filter((row) => row.network === network);
            return {
                network,
                posts: items.length,
                views: sum(items, 'views'),
                likes: sum(items, 'likes'),
                comments: sum(items, 'comments'),
                shares: sum(items, 'shares'),
                engagementRate: average(items, 'engagementRate'),
            };
        });
        const bucketed = (indexer: (date: Date) => number) => {
            const buckets = new Map();
            for (const row of periodRows) {
                const date = rowDate(row);
                if (!date)
                    continue;
                const key = indexer(date);
                buckets.set(key, [...(buckets.get(key) || []), row]);
            }
            return [...buckets.entries()].map(([key, items]) => ({
                key,
                posts: items.length,
                views: sum(items, 'views'),
                engagementRate: average(items, 'engagementRate'),
                sufficient: items.length >= 3,
            })).sort((a, b) => a.key - b.key);
        };
        return {
            period,
            bestPosts,
            byNetwork,
            byDayOfWeek: bucketed((date) => dayjs(date).day()),
            byHour: bucketed((date) => dayjs(date).hour()),
            ageComparisons: [1, 2, 7, 14, 30].map((days) => {
                const targetMs = days * 24 * 3600 * 1000;
                const toleranceMs = Math.max(6 * 3600 * 1000, targetMs * 0.15);
                const matches = periodRows.map((row) => {
                    const published = rowDate(row);
                    if (!published)
                        return null;
                    const target = +published + targetMs;
                    const history = snapshots.filter((item) => item.integrationId === row.integrationId &&
                        item.remotePostId === row.remotePostId &&
                        item.metricsStatus === 'ok');
                    const closest = history
                        .map((item) => ({ item, distance: Math.abs(+new Date(item.capturedAt) - target) }))
                        .sort((a, b) => a.distance - b.distance)[0];
                    return closest && closest.distance <= toleranceMs ? closest.item : null;
                }).filter(Boolean);
                return {
                    days,
                    available: matches.length > 0,
                    posts: matches.length,
                    views: sum(matches, 'views'),
                    likes: sum(matches, 'likes'),
                    comments: sum(matches, 'comments'),
                    shares: sum(matches, 'shares'),
                    engagementRate: average(matches, 'engagementRate'),
                    note: matches.length
                        ? 'Comparaison calculée sur les relevés réels les plus proches du jalon.'
                        : 'Aucun relevé réel suffisamment proche de ce jalon pour le moment.',
                };
            }),
            volumeWarning: periodRows.length < 5,
            periodPosts: periodRows.length,
        };
    }
    async capabilities(organizationId: string) {
        const integrations = await this._integrationRepository.getIntegrationsList(organizationId);
        return {
            integrations: integrations.map((integration) => {
                const provider = this._integrationManager.getSocialIntegration(integration.providerIdentifier);
                return {
                    id: integration.id,
                    name: integration.customName || integration.name,
                    picture: integration.picture,
                    providerIdentifier: integration.providerIdentifier,
                    network: provider?.analyticsNetwork?.() || integration.providerIdentifier,
                    disabled: integration.disabled,
                    refreshNeeded: integration.refreshNeeded,
                    supportsChannelAnalytics: !!provider?.analytics,
                    supportsPostAnalytics: !!provider?.postAnalytics,
                    supportsBulkPostAnalytics: !!provider?.postsAnalytics,
                };
            }),
        };
    }
}
