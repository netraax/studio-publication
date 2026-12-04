'use client';
import { FC, ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import clsx from 'clsx';
import Link from 'next/link';

export const MenuItem: FC<{ label: string; icon: ReactNode; path: string; onClick?: () => void }> = ({
  label,
  icon,
  path,
  onClick,
}) => {
  const currentPath = usePathname();
  const isActive = currentPath.indexOf(path) === 0;

  const className = clsx(
    'group w-full min-w-0 h-[42px] px-[10px] gap-[10px] flex font-[700] items-center justify-start rounded-[12px] hover:text-textItemFocused hover:bg-boxFocused transition-colors',
    isActive ? 'text-textItemFocused bg-boxFocused' : 'text-textItemBlur'
  );

  const inner = (
    <>
      <div className="w-[22px] h-[22px] flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">{icon}</div>
      {/* one line, a long label (a translation) ends with … rather than
          widening the menu, the full name is in the title. shrink-0: the
          truncate overflow would otherwise let flex squash it on short screens */}
      <div className="flex-1 min-w-0 truncate text-[12px] leading-[1.1] text-start">
        {label}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button onClick={onClick} title={label} className={className}>
        {inner}
      </button>
    );
  }

  return (
    <Link
      prefetch={true}
      href={path}
      title={label}
      {...path.indexOf('http') === 0 && { target: '_blank' }}
      className={className}
    >
      {inner}
    </Link>
  );
};
