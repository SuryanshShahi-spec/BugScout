import React, { useMemo, useState } from 'react';
import axios from 'axios';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bug,
  Download,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge, statusVariant } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { downloadCsv, downloadJson, formatDateTime } from '../utils/format';
import type { BugCategory, BugReport, BugSeverity } from '../types';

const severityOrder: Record<BugSeverity, number> = {
  Critical: 4,
  High: 3,
  Medium: 2,
  Low: 1,
};

export const BugsPage: React.FC = () => {
  const { bugs, deleteBug, retestBug, globalSearch, addToast } = useApp();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | BugCategory>('All');
  const [severityFilter, setSeverityFilter] = useState<'All' | BugSeverity>('All');
  const [sortBy, setSortBy] = useState<'severity' | 'date'>('severity');
  const [selectedBug, setSelectedBug] = useState<BugReport | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BugReport | null>(null);
  const [zoomScreenshot, setZoomScreenshot] = useState<string | null>(null);
  const [recommendation, setRecommendation] = useState<{ bugId: string; text: string } | null>(null);
  const [recommendationLoading, setRecommendationLoading] = useState(false);

  const query = (search || globalSearch).toLowerCase();

  const filtered = useMemo(() => {
    return bugs
      .filter((b) => {
        const matchesQuery =
          !query ||
          b.id.toLowerCase().includes(query) ||
          b.title.toLowerCase().includes(query) ||
          b.applicationName.toLowerCase().includes(query) ||
          b.affectedPage.toLowerCase().includes(query);
        const matchesCat = categoryFilter === 'All' || b.category === categoryFilter;
        const matchesSev = severityFilter === 'All' || b.severity === severityFilter;
        return matchesQuery && matchesCat && matchesSev;
      })
      .sort((a, b) => {
        if (sortBy === 'severity') return severityOrder[b.severity] - severityOrder[a.severity];
        return new Date(b.firstDetectedAt).getTime() - new Date(a.firstDetectedAt).getTime();
      });
  }, [bugs, query, categoryFilter, severityFilter, sortBy]);

  const handleExportJson = () => {
    downloadJson(filtered, `autoqa-bug-reports-${new Date().toISOString().slice(0, 10)}.json`);
    addToast({ title: 'Report exported (JSON)', description: `${filtered.length} bug reports saved.`, type: 'success' });
  };

  const handleExportCsv = () => {
    downloadCsv(
      filtered.map((b) => ({
        ID: b.id,
        Title: b.title,
        Application: b.applicationName,
        Page: b.affectedPage,
        Category: b.category,
        Severity: b.severity,
        Reproducibility: b.reproducibility,
        Status: b.retestStatus,
        DetectedAt: b.firstDetectedAt,
      })),
      `autoqa-bug-reports-${new Date().toISOString().slice(0, 10)}.csv`
    );
    addToast({ title: 'Report exported (CSV)', description: `${filtered.length} bug reports saved.`, type: 'success' });
  };

  const handleGetRecommendation = async () => {
    if (!selectedBug || recommendationLoading) return;
    const bug = selectedBug;
    setRecommendationLoading(true);

    try {
      const { data } = await axios.post<{ reply: string }>('/api/chat', {
        message: [
          'Recommend a practical code fix for this reported bug. Explain the likely cause and give concise implementation steps.',
          `ID: ${bug.id}`,
          `Title: ${bug.title}`,
          `Severity: ${bug.severity}`,
          `Description: ${bug.description}`,
          `Affected page: ${bug.affectedPage}`,
          `Expected: ${bug.expectedBehavior}`,
          `Actual: ${bug.actualBehavior}`,
          `Reproduction steps: ${bug.reproductionSteps.join('; ')}`,
          `Logs: ${bug.logs.join('; ')}`,
        ].join('\n'),
        history: [],
      });
      if (!data.reply?.trim()) throw new Error('The assistant returned an empty recommendation.');
      setRecommendation({ bugId: bug.id, text: data.reply });
    } catch (error: unknown) {
      const description =
        axios.isAxiosError(error) && error.response?.data?.detail
          ? String(error.response.data.detail)
          : error instanceof Error
          ? error.message
          : 'The recommendation could not be generated.';
      addToast({ title: 'AI recommendation unavailable', description, type: 'error' });
    } finally {
      setRecommendationLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-white">Bug Report</h2>
          <p className="mt-1 text-sm text-slate-400">
            Reproducible defects detected autonomously with screenshots, steps, and execution logs.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={<Download className="h-3.5 w-3.5" />}
            onClick={handleExportCsv}
          >
            Export CSV
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={<Download className="h-3.5 w-3.5" />}
            onClick={handleExportJson}
          >
            Export Report
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search bug ID, title, application, or route..."
              className="h-9 w-full rounded-lg border border-[#2B3648] bg-[#0B0F19] pr-3 pl-9 text-xs text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'All' | BugCategory)}
              className="h-9 w-full rounded-lg border border-[#2B3648] bg-[#0B0F19] px-3 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
            >
              <option value="All">All Categories</option>
              <option value="Functional">Functional Bugs</option>
              <option value="Visual">Visual Bugs</option>
              <option value="Usability">Usability Issues</option>
              <option value="Accessibility">Accessibility Issues</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as 'All' | BugSeverity)}
              className="h-9 w-full rounded-lg border border-[#2B3648] bg-[#0B0F19] px-3 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
            >
              <option value="All">All Severities</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'severity' | 'date')}
              className="h-9 w-full rounded-lg border border-[#2B3648] bg-[#0B0F19] px-3 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
            >
              <option value="severity">Sort: Severity</option>
              <option value="date">Sort: Newest First</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Bug Table */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Bug className="h-5 w-5" />}
          title="No bug reports match your filters"
          description="Great news—or try clearing filters to inspect all historical detections."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#1F2937] bg-[#0D1320] text-[11px] font-medium uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Bug ID</th>
                  <th className="px-5 py-3">Title & Affected Page</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3">Severity</th>
                  <th className="px-5 py-3">Reproducibility</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Detected</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F2937]">
                {filtered.map((bug) => (
                  <tr
                    key={bug.id}
                    onClick={() => setSelectedBug(bug)}
                    className="bug-report-row cursor-pointer transition-colors hover:bg-slate-800/40"
                  >
                    <td className="px-5 py-3.5 font-mono font-semibold text-rose-400">{bug.id}</td>
                    <td className="max-w-sm px-5 py-3.5">
                      <p className="truncate font-medium text-slate-100">{bug.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {bug.applicationName} ·{' '}
                        <span className="font-mono text-blue-400">{bug.affectedPage}</span>
                      </p>
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge variant="violet">{bug.category}</Badge>
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge variant={statusVariant(bug.severity)} dot>
                        {bug.severity}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-slate-300">{bug.reproducibility}</td>
                    <td className="px-5 py-3.5">
                      <Badge variant={statusVariant(bug.retestStatus)} dot>
                        {bug.retestStatus}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-slate-400">
                      {formatDateTime(bug.firstDetectedAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedBug(bug);
                          }}
                        >
                          Inspect
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          icon={<Trash2 className="h-3.5 w-3.5" />}
                          aria-label={`Delete ${bug.id}`}
                          title={`Delete ${bug.id}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget(bug);
                          }}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Detailed Bug Inspection Drawer */}
      <AnimatePresence>
        {selectedBug && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedBug(null)}
              className="absolute inset-0 bg-black/65 backdrop-blur-[1px]"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-[#2B3648] bg-[#111827] shadow-2xl"
              role="dialog"
              aria-label={`Bug details ${selectedBug.id}`}
            >
              <div className="flex items-start justify-between gap-4 border-b border-[#1F2937] px-6 py-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-rose-400">
                      {selectedBug.id}
                    </span>
                    <Badge variant={statusVariant(selectedBug.severity)} dot>
                      {selectedBug.severity}
                    </Badge>
                    <Badge variant="violet">{selectedBug.category}</Badge>
                    <Badge variant={statusVariant(selectedBug.retestStatus)} dot>
                      {selectedBug.retestStatus}
                    </Badge>
                  </div>
                  <h3 className="mt-2 text-base font-semibold text-white">{selectedBug.title}</h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {selectedBug.applicationName} ·{' '}
                    <span className="font-mono text-blue-400">{selectedBug.affectedPage}</span> ·{' '}
                    {selectedBug.browser} ({selectedBug.viewport})
                  </p>
                </div>
                <button
                  onClick={() => setSelectedBug(null)}
                  aria-label="Close drawer"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
                <p className="text-xs leading-relaxed text-slate-300">{selectedBug.description}</p>

                {/* Screenshot Evidence */}
                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Screenshot Evidence
                  </p>
                  <div className="overflow-hidden rounded-xl border border-[#2B3648] bg-[#0B0F19]">
                    <button
                      type="button"
                      className="group block w-full cursor-zoom-in"
                      aria-label="Zoom screenshot evidence"
                      onClick={() => setZoomScreenshot(selectedBug.screenshotUrl)}
                    >
                      <img
                        src={selectedBug.screenshotUrl}
                        alt={`Screenshot for ${selectedBug.id}`}
                        className="block h-auto w-full transition-transform duration-200 group-hover:scale-[1.015]"
                      />
                    </button>
                  </div>
                </div>

                {/* Expected vs Actual */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                      Expected Behavior
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                      {selectedBug.expectedBehavior}
                    </p>
                  </div>
                  <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.05] p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-400">
                      Actual Behavior
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                      {selectedBug.actualBehavior}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-violet-500/20 bg-violet-500/[0.05] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-violet-300">
                        <Sparkles className="h-3.5 w-3.5" />
                        AI fix recommendation
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Generated from this report&apos;s evidence by the connected assistant.
                      </p>
                    </div>
                    <Button
                      variant="violet"
                      size="sm"
                      icon={
                        recommendationLoading
                          ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          : <Sparkles className="h-3.5 w-3.5" />
                      }
                      loading={recommendationLoading}
                      onClick={() => void handleGetRecommendation()}
                    >
                      {recommendationLoading ? 'Analyzing...' : 'Get recommendation'}
                    </Button>
                  </div>
                  {recommendation?.bugId === selectedBug.id && (
                    <p className="mt-3 whitespace-pre-wrap border-t border-violet-500/15 pt-3 text-xs leading-relaxed text-slate-200">
                      {recommendation.text}
                    </p>
                  )}
                </div>

                {/* Reproduction Steps */}
                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Reproduction Steps
                  </p>
                  <ol className="space-y-1.5 rounded-xl border border-[#1F2937] bg-[#0B0F19] p-4 text-xs text-slate-200">
                    {selectedBug.reproductionSteps.map((step, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="font-mono text-[10px] text-blue-400">{idx + 1}.</span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                {/* Execution Logs */}
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <Terminal className="h-3.5 w-3.5" /> Captured Execution Logs
                  </p>
                  <div className="rounded-xl border border-[#1F2937] bg-[#080C15] p-4 font-mono text-[11px] leading-relaxed text-rose-300/90">
                    {selectedBug.logs.map((line, i) => (
                      <p key={i} className="mb-1 last:mb-0">
                        {line}
                      </p>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[#1F2937] px-6 py-3.5">
                <span className="text-[11px] text-slate-500">
                  First detected: {formatDateTime(selectedBug.firstDetectedAt)} · Reproducibility:{' '}
                  <span className="text-slate-300">{selectedBug.reproducibility}</span>
                </span>
                <Button
                  variant="primary"
                  size="sm"
                  loading={selectedBug.retestStatus === 'Retesting'}
                  icon={<RotateCcw className="h-3.5 w-3.5" />}
                  onClick={() => void retestBug(selectedBug.id)}
                >
                  Trigger Retest
                </Button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteBug(deleteTarget.id);
            if (selectedBug?.id === deleteTarget.id) setSelectedBug(null);
          }
        }}
        title="Delete Bug Report"
        description={`Delete ${deleteTarget?.id} — "${deleteTarget?.title}"? This removes the report from the current workspace.`}
        confirmLabel="Delete"
        variant="danger"
      />

      <AnimatePresence>
        {zoomScreenshot && (
          <motion.div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
            role="dialog"
            aria-label="Screenshot preview"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setZoomScreenshot(null)}
          >
            <button
              type="button"
              aria-label="Close screenshot preview"
              className="absolute top-4 right-4 rounded-lg border border-white/15 bg-black/40 p-2 text-white hover:bg-black/70"
              onClick={() => setZoomScreenshot(null)}
            >
              <X className="h-5 w-5" />
            </button>
            <motion.img
              src={zoomScreenshot}
              alt="Expanded bug screenshot evidence"
              className="max-h-full max-w-full rounded-xl border border-white/15 object-contain shadow-2xl"
              initial={{ scale: 0.97 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.97 }}
              onClick={(event) => event.stopPropagation()}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
