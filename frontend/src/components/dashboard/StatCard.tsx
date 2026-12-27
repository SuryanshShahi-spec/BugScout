import React from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { Card } from '../ui/Card';
import { cn } from '../../utils/cn';

interface StatCardProps {
  label: string;
  value: string | number;
  change?: string;
  positive?: boolean;
  icon: React.ReactNode;
  accent?: 'blue' | 'violet' | 'green' | 'red';
  subtitle?: string;
  progress?: number;
}

const CountUpValue: React.FC<{ value: string | number }> = ({ value }) => {
  const rawValue = String(value);
  const parsed = rawValue.replace(/,/g, '').match(/^(-?\d+(?:\.\d+)?)(.*)$/);
  const isNumeric = parsed !== null;
  const target = parsed ? Number(parsed[1]) : 0;
  const suffix = parsed?.[2] ?? '';
  const decimals = parsed?.[1].split('.')[1]?.length ?? 0;
  const motionValue = useMotionValue(0);
  const displayValue = useTransform(motionValue, (current) => {
    const formatted = decimals
      ? current.toFixed(decimals)
      : Math.round(current).toLocaleString();
    return `${formatted}${suffix}`;
  });
  const reduceMotion = useReducedMotion();

  React.useEffect(() => {
    if (!isNumeric) return;
    if (reduceMotion) {
      motionValue.set(target);
      return;
    }

    const controls = animate(motionValue, target, { duration: 0.85, ease: 'easeOut' });
    return () => controls.stop();
  }, [decimals, isNumeric, motionValue, reduceMotion, target]);

  if (!isNumeric || reduceMotion) return <>{value}</>;
  return <motion.span>{displayValue}</motion.span>;
};

const ProgressRing: React.FC<{ progress: number }> = ({ progress }) => {
  const reduceMotion = useReducedMotion();
  const circumference = 2 * Math.PI * 18;
  const offset = circumference * (1 - Math.min(100, Math.max(0, progress)) / 100);

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute -inset-1 h-11 w-11 -rotate-90"
      viewBox="0 0 44 44"
    >
      <circle cx="22" cy="22" r="18" fill="none" stroke="rgba(148,163,184,0.16)" strokeWidth="2" />
      <motion.circle
        cx="22"
        cy="22"
        r="18"
        fill="none"
        stroke="#22D3EE"
        strokeLinecap="round"
        strokeWidth="2"
        strokeDasharray={circumference}
        initial={reduceMotion ? false : { strokeDashoffset: circumference }}
        animate={{ strokeDashoffset: offset }}
        transition={{ duration: reduceMotion ? 0 : 1, ease: 'easeOut', delay: 0.2 }}
      />
    </svg>
  );
};

const accentStyles = {
  blue: 'bg-blue-500/12 text-blue-400 border-blue-500/25',
  violet: 'bg-violet-500/12 text-violet-400 border-violet-500/25',
  green: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/25',
  red: 'bg-rose-500/12 text-rose-400 border-rose-500/25',
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  change,
  positive = true,
  icon,
  accent = 'blue',
  subtitle,
  progress,
}) => (
  <Card hover className="metric-card p-5">
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className="text-xs font-medium text-slate-400">{label}</p>
        <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-white">
          <CountUpValue value={value} />
        </p>
      </div>
      <div
        className={cn(
          'relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border',
          accentStyles[accent]
        )}
      >
        {icon}
        {progress !== undefined && <ProgressRing progress={progress} />}
      </div>
    </div>
    <div className="mt-3 flex min-h-4 items-center gap-2">
      {change && (
        <span
          className={cn(
            'inline-flex items-center gap-0.5 text-xs font-medium',
            positive ? 'text-emerald-400' : 'text-rose-400'
          )}
        >
          {positive ? (
            <ArrowUpRight className="h-3.5 w-3.5" />
          ) : (
            <ArrowDownRight className="h-3.5 w-3.5" />
          )}
          {change}
        </span>
      )}
      <span className="text-[11px] text-slate-500">{subtitle ?? (change ? 'vs last 7 days' : 'Live workspace metric')}</span>
    </div>
  </Card>
);
