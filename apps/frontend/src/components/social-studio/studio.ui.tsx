'use client';

import { FC, ReactNode, useEffect, useState } from 'react';
import clsx from 'clsx';
import {
  formatDateTime,
  formatStudioMetric,
  isStaleMetrics,
  networkDisplayName,
  StudioMetricKey,
  studioMetricStatusLabels,
  studioPostStatusLabels,
  StudioMetricsStatus,
} from '@gitroom/frontend/components/social-studio/studio.types';
import { PlatformIcon } from '@gitroom/frontend/components/ui/platform.icon.component';

export const StudioPage: FC<{ children: ReactNode; className?: string }> = ({
  children,
  className,
}) => (
  <div className="flex-1 min-w-0 bg-newBgColorInner rounded-[12px] overflow-y-auto">
    <div
      className={clsx(
        'max-w-[1480px] mx-auto w-full p-[24px] mobile:p-[14px] flex flex-col gap-[20px]',
        className
      )}
    >
      {children}
    </div>
  </div>
);

export const StudioHeader: FC<{
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}> = ({ eyebrow, title, description, actions }) => (
  <div className="flex flex-wrap items-start justify-between gap-[14px]">
    <div className="min-w-0 max-w-[820px]">
      {!!eyebrow && (
        <div className="text-[12px] font-[800] tracking-[0.16em] uppercase text-[#00c896]">
          {eyebrow}
        </div>
      )}
      <h1 className="text-[30px] mobile:text-[24px] leading-[1.15] font-[800] text-newTextColor mt-[4px]">
        {title}
      </h1>
      {!!description && (
        <p className="text-[14px] leading-[1.55] text-textItemBlur mt-[7px]">
          {description}
        </p>
      )}
    </div>
    {!!actions && <div className="flex flex-wrap items-center gap-[8px]">{actions}</div>}
  </div>
);

export const StudioCard: FC<{
  children: ReactNode;
  className?: string;
  title?: string;
  description?: string;
  actions?: ReactNode;
}> = ({ children, className, title, description, actions }) => (
  <section
    className={clsx(
      'rounded-[16px] border border-newTableBorder bg-newBgColor shadow-[0_18px_50px_rgba(0,0,0,0.12)]',
      className
    )}
  >
    {(!!title || !!actions) && (
      <div className="flex items-start justify-between gap-[12px] px-[18px] pt-[16px] pb-[12px] border-b border-newTableBorder/70">
        <div className="min-w-0">
          {!!title && (
            <h2 className="text-[17px] font-[800] text-newTextColor truncate">{title}</h2>
          )}
          {!!description && (
            <p className="text-[12px] leading-[1.45] text-textItemBlur mt-[3px]">
              {description}
            </p>
          )}
        </div>
        {!!actions && <div className="shrink-0">{actions}</div>}
      </div>
    )}
    <div className="p-[18px]">{children}</div>
  </section>
);

export const StudioButton: FC<{
  children: ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit';
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  title?: string;
}> = ({
  children,
  onClick,
  type = 'button',
  variant = 'secondary',
  disabled,
  loading,
  className,
  title,
}) => (
  <button
    type={type}
    onClick={onClick}
    disabled={disabled || loading}
    title={title}
    className={clsx(
      'h-[40px] px-[14px] rounded-[9px] text-[13px] font-[800] inline-flex items-center justify-center gap-[8px] transition-colors disabled:opacity-50 disabled:cursor-not-allowed',
      variant === 'primary' && 'bg-[#00a884] text-white hover:bg-[#00c896]',
      variant === 'secondary' && 'bg-btnSimple text-btnText hover:bg-boxHover',
      variant === 'danger' && 'bg-red-700/90 text-white hover:bg-red-600',
      variant === 'ghost' &&
        'bg-transparent border border-newTableBorder text-textItemBlur hover:text-newTextColor hover:bg-boxHover',
      className
    )}
  >
    {loading && (
      <span className="w-[14px] h-[14px] rounded-full border-2 border-current border-t-transparent animate-spin" />
    )}
    {children}
  </button>
);

