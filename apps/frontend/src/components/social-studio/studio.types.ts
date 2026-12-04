export const studioMetricKeys = [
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
] as const;

export type StudioMetricKey = (typeof studioMetricKeys)[number];
export type StudioMetrics = Record<StudioMetricKey, number | null>;

export interface StudioCustomer {
  id: string;
  name: string;
  logoUrl?: string | null;
  color?: string | null;
  deletedAt?: string | null;
  _count?: {
    integrations?: number;
  };
}

export interface StudioIntegration {
  id: string;
  name: string;
  originalName?: string;
  internalId?: string;
  disabled?: boolean;
  editor?: string;
  picture?: string;
  identifier: string;
  display?: string;
  type?: string;
  inBetweenSteps?: boolean;
  refreshNeeded?: boolean;
  isCustomFields?: boolean;
  isChromeExtension?: boolean;
  customFields?: Array<{
    key: string;
    label: string;
    validation: string;
    defaultValue?: string;
    type: 'text' | 'password';
    hint?: string;
  }>;
  analyticsDays?: number[];
  customer?: StudioCustomer | null;
  additionalSettings?: string;
}

export type StudioMetricsStatus =
  | 'ok'
  | 'unavailable'
  | 'unsupported'
  | 'not_synced'
  | 'error'
  | 'pending'
  | string;

export interface StudioPost {
  key: string;
  snapshotId?: string;
  postId?: string | null;
  remotePostId?: string | null;
  integrationId: string;
  network: string;
  customer?: StudioCustomer | null;
  text?: string;
  title?: string;
  publishedAt?: string | Date | null;
  capturedAt?: string | Date | null;
  metricsUpdatedAt?: string | Date | null;
  metricsStatus: StudioMetricsStatus;
  remoteStatus?: string | null;
  localState?: string | null;
  status: string;
  url?: string;
  thumbnail?: string;
  source?: string;
  mediaType?: string;
  error?: string | null;
  group?: string | null;
  metrics: StudioMetrics;
  local?: {
    content?: string;
    publishDate?: string;
    state?: string;
    releaseId?: string;
    releaseURL?: string;
    settings?: any;
    image?: Array<{ path?: string; thumbnail?: string }>;
  } | null;
}

export interface StudioSyncRun {
  id: string;
  integrationId?: string | null;
  trigger?: string;
  status: string;
  startedAt: string;
  finishedAt?: string | null;
  error?: string | null;
  summary?: any;
}

export interface StudioOverview {
  period: {
    key: string;
    start: string;
    end: string;
  };
  totals: {
    posts: number;
  } & StudioMetrics;
  comparison: {
    available: boolean;
    note?: string;
  };
  networks: Array<{
    integrationId: string;
    network: string;
    posts: number;
    views: number | null;
    likes: number | null;
    comments: number | null;
    shares: number | null;
    saves: number | null;
    engagementRate: number | null;
    lastSyncAt?: string;
  }>;
  chart: Array<{
    date: string;
  } & StudioMetrics>;
  postsByDay: Array<{
    date: string;
    total: number;
    [network: string]: string | number;
  }>;
  latestPosts: StudioPost[];
  topPosts: StudioPost[];
  operations: {
    drafts: number;
    scheduled: number;
    processing: number;
    transmitted: number;
    confirmed: number;
    errors: number;
    upcoming: Array<{
      id: string;
      content: string;
      publishDate: string;
      integrationId: string;
      network?: string;
    }>;
  };
  sync: {
    runs: StudioSyncRun[];
  };
}

