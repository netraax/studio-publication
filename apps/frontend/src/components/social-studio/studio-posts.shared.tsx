'use client';

import { FC } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import {
  formatDateTime,
  StudioIntegration,
  StudioMetricKey,
  StudioPost,
} from '@gitroom/frontend/components/social-studio/studio.types';
import {
  NetworkBadge,
  StudioMetricValue,
  StudioMetricsStatusBadge,
  StudioPostStatusBadge,
} from '@gitroom/frontend/components/social-studio/studio.ui';

const looksLikeVideo = (post: StudioPost) =>
  post.mediaType === 'video' || /\.(mp4|mov|webm|m4v)(\?|#|$)/i.test(post.source || '');

export const PostThumb: FC<{
  post: StudioPost;
  className?: string;
  large?: boolean;
}> = ({ post, className, large }) => {
  const image = post.thumbnail || (!looksLikeVideo(post) ? post.source : '');
  return (
    <div
      className={clsx(
        'relative overflow-hidden rounded-[11px] bg-newTableHeader border border-newTableBorder shrink-0',
        large ? 'w-full aspect-video' : 'w-[72px] h-[72px]',
        className
      )}
    >
      {image ? (
        <img
          src={image}
          alt=""
          className="w-full h-full object-cover"
          loading="lazy"
        />
      ) : looksLikeVideo(post) && post.source ? (
        <div className="w-full h-full flex flex-col items-center justify-center gap-[6px] text-textItemBlur bg-black/30">
          <span className="w-[34px] h-[34px] rounded-full bg-[#00a884]/15 text-[#00c896] flex items-center justify-center">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
              <path d="M8 5.8v12.4c0 .8.9 1.3 1.6.9l9.4-6.2c.6-.4.6-1.4 0-1.8L9.6 4.9c-.7-.4-1.6.1-1.6.9Z" fill="currentColor" />
            </svg>
          </span>
          {large && <span className="text-[12px] font-[700]">Vidéo</span>}
        </div>
      ) : (
        <div className="w-full h-full flex items-center justify-center text-textItemBlur">
          <svg width={large ? 42 : 24} height={large ? 42 : 24} viewBox="0 0 24 24" fill="none">
            <path
              d="m4 16 4.3-4.3a2 2 0 0 1 2.8 0L16 16m-2-2 1.3-1.3a2 2 0 0 1 2.8 0L20 14M5 21h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2Z"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}
      {!!image && looksLikeVideo(post) && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/10">
          <span className="w-[32px] h-[32px] rounded-full bg-black/55 text-white flex items-center justify-center backdrop-blur-sm">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
              <path d="M8 5.8v12.4c0 .8.9 1.3 1.6.9l9.4-6.2c.6-.4.6-1.4 0-1.8L9.6 4.9c-.7-.4-1.6.1-1.6.9Z" fill="currentColor" />
            </svg>
          </span>
        </div>
      )}
    </div>
  );
};

export const PostMetricsInline: FC<{
  post: StudioPost;
  keys?: StudioMetricKey[];
  className?: string;
}> = ({ post, keys = ['views', 'likes', 'comments'], className }) => (
  <div className={clsx('flex flex-wrap items-center gap-x-[12px] gap-y-[4px] text-[12px] text-textItemBlur', className)}>
    {keys.map((key) => (
      <span key={key} className="inline-flex items-center gap-[4px]">
        <span className="font-[700]">
          {key === 'views' ? 'Vues' : key === 'likes' ? 'J’aime' : key === 'comments' ? 'Comm.' : key === 'shares' ? 'Part.' : key === 'saves' ? 'Enreg.' : 'Eng.'}
        </span>
        <StudioMetricValue
          metric={key}
          value={post.metrics?.[key]}
          status={post.metricsStatus}
          className="text-newTextColor font-[800]"
        />
      </span>
    ))}
  </div>
);

export const StudioPostListItem: FC<{
  post: StudioPost;
  integration?: StudioIntegration;
  metric?: StudioMetricKey;
  rank?: number;
  href?: string;
  onClick?: () => void;
}> = ({ post, integration, metric = 'views', rank, href, onClick }) => {
  const content = (
    <>
      {typeof rank === 'number' && (
        <div className="w-[28px] h-[28px] rounded-full bg-[#00a884]/10 text-[#00c896] text-[12px] font-[900] flex items-center justify-center shrink-0">
          {rank}
        </div>
      )}
      <PostThumb post={post} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-[7px] min-w-0">
          <NetworkBadge network={post.network || integration?.identifier} />
          <span className="text-[12px] text-textItemBlur truncate">
            {integration?.name || post.customer?.name || 'Compte inconnu'}
          </span>
          <StudioMetricsStatusBadge
            status={post.metricsStatus}
            date={post.metricsUpdatedAt || post.capturedAt}
          />
        </div>
        <div className="text-[14px] font-[700] text-newTextColor line-clamp-2 mt-[5px]">
          {post.title || post.text || 'Publication sans texte'}
        </div>
        <div className="flex flex-wrap items-center gap-x-[10px] gap-y-[3px] text-[12px] text-textItemBlur mt-[5px]">
          <span>{formatDateTime(post.publishedAt)}</span>
          <span aria-hidden="true">·</span>
          <span>
            {metric === 'views' ? 'Vues' : metric === 'likes' ? 'J’aime' : metric === 'engagementRate' ? 'Engagement' : 'Métrique'} :{' '}
            <StudioMetricValue
              metric={metric}
              value={post.metrics?.[metric]}
              status={post.metricsStatus}
              className="text-newTextColor font-[800]"
            />
          </span>
        </div>
      </div>
      <StudioPostStatusBadge status={post.status} small />
    </>
  );
  const className = clsx(
    'w-full flex items-center gap-[12px] rounded-[13px] border border-newTableBorder bg-newBgColorInner/55 p-[10px] text-start transition-colors hover:border-[#00a884]/45 hover:bg-boxHover/60',
    (href || onClick) && 'cursor-pointer'
  );

  if (href) {
    return (
      <Link href={href} className={className}>
        {content}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={className}>
        {content}
      </button>
    );
  }
  return <div className={className}>{content}</div>;
};
