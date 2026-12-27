import React from 'react';
import { cn } from '../../utils/cn';

type BadgeVariant =
  | 'default'
  | 'blue'
  | 'violet'
  | 'green'
  | 'red'
  | 'amber'
  | 'orange'
  | 'slate';

const variants: Record<BadgeVariant, string> = {
  default: 'bg-slate-800/80 text-slate-300 border-slate-700/70',
  blue: 'bg-blue-500/12 text-blue-400 border-blue-500/25',
  violet: 'bg-violet-500/12 text-violet-400 border-violet-500/25',
  green: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/25',
  red: 'bg-rose-500/12 text-rose-400 border-rose-500/25',
  amber: 'bg-amber-500/12 text-amber-400 border-amber-500/25',
  orange: 'bg-orange-500/12 text-orange-400 border-orange-500/25',
  slate: 'bg-slate-700/35 text-slate-300 border-slate-600/40',
};

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  dot?: boolean;
  pulse?: boolean;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'default',
  dot = false,
  pulse = false,
  className,
}) => {
  const dotColor: Record<BadgeVariant, string> = {
    default: 'bg-slate-400',
    blue: 'bg-blue-400',
    violet: 'bg-violet-400',
    green: 'bg-emerald-400',
    red: 'bg-rose-400',
    amber: 'bg-amber-400',
    orange: 'bg-orange-400',
    slate: 'bg-slate-400',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap',
        variants[variant],
        className
      )}
    >
      {dot && (
        <span className="relative flex h-1.5 w-1.5">
          {pulse && (
            <span
              className={cn(
                'absolute inline-flex h-full w-full animate-ping rounded-full opacity-75',
                dotColor[variant]
              )}
            />
          )}
          <span className={cn('relative inline-flex h-1.5 w-1.5 rounded-full', dotColor[variant])} />
        </span>
      )}
      {children}
    </span>
  );
};

export function statusVariant(status: string): BadgeVariant {
  switch (status.toLowerCase()) {
    case 'passed':
    case 'healthy':
    case 'completed':
    case 'approved':
    case 'fixed':
      return 'green';
    case 'failed':
    case 'failing':
    case 'critical':
    case 'unresolved':
    case 'rejected':
      return 'red';
    case 'running':
    case 'retesting':
    case 'executed':
      return 'blue';
    case 'high':
    case 'regression detected':
      return 'orange';
    case 'warning':
    case 'medium':
    case 'intermittent':
      return 'amber';
    case 'violet':
    case 'staging':
      return 'violet';
    case 'low':
    case 'pending':
    case 'draft':
    case 'idle':
    case 'skipped':
    default:
      return 'slate';
  }
}
