import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Globe,
  History,
  Loader2,
  Lock,
  MessageSquare,
  Moon,
  Monitor,
  Play,
  RotateCcw,
  Send,
  Smartphone,
  Sparkles,
  Sun,
  Terminal,
  XCircle,
} from 'lucide-react';
import { cn } from './utils/cn';
import { useApp } from './context/AppContext';
import { FormattedMessage } from './components/ui/FormattedMessage';

interface CheckItem {
  id: string;
  name: string;
  status: 'passed' | 'warning' | 'failed';
  details: string;
  durationMs: number;
}

interface IssueItem {
  id: string;
  severity: 'Critical' | 'High' | 'Medium' | 'Low';
  category: string;
  title: string;
  description: string;
  evidence?: string;
}

interface StructuredBugReport {
  bug_id: string;
  title: string;
  severity: 'Critical' | 'High' | 'Medium' | 'Low';
  summary: string;
  visual_observations: string;
  reproduction_steps: string[];
  expected_result: string;
  actual_result: string;
  console_or_network_errors: string[];
  screenshot_paths: string[];
  trace_path: string | null;
  markdown_path?: string;
}

interface RetestComparison {
  previousJobId: string;
  verdict: 'Fixed' | 'Improved' | 'Unresolved' | 'Regression Detected';
  previousIssues: number;
  currentIssues: number;
  previousFailed: number;
  currentFailed: number;
}

interface LogItem {
  time: string;
  level: string;
  message: string;
}

interface PageStats {
  title: string;
  httpStatus: number;
  loadMs: number;
  links: number;
  buttons: number;
  inputs: number;
  forms: number;
  images: number;
}

interface LiveRun {
  jobId: string;
  url: string;
  status: 'running' | 'completed' | 'failed';
  progress: number;
  currentAction: string;
  startedAt: string;
  finishedAt: string | null;
  durationSec: number;
  screenshotUrl: string | null;
  mobileScreenshotUrl: string | null;
  pageStats: PageStats | null;
  checks: CheckItem[];
  issues: IssueItem[];
  bugReports: StructuredBugReport[];
  retestOf: string | null;
  retestComparison: RetestComparison | null;
  logs: LogItem[];
  summary: {
    total: number;
    passed: number;
    warnings: number;
    failed: number;
    issues: number;
  };
  reportMarkdown: string;
}