export const StudioSkeleton: FC<{ className?: string }> = ({ className }) => (
  <div className={clsx('rounded-[10px] bg-newTableBorder/70 animate-pulse', className)} />
);

export const StudioPageSkeleton: FC = () => (
  <StudioPage>
    <div className="flex justify-between gap-[16px]">
      <div className="flex flex-col gap-[10px] flex-1">
        <StudioSkeleton className="h-[14px] w-[150px]" />
        <StudioSkeleton className="h-[34px] w-[360px] max-w-full" />
        <StudioSkeleton className="h-[16px] w-[620px] max-w-full" />
      </div>
      <StudioSkeleton className="h-[40px] w-[170px]" />
    </div>
    <div className="grid grid-cols-4 tablet:grid-cols-2 mobile:grid-cols-1 gap-[12px]">
      {[0, 1, 2, 3].map((item) => (
        <StudioSkeleton key={item} className="h-[118px]" />
      ))}
    </div>
    <StudioSkeleton className="h-[390px]" />
  </StudioPage>
);

export const StudioErrorState: FC<{
  title?: string;
  error?: any;
  onRetry?: () => void;
}> = ({ title = 'Impossible de charger les données', error, onRetry }) => (
  <div className="rounded-[14px] border border-red-500/25 bg-red-500/10 p-[18px] flex flex-wrap items-center justify-between gap-[12px]">
    <div className="min-w-0">
      <div className="text-[15px] font-[800] text-red-300">{title}</div>
      <div className="text-[13px] text-red-100/70 mt-[3px] break-words">
        {error?.message || 'Le serveur n’a pas renvoyé les informations attendues.'}
      </div>
    </div>
    {!!onRetry && (
      <StudioButton variant="ghost" onClick={onRetry}>
        Réessayer
      </StudioButton>
    )}
  </div>
);

export const StudioEmptyState: FC<{
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
}> = ({ title, description, action, compact }) => (
  <div
    className={clsx(
      'rounded-[14px] border border-dashed border-newTableBorder bg-newBgColorInner/50 flex flex-col items-center justify-center text-center',
      compact ? 'p-[18px]' : 'p-[30px]'
    )}
  >
    <div className="w-[38px] h-[38px] rounded-full bg-[#00a884]/10 text-[#00c896] flex items-center justify-center mb-[10px]">
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none">
        <path
          d="M4 19V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14M4 19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2M4 19a2 2 0 0 1 2-2h14M8 7h8M8 11h5"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
    <div className="text-[15px] font-[800] text-newTextColor">{title}</div>
    {!!description && (
      <div className="text-[13px] leading-[1.5] text-textItemBlur max-w-[520px] mt-[4px]">
        {description}
      </div>
    )}
    {!!action && <div className="mt-[12px]">{action}</div>}
  </div>
);

export const StudioMetricValue: FC<{
  metric: StudioMetricKey;
  value?: number | null;
  status?: StudioMetricsStatus;
  compact?: boolean;
  className?: string;
}> = ({ metric, value, status = 'ok', compact = true, className }) => {
  const formatted = formatStudioMetric(metric, value, compact);
  if (formatted !== null) {
    return (
      <span className={clsx('tabular-nums', className)} title={formatStudioMetric(metric, value, false) || ''}>
        {formatted}
      </span>
    );
  }
  const label = status === 'ok' ? 'Non fourni' : studioMetricStatusLabels[status] || 'Indisponible';
  return (
    <span
      className={clsx('text-textItemBlur text-[0.78em] font-[700]', className)}
      data-tooltip-id="tooltip"
      data-tooltip-content={`${label} : la valeur n’est pas remplacée par zéro.`}
    >
      {label}
    </span>
  );
};

export const StudioAccountAvatar: FC<{
  src?: string | null;
  name?: string | null;
  size?: number;
  className?: string;
}> = ({ src, name, size = 40, className }) => {
  const [imageError, setImageError] = useState(false);
  useEffect(() => {
    setImageError(false);
  }, [src]);
  const canShowImage = !!src && !imageError;
  return (
    <div
      className={clsx(
        'relative overflow-hidden rounded-[11px] bg-gradient-to-br from-[#173f35] to-[#10201c] border border-newTableBorder flex items-center justify-center shrink-0 text-[#00c896] font-[900]',
        className
      )}
      style={{ width: size, height: size, fontSize: Math.max(12, size * 0.36) }}
      aria-hidden="true"
    >
      {canShowImage ? (
        <img
          src={src || ''}
          alt=""
          className="absolute inset-0 w-full h-full object-cover"
          onError={() => setImageError(true)}
        />
      ) : (
        <span>{(name || 'C').trim().charAt(0).toUpperCase()}</span>
      )}
    </div>
  );
};

