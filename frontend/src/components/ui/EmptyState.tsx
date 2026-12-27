import React from 'react';
import { cn } from '../../utils/cn';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  className,
}) => (
  <div
    className={cn(
      'flex flex-col items-center justify-center rounded-xl border border-dashed border-[#273244] bg-[#0E1422]/60 px-6 py-12 text-center',
      className
    )}
  >
    <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[#273244] bg-[#111827] text-slate-400">
      {icon}
    </div>
    <h4 className="text-sm font-semibold text-slate-200">{title}</h4>
    <p className="mt-1 max-w-sm text-xs text-slate-400">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);