interface RunListItem {
  jobId: string;
  url: string;
  status: string;
  startedAt: string;
  durationSec: number;
  summary: LiveRun['summary'];
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

type RightTab = 'checks' | 'issues' | 'chat' | 'report' | 'logs';

export const App: React.FC = () => {
  const { recheckBackend } = useApp();
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    window.localStorage.getItem('bugscout-theme') === 'light' ? 'light' : 'dark'
  );
  const [urlInput, setUrlInput] = useState('');
  const [activeRun, setActiveRun] = useState<LiveRun | null>(null);
  const [recentRuns, setRecentRuns] = useState<RunListItem[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [rightTab, setRightTab] = useState<RightTab>('checks');
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);
  const [generatingBugs, setGeneratingBugs] = useState(false);
  const [retesting, setRetesting] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const pollRef = useRef<number | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem('bugscout-theme', theme);
  }, [theme]);

  const stopPolling = () => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  const fetchRecentRuns = async () => {
    try {
      const { data } = await axios.get<RunListItem[]>('/api/runs');
      setRecentRuns(data);
    } catch {
      // ignore if none
    }
  };

  const pollRun = (jobId: string) => {
    stopPolling();
    const tick = async () => {
      try {
        const { data } = await axios.get<LiveRun>(`/api/run/${jobId}`);
        setActiveRun(data);
        if (data.status === 'completed' || data.status === 'failed') {
          stopPolling();
          void fetchRecentRuns();
          void recheckBackend();
        }
      } catch {
        stopPolling();
      }
    };
    void tick();
    pollRef.current = window.setInterval(() => void tick(), 900);
  };

  useEffect(() => {
    void fetchRecentRuns();
    return () => stopPolling();
  }, []);

  useEffect(() => {
    if (rightTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, rightTab, chatLoading]);

  const handleSendChat = async (promptText?: string) => {
    const text = (promptText ?? chatInput).trim();
    if (!text || chatLoading) return;

    const userMsg: ChatMessage = { role: 'user', content: text };
    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    setChatInput('');
    setChatLoading(true);
    setRightTab('chat');

    try {
      const endpoint = activeRun ? `/api/run/${activeRun.jobId}/chat` : '/api/chat';
      const { data } = await axios.post<{ reply: string }>(endpoint, {
        message: text,
        history: chatMessages,
      });
      setChatMessages((prev) => [...prev, { role: 'assistant', content: data.reply }]);
    } catch {
      setChatMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: 'Sorry, I could not reach the assistant right now. Please try again.',
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleRunTests = async (e?: React.FormEvent, targetUrl = urlInput) => {
    if (e) e.preventDefault();
    const trimmed = targetUrl.trim();
    if (!trimmed) {
      setError('Please enter a website URL.');
      return;
    }
    setError('');
    setStarting(true);
    setViewport('desktop');
    setRightTab('checks');
    setChatMessages([]);
    setChatInput('');
    try {
      const { data } = await axios.post<{ job_id: string; url: string }>('/api/run', {
        url: trimmed,
      });
      setHistoryOpen(false);
      pollRun(data.job_id);
    } catch (err: unknown) {
      const msg =
        axios.isAxiosError(err) && err.response?.data?.detail
          ? String(err.response.data.detail)
          : 'Could not start the test run. Make sure the server is running.';
      setError(msg);
    } finally {
      setStarting(false);
    }
  };

  const handleGenerateBugReports = async () => {
    if (!activeRun) return;
    setGeneratingBugs(true);
    setError('');
    try {
      const { data } = await axios.post<{ bug_reports: StructuredBugReport[] }>(
        `/api/run/${activeRun.jobId}/bug-report`
      );
      setActiveRun((prev) => (prev ? { ...prev, bugReports: data.bug_reports } : prev));
    } catch (err: unknown) {
      const msg =
        axios.isAxiosError(err) && err.response?.data?.detail
          ? String(err.response.data.detail)
          : 'Could not generate bug reports.';
      setError(msg);
    } finally {
      setGeneratingBugs(false);
    }
  };

  const handleRetest = async () => {
    if (!activeRun) return;
    setRetesting(true);
    setError('');
    setViewport('desktop');
    setRightTab('checks');
    try {
      const { data } = await axios.post<{ job_id: string }>(
        `/api/run/${activeRun.jobId}/retest`
      );
      pollRun(data.job_id);
    } catch (err: unknown) {
      const msg =
        axios.isAxiosError(err) && err.response?.data?.detail
          ? String(err.response.data.detail)
          : 'Could not start retest.';
      setError(msg);
    } finally {
      setRetesting(false);
    }
  };

  const handleDownloadJson = () => {
    if (!activeRun) return;
    const blob = new Blob([JSON.stringify(activeRun, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeRun.jobId}-report.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const currentScreenshot =
    viewport === 'mobile' && activeRun?.mobileScreenshotUrl
      ? activeRun.mobileScreenshotUrl
      : activeRun?.screenshotUrl;

  const isRunning = activeRun?.status === 'running' || starting;

  const statusIcon = (status: CheckItem['status']) => {
    if (status === 'passed') return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />;
    if (status === 'warning') return <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />;
    return <XCircle className="h-4 w-4 shrink-0 text-rose-400" />;
  };

  const severityBadge = (severity: IssueItem['severity']) => {
    const styles = {
      Critical: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
      High: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
      Medium: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      Low: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
    };
    return (
      <span className={cn('rounded-full border px-2 py-0.5 text-[10px] font-semibold', styles[severity])}>
        {severity}
      </span>
    );
  };

  return (
    <div className="relative isolate flex h-full min-h-[560px] flex-col overflow-hidden bg-[#0B0F19] text-slate-100">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center overflow-hidden"
      >
        <div className="flex flex-col items-center opacity-[0.045]">
          <img
            src="/bugscout-logo.png"
            alt=""
            className="bugscout-watermark-logo h-56 w-56 object-contain sm:h-80 sm:w-80"
          />
          <span className="-mt-2 text-4xl font-black tracking-[0.2em] text-cyan-200 sm:text-6xl">
            BUGSCOUT
          </span>
        </div>
      </div>
      {/* Minimal Top Bar */}
      <header className="relative z-30 flex min-h-16 shrink-0 flex-wrap items-center gap-2.5 border-b border-[#1F2937] bg-[#111827]/95 px-4 py-2 backdrop-blur-xl sm:gap-4 lg:flex-nowrap lg:px-6">
        <div className="order-1 flex shrink-0 items-center gap-2.5 lg:order-none">
          <div className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-500/35 bg-gradient-to-br from-cyan-500/20 to-blue-500/10 text-cyan-300 shadow-[0_0_24px_rgba(34,211,238,0.12)]">
            <img
              src="/bugscout-logo.png"
              alt="BugScout ladybug logo"
              className="bugscout-logo-mark h-7 w-7 object-contain"
            />
            <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#111827] bg-emerald-400" />
          </div>
          <div className="hidden sm:block">
            <p className="text-sm font-semibold tracking-tight text-white">BugScout</p>
            <p className="text-[10px] text-slate-500">AI website testing</p>
          </div>
        </div>

        {/* URL Input + Run Button */}
        <form onSubmit={handleRunTests} className="order-3 flex w-full min-w-0 basis-full items-center gap-2 lg:order-none lg:mx-auto lg:w-auto lg:max-w-3xl lg:basis-auto lg:flex-1">
          <div className="target-url-field relative flex-1">
            <Globe className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                if (error) setError('');
              }}
              placeholder="Enter website URL to test (e.g. https://example.com)"
              aria-label="Target website URL"
              className="h-10 w-full rounded-xl border border-[#2B3648] bg-[#0B0F19] pr-3 pl-9 font-mono text-xs text-slate-100 placeholder-slate-500 transition-all focus:border-blue-500/70 focus:bg-[#0D1422] focus:outline-none focus:ring-2 focus:ring-blue-500/15 sm:text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={isRunning}
            className={cn(
              'neon-button inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-violet-400/35 bg-gradient-to-r from-violet-600 to-blue-600 px-3.5 text-xs font-semibold text-white shadow-lg shadow-blue-950/30 transition-all hover:-translate-y-0.5 hover:from-violet-500 hover:to-blue-500 hover:shadow-blue-900/30 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer sm:px-4 sm:text-sm',
              isRunning && 'neon-button-running'
            )}
          >
            {isRunning ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Testing...</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Run Tests</span>
              </>
            )}
          </button>
        </form>

        {/* AI Chat & History toggles */}
        <div className="relative order-2 ml-auto flex shrink-0 items-center gap-2 lg:order-none">
          <button
            type="button"
            onClick={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            aria-pressed={theme === 'light'}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#2B3648] bg-[#0B0F19] text-amber-300 transition-colors hover:border-blue-500/40 hover:text-blue-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            onClick={() => setRightTab('chat')}
            title="Open AI Chat assistant"
            className={cn(
              'neon-control neon-chat-control inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer',
              rightTab === 'chat'
                ? 'neon-chat-active'
                : 'border-[#2B3648] bg-[#0B0F19] text-slate-300 hover:text-white'
            )}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>AI Chat</span>
          </button>

          <button
            onClick={() => setHistoryOpen((o) => !o)}
            aria-label="Run history"
            title="Run history"
            className={cn(
              'neon-control neon-history-control inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer',
              historyOpen
                ? 'neon-history-active'
                : 'border-[#2B3648] bg-[#0B0F19] text-slate-300 hover:text-white'
            )}
          >
            <History className="h-3.5 w-3.5" />
            <span className="hidden md:inline">History</span>
            {recentRuns.length > 0 && (
              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                {recentRuns.length}
              </span>
            )}
          </button>

          {historyOpen && (
            <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-xl border border-[#2B3648] bg-[#111827] shadow-2xl z-40">
              <div className="border-b border-[#1F2937] px-4 py-2.5 text-xs font-semibold text-slate-200">
                Recent Runs
              </div>
              <div className="max-h-72 divide-y divide-[#1F2937] overflow-y-auto">
                {recentRuns.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-slate-500">No runs yet</p>
                ) : (
                  recentRuns.map((run) => (
                    <button
                      key={run.jobId}
                      onClick={() => {
                        setHistoryOpen(false);
                        setUrlInput(run.url);
                        pollRun(run.jobId);
                      }}
                      className="w-full px-4 py-3 text-left transition-colors hover:bg-slate-800/60 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-xs text-blue-400">{run.url}</span>
                        <span className="shrink-0 text-[10px] text-slate-500">
                          {run.durationSec}s
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {run.summary.passed} passed · {run.summary.warnings} warn ·{' '}
                        {run.summary.failed} failed
                      </p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </header>

      {error && (
        <div className="relative z-10 border-b border-rose-500/30 bg-rose-500/10 px-6 py-2 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Main Split-Screen Workspace */}
      <div className="relative z-10 grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(580px,auto)_minmax(520px,auto)] overflow-y-auto lg:grid-cols-12 lg:grid-rows-1 lg:overflow-hidden">
        {/* LEFT SIDE — Live Browser Window */}
        <section className="flex min-h-0 flex-col border-b border-[#1F2937] bg-[#080C15] p-3 sm:p-4 lg:col-span-7 lg:border-r lg:border-b-0 overflow-hidden">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[#2B3648] bg-[#111827] shadow-[0_20px_70px_rgba(0,0,0,0.3)]">
            {/* Browser Chrome */}
            <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-[#1F2937] bg-[#0F1623] px-3.5">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/80" />
              </div>

              <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md border border-[#1F2937] bg-[#0B0F19] px-2.5 py-1">
                <Lock className="h-3 w-3 shrink-0 text-emerald-500/80" />
                <span className="truncate font-mono text-[11px] text-slate-300">
                  {activeRun?.url ?? 'about:blank'}
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => setViewport('desktop')}
                  aria-label="Desktop preview"
                  title="Desktop preview"
                  className={cn(
                    'rounded p-1.5 transition-colors cursor-pointer',
                    viewport === 'desktop'
                      ? 'bg-blue-600/20 text-blue-400'
                      : 'text-slate-500 hover:text-slate-300'
                  )}
                >
                  <Monitor className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => setViewport('mobile')}
                  aria-label="Mobile preview"
                  title="Mobile preview"
                  disabled={!activeRun?.mobileScreenshotUrl}
                  className={cn(
                    'rounded p-1.5 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
                    viewport === 'mobile'
                      ? 'bg-blue-600/20 text-blue-400'
                      : 'text-slate-500 hover:text-slate-300'
                  )}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Browser Viewport */}
            <div className="dot-grid relative flex min-h-0 flex-1 items-center justify-center overflow-auto bg-[#0B0F19] p-4 sm:p-6">
              {isRunning && <div className="run-scan-line" aria-hidden="true" />}
              {currentScreenshot ? (
                <img
                  key={currentScreenshot}
                  src={currentScreenshot}
                  alt={`Live view of ${activeRun?.url}`}
                  className={cn(
                    'captured-preview max-h-full rounded-lg border border-[#1F2937] object-contain shadow-lg transition-all',
                    viewport === 'mobile' ? 'max-w-[340px]' : 'w-full'
                  )}
                />
              ) : isRunning ? (
                <div className="flex flex-col items-center gap-3 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-blue-500/25 bg-blue-500/10">
                    <Loader2 className="h-7 w-7 animate-spin text-blue-400" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-200">
                      {activeRun?.currentAction ?? 'Launching browser...'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Opening the target website in Chromium
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex w-full max-w-2xl flex-col items-center px-3 py-8 text-center">
                  <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-blue-500/25 bg-gradient-to-br from-blue-500/15 to-violet-500/10 text-blue-300 shadow-[0_0_40px_rgba(59,130,246,0.1)]">
                    <Globe className="h-6 w-6" />
                  </div>
                  <span className="rounded-full border border-blue-500/20 bg-blue-500/[0.07] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-blue-300">
                    Autonomous website testing
                  </span>
                  <p className="mt-4 text-xl font-semibold tracking-tight text-white sm:text-2xl">
                    See your site through a tester&apos;s eyes.
                  </p>
                  <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-400 sm:text-sm">
                    Run a real browser session and follow page checks, visual evidence, and findings as they happen.
                  </p>
                </div>
              )}

              {/* Subtle live activity caption while running */}
              {activeRun?.status === 'running' && currentScreenshot && (
                <div className="absolute right-4 bottom-4 left-4 flex items-center gap-2 rounded-lg border border-blue-500/30 bg-[#0B0F19]/90 px-3 py-2 text-xs text-slate-200 backdrop-blur">
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-blue-400" />
                  <span className="truncate">{activeRun.currentAction}</span>
                  <span className="ml-auto font-mono text-[11px] text-blue-400">
                    {activeRun.progress}%
                  </span>
                </div>
              )}
            </div>

            {/* Footer Page Stats */}
            {activeRun?.pageStats && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1F2937] bg-[#0F1623] px-4 py-2 text-[11px] text-slate-400">
                <span className="truncate max-w-xs font-medium text-slate-300">
                  {activeRun.pageStats.title || activeRun.url}
                </span>
                <div className="flex items-center gap-3 font-mono">
                  <span>HTTP {activeRun.pageStats.httpStatus}</span>
                  <span>{activeRun.pageStats.loadMs}ms</span>
                  <span>{activeRun.pageStats.links} links</span>
                  <span>{activeRun.pageStats.buttons} buttons</span>
                  <span>{activeRun.pageStats.forms} forms</span>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT SIDE — Live Test Progress & Report */}
        <section className="flex min-h-0 flex-col bg-[#0B0F19] lg:col-span-5 overflow-hidden">
          {!activeRun && rightTab !== 'chat' ? (
            <div className="flex flex-1 flex-col justify-center p-5 sm:p-8">
              <div className="mx-auto w-full max-w-md">
                <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl border border-violet-500/25 bg-violet-500/10 text-violet-300">
                  <FileText className="h-5 w-5" />
                </div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Your live report</p>
                <h2 className="mt-2 text-lg font-semibold tracking-tight text-white">
                  Every finding, in one place.
                </h2>
                <p className="mt-2 max-w-sm text-xs leading-relaxed text-slate-400">
                  Start a run to watch checks complete and review issues with screenshots, browser logs, and a downloadable report.
                </p>
                <div className="mt-6 grid grid-cols-2 gap-2">
                  {[
                    ['Page health', 'Load time & response'],
                    ['Interactions', 'Links, buttons & forms'],
                    ['Accessibility', 'Common a11y checks'],
                    ['Responsive', 'Desktop & mobile view'],
                  ].map(([label, detail]) => (
                    <div key={label} className="rounded-xl border border-[#1F2937] bg-[#111827]/70 p-3">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="text-[11px] font-medium text-slate-200">{label}</span>
                      </div>
                      <p className="mt-1 pl-[22px] text-[10px] text-slate-500">{detail}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-5 flex items-center gap-3 rounded-xl border border-blue-500/20 bg-blue-500/[0.05] p-3.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-300">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-slate-200">Need a second opinion?</p>
                    <p className="mt-0.5 text-[10px] text-slate-500">Ask the AI assistant about QA strategy.</p>
                  </div>
                  <button
                    onClick={() => setRightTab('chat')}
                    className="shrink-0 rounded-lg border border-blue-500/25 bg-blue-500/10 px-2.5 py-1.5 text-[10px] font-semibold text-blue-300 transition-colors hover:bg-blue-500/20 cursor-pointer"
                  >
                    Ask AI
                  </button>
                </div>
              </div>
            </div>
          ) : !activeRun && rightTab === 'chat' ? (
            <div className="flex flex-1 flex-col overflow-hidden p-4">
              <div className="mb-3 flex items-center justify-between border-b border-[#1F2937] pb-3">
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-blue-400" />
                  <h2 className="text-sm font-semibold text-white">AI QA Assistant</h2>
                </div>
                <span className="text-[11px] text-slate-500">Run a URL to attach test context</span>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto pb-4">
                {chatMessages.length === 0 ? (
                  <div className="space-y-4 pt-6">
                    <p className="text-center text-xs text-slate-400">
                      Ask anything about testing, debugging, or run a website test above to analyze its issues live.
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      {[
                        'What checks does BugScout run?',
                        'How should I prioritize website bugs?',
                        'What causes mobile overflow errors?',
                      ].map((q) => (
                        <button
                          key={q}
                          onClick={() => void handleSendChat(q)}
                          className="rounded-lg border border-[#2B3648] bg-[#111827] px-3 py-1.5 text-[11px] text-slate-300 transition-colors hover:border-blue-500/40 hover:text-blue-300 cursor-pointer"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  chatMessages.map((msg, i) => (
                    <div
                      key={i}
                      className={cn(
                        'flex',
                        msg.role === 'user' ? 'justify-end' : 'justify-start'
                      )}
                    >
                      <div
                        className={cn(
                          'max-w-[92%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed',
                          msg.role === 'user'
                            ? 'bg-blue-600 text-white whitespace-pre-wrap'
                            : 'border border-[#1F2937] bg-[#111827] text-slate-200'
                        )}
                      >
                        {msg.role === 'assistant' ? (
                          <FormattedMessage content={msg.content} />
                        ) : (
                          msg.content
                        )}
                      </div>
                    </div>
                  ))
                )}

                {chatLoading && (
                  <div className="flex justify-start">
                    <div className="inline-flex items-center gap-2 rounded-xl border border-[#1F2937] bg-[#111827] px-3.5 py-2.5 text-xs text-slate-400">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-400" />
                      <span>Thinking...</span>
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendChat();
                }}
                className="mt-auto flex items-center gap-2 border-t border-[#1F2937] pt-3"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask the AI assistant anything..."
                  className="h-9 flex-1 rounded-lg border border-[#2B3648] bg-[#111827] px-3 text-xs text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim() || chatLoading}
                  aria-label="Send message"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>
          ) : !activeRun ? null : (
            <>
              {/* Progress & Summary Header */}
              <div className="shrink-0 border-b border-[#1F2937] bg-[#111827] px-5 py-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-blue-400">
                      {activeRun.jobId}
                    </span>
                    <span
                      className={cn(
                        'rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase',
                        activeRun.status === 'completed'
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                          : activeRun.status === 'failed'
                          ? 'border-rose-500/30 bg-rose-500/10 text-rose-400'
                          : 'border-blue-500/30 bg-blue-500/10 text-blue-400'
                      )}
                    >
                      {activeRun.status}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {activeRun.status !== 'running' && (
                      <button
                        onClick={() => void handleRetest()}
                        disabled={retesting}
                        className="inline-flex items-center gap-1 rounded-md border border-[#2B3648] bg-[#0B0F19] px-2.5 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:border-blue-500/40 hover:text-blue-300 cursor-pointer disabled:opacity-50"
                      >
                        {retesting ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3 w-3" />
                        )}
                        Retest
                      </button>
                    )}
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-400">
                      <Clock className="h-3 w-3" />
                      {activeRun.durationSec ? `${activeRun.durationSec}s` : `${activeRun.progress}%`}
                    </span>
                  </div>
                </div>

                {activeRun.retestComparison && (
                  <div
                    className={cn(
                      'mt-2.5 flex items-center justify-between rounded-lg border px-3 py-1.5 text-[11px]',
                      activeRun.retestComparison.verdict === 'Fixed'
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                        : activeRun.retestComparison.verdict === 'Regression Detected'
                        ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                        : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                    )}
                  >
                    <span className="font-semibold">
                      Retest vs {activeRun.retestComparison.previousJobId}:{' '}
                      {activeRun.retestComparison.verdict}
                    </span>
                    <span className="font-mono">
                      Issues {activeRun.retestComparison.previousIssues} →{' '}
                      {activeRun.retestComparison.currentIssues}
                    </span>
                  </div>
                )}

                {/* Progress bar */}
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#0B0F19]">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all duration-300',
                      activeRun.status === 'failed'
                        ? 'bg-rose-500'
                        : activeRun.summary.failed > 0
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                    )}
                    style={{ width: `${activeRun.progress}%` }}
                  />
                </div>

                {/* Counters */}
                <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                  <div className="rounded-lg border border-[#1F2937] bg-[#0B0F19] py-2">
                    <p className="font-mono text-base font-semibold text-emerald-400">
                      {activeRun.summary.passed}
                    </p>
                    <p className="text-[10px] text-slate-500">Passed</p>
                  </div>
                  <div className="rounded-lg border border-[#1F2937] bg-[#0B0F19] py-2">
                    <p className="font-mono text-base font-semibold text-amber-400">
                      {activeRun.summary.warnings}
                    </p>
                    <p className="text-[10px] text-slate-500">Warnings</p>
                  </div>
                  <div className="rounded-lg border border-[#1F2937] bg-[#0B0F19] py-2">
                    <p className="font-mono text-base font-semibold text-rose-400">
                      {activeRun.summary.failed}
                    </p>
                    <p className="text-[10px] text-slate-500">Failed</p>
                  </div>
                  <div className="rounded-lg border border-[#1F2937] bg-[#0B0F19] py-2">
                    <p className="font-mono text-base font-semibold text-slate-200">
                      {activeRun.summary.issues}
                    </p>
                    <p className="text-[10px] text-slate-500">Issues</p>
                  </div>
                </div>
              </div>

              {/* Tabs */}
              <div className="flex shrink-0 items-center justify-between border-b border-[#1F2937] bg-[#0E1422] px-4">
                <div className="flex items-center gap-1">
                  {[
                    { id: 'checks', label: 'Checks', count: activeRun.checks.length },
                    { id: 'issues', label: 'Issues', count: activeRun.issues.length },
                    { id: 'chat', label: 'AI Chat' },
                    { id: 'report', label: 'Report' },
                    { id: 'logs', label: 'Logs' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setRightTab(t.id as RightTab)}
                      className={cn(
                        'neon-tab flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer',
                        rightTab === t.id
                          ? 'neon-tab-active border-cyan-300 text-cyan-300'
                          : 'border-transparent text-slate-400 hover:text-cyan-300'
                      )}
                    >
                      <span>{t.label}</span>
                      {typeof t.count === 'number' && (
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                          {t.count}
                        </span>
                      )}
                    </button>
                  ))}
                </div>

                {activeRun.status !== 'running' && (
                  <div className="flex items-center gap-1">
                    <a
                      href={`/api/run/${activeRun.jobId}/report`}
                      className="inline-flex items-center gap-1 rounded-md border border-[#2B3648] bg-[#111827] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
                    >
                      <Download className="h-3 w-3" />
                      .md
                    </a>
                    <button
                      onClick={handleDownloadJson}
                      className="inline-flex items-center gap-1 rounded-md border border-[#2B3648] bg-[#111827] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                    >
                      <Download className="h-3 w-3" />
                      .json
                    </button>
                  </div>
                )}
              </div>

              {/* Tab Content */}
              <div className="flex-1 overflow-y-auto p-4">
                {rightTab === 'checks' && (
                  <div className="space-y-2.5">
                    {activeRun.checks.length === 0 && (
                      <p className="py-8 text-center text-xs text-slate-500">
                        Running automated checks...
                      </p>
                    )}
                    {activeRun.checks.map((chk) => (
                      <div
                        key={chk.id}
                        className="rounded-lg border border-[#1F2937] bg-[#111827] p-3.5"
                      >
                        <div className="flex items-start gap-2.5">
                          {statusIcon(chk.status)}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-100">{chk.name}</p>
                              <span className="shrink-0 font-mono text-[10px] text-slate-500">
                                {chk.durationMs}ms
                              </span>
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-slate-400">
                              {chk.details}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {rightTab === 'issues' && (
                  <div className="space-y-3">
                    {activeRun.issues.length === 0 ? (
                      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#273244] py-12 text-center">
                        <CheckCircle2 className="mb-2 h-6 w-6 text-emerald-400" />
                        <p className="text-xs font-semibold text-slate-200">No Issues Detected</p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          All automated checks completed cleanly.
                        </p>
                      </div>
                    ) : (
                      <>
                        {activeRun.status !== 'running' && (
                          <div className="flex items-center justify-between gap-2 rounded-lg border border-[#1F2937] bg-[#111827] px-3.5 py-2.5">
                            <span className="text-[11px] text-slate-400">
                              Generate structured QA reports with visual observations & steps
                            </span>
                            <button
                              onClick={() => void handleGenerateBugReports()}
                              disabled={generatingBugs}
                              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-violet-500 cursor-pointer disabled:opacity-60"
                            >
                              {generatingBugs ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Sparkles className="h-3.5 w-3.5" />
                              )}
                              {generatingBugs ? 'Generating...' : 'Generate Bug Report'}
                            </button>
                          </div>
                        )}

                        {/* Structured Bug Reports (from bugrepor.py + generate.py) */}
                        {activeRun.bugReports?.length > 0 && (
                          <div className="space-y-3">
                            {activeRun.bugReports.map((br) => (
                              <div
                                key={br.bug_id}
                                className="rounded-xl border border-violet-500/30 bg-[#111827] p-4 space-y-3"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-mono text-[11px] font-semibold text-violet-300">
                                    {br.bug_id}
                                  </span>
                                  {severityBadge(br.severity)}
                                </div>
                                <h4 className="text-xs font-semibold text-white">{br.title}</h4>
                                <p className="text-xs leading-relaxed text-slate-300">
                                  {br.summary}
                                </p>

                                <div className="rounded-lg border border-[#1F2937] bg-[#0B0F19] p-3">
                                  <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-400">
                                    Visual Observations
                                  </p>
                                  <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                                    {br.visual_observations}
                                  </p>
                                </div>

                                <div>
                                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                    Steps to Reproduce
                                  </p>
                                  <ol className="mt-1 space-y-1 text-[11px] text-slate-300">
                                    {br.reproduction_steps.map((step, i) => (
                                      <li key={i} className="flex items-start gap-2">
                                        <span className="font-mono text-[10px] text-slate-500">
                                          {i + 1}.
                                        </span>
                                        <span>{step}</span>
                                      </li>
                                    ))}
                                  </ol>
                                </div>

                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                  <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.05] p-2.5">
                                    <p className="text-[10px] font-semibold uppercase text-emerald-400">
                                      Expected
                                    </p>
                                    <p className="mt-1 text-[11px] text-slate-200">
                                      {br.expected_result}
                                    </p>
                                  </div>
                                  <div className="rounded-lg border border-rose-500/20 bg-rose-500/[0.05] p-2.5">
                                    <p className="text-[10px] font-semibold uppercase text-rose-400">
                                      Actual
                                    </p>
                                    <p className="mt-1 text-[11px] text-slate-200">
                                      {br.actual_result}
                                    </p>
                                  </div>
                                </div>

                                {br.console_or_network_errors?.length > 0 && (
                                  <div className="rounded-lg bg-[#080C15] p-2.5 font-mono text-[10px] text-rose-300">
                                    {br.console_or_network_errors.map((e, i) => (
                                      <p key={i}>{e}</p>
                                    ))}
                                  </div>
                                )}

                                <div className="space-y-1 border-t border-[#1F2937] pt-2 font-mono text-[10px] text-slate-400 break-all">
                                  <p>
                                    <span className="text-slate-500">Trace:</span>{' '}
                                    {br.trace_path || 'N/A'}
                                  </p>
                                  <p>
                                    <span className="text-slate-500">Screenshots:</span>{' '}
                                    {br.screenshot_paths.length > 0
                                      ? br.screenshot_paths.join(', ')
                                      : 'None'}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {activeRun.issues.map((issue) => (
                          <div
                            key={issue.id}
                            className="rounded-lg border border-[#1F2937] bg-[#111827] p-4"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-semibold text-slate-400">
                                {issue.id} · {issue.category}
                              </span>
                              {severityBadge(issue.severity)}
                            </div>
                            <p className="mt-1.5 text-xs font-semibold text-white">{issue.title}</p>
                            <p className="mt-1 text-xs leading-relaxed text-slate-400">
                              {issue.description}
                            </p>
                            {issue.evidence && (
                              <p className="mt-2 rounded bg-[#080C15] px-2.5 py-1.5 font-mono text-[10px] text-slate-300 break-all">
                                {issue.evidence}
                              </p>
                            )}
                            <div className="mt-2.5 flex justify-end">
                              <button
                                onClick={() =>
                                  void handleSendChat(
                                    `Explain ${issue.id} (${issue.title}) and how to fix it.`
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-[#2B3648] bg-[#0B0F19] px-2.5 py-1 text-[10px] font-medium text-blue-400 transition-colors hover:border-blue-500/40 hover:bg-blue-500/10 cursor-pointer"
                              >
                                <MessageSquare className="h-3 w-3" />
                                Ask AI about this issue
                              </button>
                            </div>
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                )}

                {rightTab === 'chat' && (
                  <div className="flex h-full min-h-[360px] flex-col">
                    <div className="flex-1 space-y-3 overflow-y-auto pb-4">
                      {chatMessages.length === 0 ? (
                        <div className="space-y-4 pt-4">
                          <div className="flex flex-col items-center text-center">
                            <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl border border-blue-500/30 bg-blue-500/10 text-blue-400">
                              <MessageSquare className="h-5 w-5" />
                            </div>
                            <p className="text-xs font-semibold text-slate-200">
                              Ask AI Assistant about this run
                            </p>
                            <p className="mt-1 max-w-xs text-[11px] text-slate-400">
                              Discuss detected issues, root causes, prioritization, or step-by-step fixes for{' '}
                              <span className="font-mono text-slate-300">{activeRun.jobId}</span>.
                            </p>
                          </div>

                          <div className="flex flex-wrap justify-center gap-2">
                            {[
                              'Which issue should I fix first?',
                              'How do I fix these issues?',
                              'Summarize this test run',
                              'Explain the console or network errors',
                            ].map((q) => (
                              <button
                                key={q}
                                onClick={() => void handleSendChat(q)}
                                className="rounded-lg border border-[#2B3648] bg-[#111827] px-3 py-1.5 text-[11px] text-slate-300 transition-colors hover:border-blue-500/40 hover:text-blue-300 cursor-pointer"
                              >
                                {q}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        chatMessages.map((msg, i) => (
                          <div
                            key={i}
                            className={cn(
                              'flex',
                              msg.role === 'user' ? 'justify-end' : 'justify-start'
                            )}
                          >
                            <div
                              className={cn(
                                'max-w-[92%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed',
                                msg.role === 'user'
                                  ? 'bg-blue-600 text-white whitespace-pre-wrap'
                                  : 'border border-[#1F2937] bg-[#111827] text-slate-200'
                              )}
                            >
                              {msg.role === 'assistant' ? (
                                <FormattedMessage content={msg.content} />
                              ) : (
                                msg.content
                              )}
                            </div>
                          </div>
                        ))
                      )}

                      {chatLoading && (
                        <div className="flex justify-start">
                          <div className="inline-flex items-center gap-2 rounded-xl border border-[#1F2937] bg-[#111827] px-3.5 py-2.5 text-xs text-slate-400">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-400" />
                            <span>Thinking...</span>
                          </div>
                        </div>
                      )}
                      <div ref={chatEndRef} />
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSendChat();
                      }}
                      className="mt-auto flex items-center gap-2 border-t border-[#1F2937] pt-3"
                    >
                      <input
                        type="text"
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder="Ask about any issue, bug ID, or how to fix it..."
                        className="h-9 flex-1 rounded-lg border border-[#2B3648] bg-[#111827] px-3 text-xs text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!chatInput.trim() || chatLoading}
                        aria-label="Send message"
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  </div>
                )}

                {rightTab === 'report' && (
                  <pre className="whitespace-pre-wrap rounded-xl border border-[#1F2937] bg-[#080C15] p-4 font-mono text-[11px] leading-relaxed text-slate-300">
                    {activeRun.reportMarkdown || 'Report is being generated...'}
                  </pre>
                )}

                {rightTab === 'logs' && (
                  <div className="rounded-xl border border-[#1F2937] bg-[#080C15] p-4 font-mono text-[11px] leading-relaxed">
                    <div className="mb-2 flex items-center gap-1.5 text-slate-500">
                      <Terminal className="h-3.5 w-3.5" />
                      <span>Execution Log</span>
                    </div>
                    {activeRun.logs.map((l, i) => (
                      <div key={i} className="mb-1.5 flex items-start gap-2">
                        <span className="shrink-0 text-slate-600">{l.time}</span>
                        <span
                          className={cn(
                            'w-12 shrink-0 uppercase',
                            l.level === 'success'
                              ? 'text-emerald-400'
                              : l.level === 'error'
                              ? 'text-rose-400'
                              : 'text-blue-400'
                          )}
                        >
                          {l.level}
                        </span>
                        <span className="text-slate-300">{l.message}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};

export default App;
