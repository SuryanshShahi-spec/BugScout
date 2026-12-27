import React from 'react';
import { cn } from '../../utils/cn';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  hover?: boolean;
}

export const Card: React.FC<CardProps> = ({ children, className, hover = false, ...props }) => {
  return (
    <div
      className={cn(
        'rounded-2xl border border-[#243044] bg-[#111827]/75 shadow-[0_12px_34px_rgba(0,0,0,0.16)] backdrop-blur-xl',
        hover && 'transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/30 hover:shadow-[0_16px_42px_rgba(37,99,235,0.12)]',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
};

interface CardHeaderProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export const CardHeader: React.FC<CardHeaderProps> = ({
  title,
  description,
  action,
  className,
}) => (
  <div className={cn('flex items-start justify-between gap-4 border-b border-[#1F2937] px-5 py-4', className)}>
    <div className="min-w-0">
      <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
      {description && <p className="mt-0.5 text-xs text-slate-400">{description}</p>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);