export const StudioPostStatusBadge: FC<{ status?: string; small?: boolean }> = ({
  status,
  small,
}) => {
  const label = studioPostStatusLabels[status || ''] || status || 'Inconnu';
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-[5px] rounded-full font-[800] whitespace-nowrap',
        small ? 'px-[8px] py-[3px] text-[11px]' : 'px-[10px] py-[4px] text-[12px]',
        status === 'confirmed' || status === 'published_remote'
          ? 'bg-[#00a884]/10 text-[#00c896]'
          : status === 'error'
            ? 'bg-red-500/10 text-red-300'
            : status === 'scheduled' || status === 'processing'
              ? 'bg-[#338ced]/10 text-[#6dadff]'
              : 'bg-btnSimple text-textItemBlur'
      )}
    >
      <span className="w-[6px] h-[6px] rounded-full bg-current" />
      {label}
    </span>
  );
};

export const StudioMetricsStatusBadge: FC<{
  status?: StudioMetricsStatus;
  date?: string | Date | null;
}> = ({ status = 'not_synced', date }) => {
  const stale = isStaleMetrics(date);
  const label = studioMetricStatusLabels[status] || 'Indisponible';
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-full px-[8px] py-[3px] text-[11px] font-[800] whitespace-nowrap',
        status === 'ok' && !stale && 'bg-[#00a884]/10 text-[#00c896]',
        status === 'ok' && stale && 'bg-[#f2a600]/10 text-[#f2c14e]',
        status === 'error' && 'bg-red-500/10 text-red-300',
        (status === 'unavailable' || status === 'not_synced' || status === 'pending') &&
          'bg-[#f2a600]/10 text-[#f2c14e]',
        status === 'unsupported' && 'bg-btnSimple text-textItemBlur'
      )}
      data-tooltip-id="tooltip"
      data-tooltip-content={
        date
          ? `${label}. Dernier relevé : ${formatDateTime(date)}${stale ? ' (données anciennes)' : ''}.`
          : label
      }
    >
      {status === 'ok' ? (stale ? 'Données anciennes' : 'Synchronisé') : label}
    </span>
  );
};

export const NetworkBadge: FC<{
  network?: string;
  size?: number;
  showLabel?: boolean;
}> = ({ network, size = 24, showLabel }) => (
  <span className="inline-flex items-center gap-[7px] min-w-0">
    <span className="relative w-[24px] h-[24px] rounded-[7px] bg-btnSimple flex items-center justify-center overflow-hidden shrink-0">
      <PlatformIcon
        identifier={network}
        size={size}
        iconClassName="rounded-[7px] w-[24px] h-[24px] object-cover"
      />
    </span>
    {!!showLabel && (
      <span className="text-[12px] font-[800] text-textItemBlur truncate">
        {networkDisplayName(network)}
      </span>
    )}
  </span>
);

export const KpiCard: FC<{
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  accent?: boolean;
}> = ({ label, value, hint, accent }) => (
  <div className="relative overflow-hidden rounded-[15px] border border-newTableBorder bg-newBgColor p-[16px] min-h-[116px]">
    {accent && <div className="absolute inset-x-0 top-0 h-[2px] bg-[#00c896]" />}
    <div className="text-[11px] uppercase tracking-[0.08em] font-[800] text-textItemBlur truncate">
      {label}
    </div>
    <div className="text-[27px] mobile:text-[24px] leading-[34px] font-[800] text-newTextColor mt-[7px] truncate">
      {value}
    </div>
    <div className="min-h-[18px] text-[12px] leading-[1.35] text-textItemBlur mt-[3px]">
      {hint || '\u00a0'}
    </div>
  </div>
);