export interface StudioPostsResponse {
  posts: StudioPost[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

export interface StudioPostDetailResponse {
  post: StudioPost;
  history: Array<{
    capturedAt: string;
    metricsStatus: StudioMetricsStatus;
    metricsUpdatedAt?: string | null;
    metrics: StudioMetrics;
  }>;
  related: StudioPost[];
}

export interface StudioAdvanced {
  period: {
    key: string;
    start: string;
    end: string;
  };
  bestPosts: StudioPost[];
  byNetwork: Array<{
    network: string;
    posts: number;
    views: number | null;
    likes: number | null;
    comments: number | null;
    shares: number | null;
    engagementRate: number | null;
  }>;
  byDayOfWeek: Array<{
    key: number;
    posts: number;
    views: number | null;
    engagementRate: number | null;
    sufficient: boolean;
  }>;
  byHour: Array<{
    key: number;
    posts: number;
    views: number | null;
    engagementRate: number | null;
    sufficient: boolean;
  }>;
  ageComparisons: Array<{
    days: number;
    available: boolean;
    posts: number;
    note?: string;
  }>;
  volumeWarning: boolean;
  periodPosts: number;
}

export interface StudioCapabilities {
  integrations: Array<{
    id: string;
    name: string;
    picture?: string;
    providerIdentifier: string;
    network: string;
    disabled?: boolean;
    refreshNeeded?: boolean;
    supportsChannelAnalytics?: boolean;
    supportsPostAnalytics?: boolean;
    supportsBulkPostAnalytics?: boolean;
  }>;
}

export interface StudioFilters {
  period?: string;
  network?: string;
  integrationId?: string;
  customerId?: string;
  start?: string;
  end?: string;
}

export interface StudioPostFilters extends StudioFilters {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  sort?: 'date' | 'views' | 'likes' | 'engagement';
  order?: 'asc' | 'desc';
}

export const studioMetricLabels: Record<StudioMetricKey, string> = {
  views: 'Vues',
  likes: 'J’aime',
  comments: 'Commentaires',
  shares: 'Partages',
  saves: 'Enregistrements',
  reach: 'Portée',
  impressions: 'Impressions',
  engagementRate: 'Engagement',
  follows: 'Abonnements',
  totalTimeWatched: 'Temps de visionnage',
  averageTimeWatched: 'Durée moyenne',
  clicks: 'Clics',
};

export const studioMetricStatusLabels: Record<string, string> = {
  ok: 'Données disponibles',
  unavailable: 'Indisponible',
  unsupported: 'Non pris en charge',
  not_synced: 'Non synchronisé',
  error: 'Erreur',
  pending: 'En attente',
};

export const studioPostStatusLabels: Record<string, string> = {
  draft: 'Brouillon',
  scheduled: 'Programmé',
  processing: 'En cours',
  transmitted: 'Transmis',
  confirmed: 'Confirmé',
  published_remote: 'Publié à distance',
  error: 'Erreur',
};

export const studioSyncStatusLabels: Record<string, string> = {
  running: 'En cours',
  success: 'Réussie',
  partial: 'Partielle',
  error: 'Erreur',
  unsupported: 'Non prise en charge',
};

export const networkDisplayName = (network?: string) => {
  if (!network) return 'Réseau inconnu';
  const normalized = network
    .replace(/^buffer-/, '')
    .replace(/^zernio-/, '')
    .replace(/-/g, ' ');
  if (normalized === 'tiktok') return 'TikTok';
  if (normalized === 'instagram') return 'Instagram';
  if (normalized === 'youtube') return 'YouTube';
  if (normalized === 'facebook') return 'Facebook';
  if (normalized === 'linkedin') return 'LinkedIn';
  if (normalized === 'x') return 'X';
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
};

export const compactNumber = (value: number | null | undefined, compact = true) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return new Intl.NumberFormat(
    'fr-FR',
    compact
      ? { notation: 'compact', maximumFractionDigits: 1 }
      : { maximumFractionDigits: 2 }
  ).format(value);
};

export const exactNumber = (value: number | null | undefined) =>
  compactNumber(value, false);

export const formatStudioMetric = (
  key: StudioMetricKey,
  value: number | null | undefined,
  compact = true
) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (key === 'engagementRate') {
    return `${new Intl.NumberFormat('fr-FR', {
      maximumFractionDigits: 2,
    }).format(value)} %`;
  }
  if (key === 'averageTimeWatched') {
    if (value >= 90) {
      return `${new Intl.NumberFormat('fr-FR', {
        maximumFractionDigits: 1,
      }).format(value / 60)} min`;
    }
    return `${new Intl.NumberFormat('fr-FR', {
      maximumFractionDigits: 1,
    }).format(value)} s`;
  }
  if (key === 'totalTimeWatched') {
    if (value >= 3600) {
      return `${new Intl.NumberFormat('fr-FR', {
        notation: compact ? 'compact' : 'standard',
        maximumFractionDigits: 1,
      }).format(value / 3600)} h`;
    }
    if (value >= 90) {
      return `${new Intl.NumberFormat('fr-FR', {
        notation: compact ? 'compact' : 'standard',
        maximumFractionDigits: 1,
      }).format(value / 60)} min`;
    }
    return `${new Intl.NumberFormat('fr-FR', {
      maximumFractionDigits: 0,
    }).format(value)} s`;
  }
  return compactNumber(value, compact);
};

export const formatDateTime = (value?: string | Date | null) => {
  if (!value) return 'Date inconnue';
  const date = new Date(value);
  if (Number.isNaN(+date)) return 'Date inconnue';
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
};

export const formatDate = (value?: string | Date | null) => {
  if (!value) return 'Date inconnue';
  const date = new Date(value);
  if (Number.isNaN(+date)) return 'Date inconnue';
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
};

export const isStaleMetrics = (value?: string | Date | null) => {
  if (!value) return false;
  const date = new Date(value);
  if (Number.isNaN(+date)) return false;
  return Date.now() - +date > 24 * 60 * 60 * 1000;
};
