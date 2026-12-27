import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Globe,
  Monitor,
  Pause,
  Play,
  PlayCircle,
  Search,
  SkipForward,
  Square,
  Terminal,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge, statusVariant } from '../components/ui/Badge';
import { cn } from '../utils/cn';
import { formatDateTime, formatDuration } from '../utils/format';
import type { ExecutionStatus } from '../types';

export const ExecutionPage: React.FC = () => {
  const {
    applications,
    executions,
    backendConnected,
    isExecuting,
    isExecutionPaused,
    executionProgress,
    startExecution,
    pauseExecution,
    resumeExecution,
    stopExecution,
  } = useApp();

  const [selectedId, setSelectedId] = useState<string>(executions[0]?.id ?? '');
  const [historySearch, setHistorySearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | ExecutionStatus>('All');
  const filteredExecutions = useMemo(() => {
    const query = historySearch.trim().toLowerCase();
    return executions.filter((execution) => {
      const matchesSearch =
        !query ||
        execution.id.toLowerCase().includes(query) ||
        execution.applicationName.toLowerCase().includes(query) ||
        execution.scenarioTitle.toLowerCase().includes(query);
      return matchesSearch && (statusFilter === 'All' || execution.status === statusFilter);
    });
  }, [executions, historySearch, statusFilter]);
  const selected =
    filteredExecutions.find((execution) => execution.id === selectedId) ?? filteredExecutions[0];

  const totalCount = executions.length;
  const passedCount = executions.filter((e) => e.status === 'Passed').length;
  const failedCount = executions.filter((e) => e.status === 'Failed').length;
  const skippedCount = executions.filter((e) => e.status === 'Skipped').length;
  const totalDuration = executions.reduce((acc, e) => acc + e.durationSec, 0);

  const logColor = (level: string) => {
    switch (level) {
      case 'success':
      case 'assert':
        return 'text-emerald-400';
      case 'error':
        return 'text-rose-400';
      case 'warning':
        return 'text-amber-400';
      case 'action':
        return 'text-blue-400';
      default:
        return 'text-slate-400';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-semibold tracking-tight text-white">Test History & Execution</h2>
            <Badge variant={isExecuting ? 'blue' : 'green'} dot pulse={isExecuting && !isExecutionPaused}>
              {isExecutionPaused ? 'Paused' : isExecuting ? 'Executing Suite' : 'Idle · Ready'}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Monitor live Playwright worker runs, inspect captured screenshots, and audit step-level action logs.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="secondary"
            disabled={!isExecuting || isExecutionPaused || backendConnected}
            title={backendConnected ? 'Pause is unavailable: the connected backend has no pause endpoint.' : 'Pause test execution'}
            icon={<Pause className="h-3.5 w-3.5" />}
            onClick={pauseExecution}
          >
            Pause
          </Button>
          <Button
            variant="violet"
            disabled={!isExecuting || !isExecutionPaused || backendConnected}
            title={backendConnected ? 'Resume is unavailable: the connected backend has no resume endpoint.' : 'Resume test execution'}
            icon={<PlayCircle className="h-3.5 w-3.5" />}
            onClick={resumeExecution}
          >
            Resume
          </Button>
          <Button
            variant="danger"
            disabled={!isExecuting}
            icon={<Square className="h-3.5 w-3.5 fill-current" />}
            onClick={() => void stopExecution()}
          >
            Stop Execution
          </Button>
          <Button
            variant="primary"
            loading={isExecuting}
            icon={<Play className="h-3.5 w-3.5 fill-current" />}
            onClick={() => void startExecution(applications[0]?.id)}
          >
            {isExecuting ? 'Running...' : 'Start Execution'}
          </Button>
        </div>
      </div>

      {backendConnected && (
        <div className="rounded-xl border border-violet-500/20 bg-violet-500/[0.06] px-4 py-3 text-xs leading-relaxed text-slate-400">
          <span className="font-medium text-violet-300">Pause and resume are unavailable.</span>{' '}
          The connected backend currently supports start and stop only; those controls are not simulated for live backend runs.
        </div>
      )}

      {/* Progress Banner */}
      <Card className="p-5">
        <div className="mb-4 grid grid-cols-2 gap-4 sm:grid-cols-5">
          <div>
            <p className="text-[11px] text-slate-500">Total Tests</p>
            <p className="mt-1 font-mono text-xl font-semibold text-white">{totalCount}</p>
          </div>
          <div>
            <p className="flex items-center gap-1 text-[11px] text-emerald-400">
              <CheckCircle2 className="h-3 w-3" /> Passed
            </p>
            <p className="mt-1 font-mono text-xl font-semibold text-emerald-400">{passedCount}</p>
          </div>
          <div>
            <p className="flex items-center gap-1 text-[11px] text-rose-400">
              <XCircle className="h-3 w-3" /> Failed
            </p>
            <p className="mt-1 font-mono text-xl font-semibold text-rose-400">{failedCount}</p>
          </div>
          <div>
            <p className="flex items-center gap-1 text-[11px] text-slate-400">
              <SkipForward className="h-3 w-3" /> Skipped
            </p>
            <p className="mt-1 font-mono text-xl font-semibold text-slate-300">{skippedCount}</p>
          </div>
          <div>
            <p className="flex items-center gap-1 text-[11px] text-slate-400">
              <Clock className="h-3 w-3" /> Duration
            </p>
            <p className="mt-1 font-mono text-xl font-semibold text-slate-100">
              {formatDuration(totalDuration)}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
          <span>{isExecutionPaused ? 'Execution paused' : 'Batch Progress'}</span>
          <span className="font-mono text-blue-400">{executionProgress}%</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0B0F19]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-400 transition-all duration-300"
            style={{ width: `${executionProgress}%` }}
          />
        </div>
      </Card>

      {/* Split View: Table + Browser Preview Inspector */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="overflow-hidden xl:col-span-5">
          <CardHeader
            title="Execution Queue"
            description={`${filteredExecutions.length} runs · Select a run to inspect evidence and logs`}
          />
          <div className="grid grid-cols-1 gap-2 border-b border-[#1F2937] p-3 sm:grid-cols-[1fr_130px]">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="search"
                aria-label="Search test history"
                placeholder="Search runs, apps, scenarios..."
                value={historySearch}
                onChange={(event) => setHistorySearch(event.target.value)}
                className="h-9 w-full rounded-lg border border-[#2B3648] bg-[#0B0F19] pr-3 pl-8 text-xs text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
              />
            </div>
            <select
              aria-label="Filter test history by status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as 'All' | ExecutionStatus)}
              className="h-9 rounded-lg border border-[#2B3648] bg-[#0B0F19] px-2.5 text-xs text-slate-200 focus:border-cyan-500/50 focus:outline-none"
            >
              <option value="All">All statuses</option>
              <option value="Passed">Passed</option>
              <option value="Failed">Failed</option>
              <option value="Running">Running</option>
              <option value="Skipped">Skipped</option>
              <option value="Queued">Queued</option>
              <option value="Stopped">Stopped</option>
            </select>
          </div>
          <div className="divide-y divide-[#1F2937] max-h-[600px] overflow-y-auto">
            {filteredExecutions.map((exec) => {
              const active = selected?.id === exec.id;
              return (
                <button
                  key={exec.id}
                  onClick={() => setSelectedId(exec.id)}
                  className={cn(
                    'history-item w-full px-4 py-3.5 text-left transition-colors cursor-pointer',
                    active ? 'bg-blue-500/10 border-l-2 border-l-blue-500' : 'hover:bg-slate-800/40'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-blue-400">{exec.id}</span>
                    <Badge variant={statusVariant(exec.status)} dot>
                      {exec.status}
                    </Badge>
                  </div>
                  <p className="mt-1 truncate text-xs font-medium text-slate-100">
                    {exec.scenarioTitle}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                    <span>{exec.applicationName}</span>
                    <span className="inline-flex items-center gap-1">
                      <Globe className="h-3 w-3" /> {exec.browser}
                    </span>
                    <span className="font-mono">{formatDuration(exec.durationSec)}</span>
                  </div>
                </button>
              );
            })}
            {filteredExecutions.length === 0 && (
              <p className="px-4 py-8 text-center text-xs text-slate-500">
                No test runs match your search or status filter.
              </p>
            )}
          </div>
        </Card>

        {selected && (
          <Card className="flex flex-col overflow-hidden xl:col-span-7">
            <CardHeader
              title={`${selected.id} · ${selected.applicationName}`}
              description={`${selected.scenarioId} · Executed ${formatDateTime(selected.executedAt)}`}
              action={
                <div className="flex items-center gap-2 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1 rounded-md border border-[#1F2937] bg-[#0B0F19] px-2 py-1">
                    <Monitor className="h-3 w-3" /> {selected.viewport}
                  </span>
                  <Badge variant={statusVariant(selected.status)} dot>
                    {selected.status}
                  </Badge>
                </div>
              }
            />

            {/* Browser Screenshot Preview */}
            <div className="dot-grid border-b border-[#1F2937] bg-[#090D16] p-4">
              <div className="overflow-hidden rounded-xl border border-[#2B3648] bg-[#0B0F19] shadow-xl">
                <img
                  src={selected.screenshotUrl}
                  alt={`Captured screenshot for ${selected.id}`}
                  className="block h-auto w-full object-cover"
                />
              </div>
              {selected.errorMessage && (
                <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                  <span className="font-semibold">Failure Reason:</span> {selected.errorMessage}
                </div>
              )}
            </div>

            {/* Action Logs */}
            <div className="flex flex-1 flex-col">
              <div className="flex items-center justify-between border-b border-[#1F2937] px-5 py-2.5">
                <span className="flex items-center gap-2 text-xs font-medium text-slate-300">
                  <Terminal className="h-3.5 w-3.5 text-slate-400" />
                  Playwright Execution Log
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  Assertions: {selected.assertionsPassed}/{selected.assertionsTotal}
                </span>
              </div>
              <div className="max-h-60 overflow-y-auto bg-[#080C15] p-4 font-mono text-[11px] leading-relaxed">
                {selected.logs.map((log, idx) => (
                  <div key={idx} className="mb-2 flex items-start gap-2.5 last:mb-0">
                    <span className="shrink-0 text-slate-600">{log.timestamp}</span>
                    <span className={cn('w-14 shrink-0 uppercase', logColor(log.level))}>
                      {log.level}
                    </span>
                    <span className="flex-1 text-slate-300">{log.message}</span>
                    {log.durationMs && (
                      <span className="shrink-0 text-slate-600">{log.durationMs}ms</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
};
