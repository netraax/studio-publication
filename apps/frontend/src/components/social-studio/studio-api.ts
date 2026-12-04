'use client';

import { useCallback, useMemo } from 'react';
import useSWR from 'swr';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import {
  StudioAdvanced,
  StudioCapabilities,
  StudioCustomer,
  StudioFilters,
  StudioOverview,
  StudioPostDetailResponse,
  StudioPostFilters,
  StudioPostsResponse,
  StudioSyncRun,
} from '@gitroom/frontend/components/social-studio/studio.types';

const studioSwrOptions = {
  revalidateOnFocus: false,
  revalidateOnReconnect: false,
  revalidateIfStale: false,
  refreshWhenHidden: false,
  refreshWhenOffline: false,
};

const readJson = async (response: Response) => {
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = Array.isArray(payload?.message)
      ? payload.message[0]
      : payload?.message;
    throw new Error(message || `Erreur API (${response.status})`);
  }
  return payload;
};

export const studioQueryString = (filters: StudioFilters | StudioPostFilters) => {
  const params = new URLSearchParams();
  Object.entries(filters || {}).forEach(([key, value]) => {
    if (
      value === undefined ||
      value === null ||
      value === '' ||
      value === 'all'
    ) {
      return;
    }
    params.set(key, String(value));
  });
  return params.toString();
};

export const useStudioCustomers = () => {
  const fetch = useFetch();
  const load = useCallback(async (): Promise<StudioCustomer[]> => {
    return readJson(await fetch('/integrations/customers'));
  }, [fetch]);
  return useSWR('studio-customers', load, studioSwrOptions);
};

export const useStudioProviderCatalog = () => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    return readJson(await fetch('/integrations'));
  }, [fetch]);
  return useSWR('studio-provider-catalog', load, studioSwrOptions);
};

export const useStudioCapabilities = () => {
  const fetch = useFetch();
  const load = useCallback(async (): Promise<StudioCapabilities> => {
    return readJson(await fetch('/studio-analytics/capabilities'));
  }, [fetch]);
  return useSWR('studio-capabilities', load, studioSwrOptions);
};

export const useStudioSyncStatus = () => {
  const fetch = useFetch();
  const load = useCallback(async (): Promise<{ runs: StudioSyncRun[] }> => {
    return readJson(await fetch('/studio-analytics/sync-status'));
  }, [fetch]);
  return useSWR('studio-sync-status', load, studioSwrOptions);
};

export const useStudioOverview = (filters: StudioFilters) => {
  const fetch = useFetch();
  const query = useMemo(() => studioQueryString(filters), [filters]);
  const load = useCallback(async (): Promise<StudioOverview> => {
    return readJson(await fetch(`/studio-analytics/overview?${query}`));
  }, [fetch, query]);
  return useSWR(`studio-overview-${query}`, load, studioSwrOptions);
};

export const useStudioPosts = (filters: StudioPostFilters) => {
  const fetch = useFetch();
  const query = useMemo(() => studioQueryString(filters), [filters]);
  const load = useCallback(async (): Promise<StudioPostsResponse> => {
    return readJson(await fetch(`/studio-analytics/posts?${query}`));
  }, [fetch, query]);
  return useSWR(`studio-posts-${query}`, load, studioSwrOptions);
};

export const useStudioAdvanced = (filters: StudioFilters) => {
  const fetch = useFetch();
  const query = useMemo(() => studioQueryString(filters), [filters]);
  const load = useCallback(async (): Promise<StudioAdvanced> => {
    return readJson(await fetch(`/studio-analytics/advanced?${query}`));
  }, [fetch, query]);
  return useSWR(`studio-advanced-${query}`, load, studioSwrOptions);
};

export const useStudioPostDetail = (key?: string | null) => {
  const fetch = useFetch();
  const load = useCallback(async (): Promise<StudioPostDetailResponse> => {
    return readJson(
      await fetch(`/studio-analytics/posts/${encodeURIComponent(key || '')}`)
    );
  }, [fetch, key]);
  return useSWR(key ? `studio-post-detail-${key}` : null, load, studioSwrOptions);
};

export const createStudioCustomer = async (
  fetch: ReturnType<typeof useFetch>,
  body: { name: string; logoUrl?: string; color?: string }
) => {
  return readJson(
    await fetch('/integrations/customers', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  );
};

export const updateStudioCustomer = async (
  fetch: ReturnType<typeof useFetch>,
  id: string,
  body: { name: string; logoUrl?: string; color?: string }
) => {
  return readJson(
    await fetch(`/integrations/customers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    })
  );
};

export const deleteStudioCustomer = async (
  fetch: ReturnType<typeof useFetch>,
  id: string
) => {
  const response = await fetch(`/integrations/customers/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!response.ok) throw new Error('Impossible d’archiver ce projet');
  return response.json().catch(() => ({}));
};

export const updateIntegration = async (
  fetch: ReturnType<typeof useFetch>,
  id: string,
  body: { group: string }
) => {
  return readJson(
    await fetch(`/integrations/${encodeURIComponent(id)}/group`, {
      method: 'PUT',
      body: JSON.stringify(body),
    })
  );
};

export interface StudioProjectComparison {
  customer: StudioCustomer;
  data?: StudioAdvanced;
  error?: string;
}

export const useStudioProjectComparisons = (
  customers: StudioCustomer[],
  filters: StudioFilters
) => {
  const fetch = useFetch();
  const customerKey = customers.map((customer) => customer.id).join(',');
  const query = useMemo(
    () =>
      studioQueryString({
        period: filters.period,
        network: filters.network,
        start: filters.start,
        end: filters.end,
      }),
    [filters.period, filters.network, filters.start, filters.end]
  );
  const load = useCallback(async (): Promise<StudioProjectComparison[]> => {
    return Promise.all(
      customers.map(async (customer) => {
        try {
          const suffix = new URLSearchParams(query);
          suffix.set('customerId', customer.id);
          return {
            customer,
            data: await readJson(
              await fetch(`/studio-analytics/advanced?${suffix.toString()}`)
            ),
          };
        } catch (err: any) {
          return {
            customer,
            error: err?.message || 'Comparaison indisponible',
          };
        }
      })
    );
  }, [fetch, customers, query]);
  return useSWR(
    customers.length ? `studio-project-comparison-${customerKey}-${query}` : null,
    load,
    studioSwrOptions
  );
};
