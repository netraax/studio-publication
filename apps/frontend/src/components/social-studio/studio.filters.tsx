'use client';

import { FC, useEffect, useMemo } from 'react';
import clsx from 'clsx';
import { useStudioCapabilities } from '@gitroom/frontend/components/social-studio/studio-api';
import { useStudioProject } from '@gitroom/frontend/components/social-studio/studio.project.context';
import { StudioIntegration } from '@gitroom/frontend/components/social-studio/studio.types';

const inputClass =
  'h-[40px] rounded-[9px] border border-newTableBorder bg-newBgColor px-[11px] text-[13px] font-[700] text-newTextColor outline-none focus:border-[#00a884] min-w-0';

export interface StudioFilterValue {
  period: string;
  network: string;
  integrationId: string;
  start?: string;
  end?: string;
}

const inputDate = (date: Date) => date.toISOString().slice(0, 10);

export const StudioFiltersBar: FC<{
  value: StudioFilterValue;
  onChange: (value: StudioFilterValue) => void;
  integrations: StudioIntegration[];
  showAccount?: boolean;
  className?: string;
}> = ({ value, onChange, integrations, showAccount = true, className }) => {
  const capabilities = useStudioCapabilities();
  const { customerId, customers, setCustomerId } = useStudioProject();

  const networkOptions = useMemo(() => {
    return Array.from(
      new Set(
        (capabilities.data?.integrations || [])
          .map((integration) => integration.network)
          .filter(Boolean)
      )
    ).sort();
  }, [capabilities.data]);

  const accountOptions = useMemo(() => {
    return integrations.filter(
      (integration) =>
        customerId === 'all' || integration.customer?.id === customerId
    );
  }, [integrations, customerId]);

  useEffect(() => {
    if (
      value.integrationId &&
      integrations.length &&
      !accountOptions.some((integration) => integration.id === value.integrationId)
    ) {
      onChange({ ...value, integrationId: '' });
    }
  }, [value, integrations.length, accountOptions, onChange]);

  const patch = (part: Partial<StudioFilterValue>) => {
    onChange({ ...value, ...part });
  };

  return (
    <div
      className={clsx(
        'rounded-[15px] border border-newTableBorder bg-newBgColor p-[12px] flex flex-wrap items-center gap-[10px]',
        className
      )}
    >
      <div className="flex items-center rounded-[10px] border border-newTableBorder overflow-hidden bg-newBgColorInner mobile:w-full">
        {[
          ['today', 'Aujourd’hui'],
          ['7', '7 j'],
          ['30', '30 j'],
          ['90', '90 j'],
          ['custom', 'Personnalisée'],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              if (key === 'custom') {
                const end = new Date();
                const start = new Date(Date.now() - 29 * 24 * 3600 * 1000);
                patch({
                  period: key,
                  start: value.start || inputDate(start),
                  end: value.end || inputDate(end),
                });
                return;
              }
              patch({ period: key, start: undefined, end: undefined });
            }}
            className={clsx(
              'h-[38px] px-[11px] mobile:px-[6px] whitespace-nowrap text-[12px] font-[800] transition-colors mobile:flex-1',
              value.period === key
                ? 'bg-[#00a884] text-white'
                : 'text-textItemBlur hover:text-newTextColor hover:bg-boxHover'
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {value.period === 'custom' && (
        <div className="flex flex-wrap items-center gap-[7px] mobile:w-full">
          <input
            type="date"
            value={value.start || ''}
            onChange={(event) => patch({ start: event.target.value })}
            className={clsx(inputClass, 'w-[145px] mobile:flex-1')}
            aria-label="Date de début"
          />
          <span className="text-[12px] font-[800] text-textItemBlur">au</span>
          <input
            type="date"
            value={value.end || ''}
            onChange={(event) => patch({ end: event.target.value })}
            className={clsx(inputClass, 'w-[145px] mobile:flex-1')}
            aria-label="Date de fin"
          />
        </div>
      )}

      <label className="flex items-center gap-[7px] text-[12px] font-[800] text-textItemBlur">
        <span className="mobile:hidden">Projet</span>
        <select
          value={customerId}
          onChange={(event) => setCustomerId(event.target.value || 'all')}
          className={clsx(inputClass, 'w-[170px] mobile:w-[145px]')}
          aria-label="Filtrer par projet"
        >
          <option value="all">Tous les projets</option>
          {customers.map((customer) => (
            <option key={customer.id} value={customer.id}>
              {customer.name}
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-[7px] text-[12px] font-[800] text-textItemBlur">
        <span className="mobile:hidden">Réseau</span>
        <select
          value={value.network}
          onChange={(event) => patch({ network: event.target.value })}
          className={clsx(inputClass, 'w-[145px] mobile:flex-1')}
          aria-label="Filtrer par réseau"
        >
          <option value="">Tous les réseaux</option>
          {networkOptions.map((network) => (
            <option key={network} value={network}>
              {network}
            </option>
          ))}
        </select>
      </label>

      {showAccount && (
        <label className="flex items-center gap-[7px] text-[12px] font-[800] text-textItemBlur min-w-[190px] mobile:flex-1">
          <span className="mobile:hidden">Compte</span>
          <select
            value={value.integrationId}
            onChange={(event) => patch({ integrationId: event.target.value })}
            className={clsx(inputClass, 'w-[210px] mobile:w-full')}
            aria-label="Filtrer par compte"
          >
            <option value="">Tous les comptes</option>
            {accountOptions.map((integration) => (
              <option key={integration.id} value={integration.id}>
                {integration.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
};
