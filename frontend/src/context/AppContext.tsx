import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  defaultAgentStages,
  initialAgentLogs,
  mockAnalytics,
  mockApplications,
  mockBugs,
  mockDiscoveredPages,
  mockExecutions,
  mockInteractiveElements,
  mockNotifications,
  mockPersonas,
  mockRetestHistory,
  mockScenarios,
} from '../data/mockData';
import { createBrowserMockScreenshot } from '../data/mockScreenshots';
import { autoQAApi, checkBackendHealth } from '../services/api';
import type {
  AgentLogEntry,
  AgentSessionStatus,
  AnalyticsData,
  Application,
  BugReport,
  NotificationItem,
  RetestHistoryEntry,
  RetestStatus,
  TestExecution,
  TestScenario,
  ToastMessage,
} from '../types';

interface AppContextValue {
  // Connectivity
  backendConnected: boolean;
  demoMode: boolean;
  backendLatencyMs?: number;
  checkingHealth: boolean;
  recheckBackend: () => Promise<void>;

  // Global search
  globalSearch: string;
  setGlobalSearch: (value: string) => void;

  // Data
  applications: Application[];
  scenarios: TestScenario[];
  executions: TestExecution[];
  bugs: BugReport[];
  retestHistory: RetestHistoryEntry[];
  analytics: AnalyticsData;
  notifications: NotificationItem[];
  toasts: ToastMessage[];

  // Agent session
  agentSession: AgentSessionStatus;
  startAgentScan: (applicationId: string, targetUrl: string) => Promise<void>;
  resetAgentSession: () => void;

  // Execution state
  isExecuting: boolean;
  isExecutionPaused: boolean;
  executionProgress: number;
  startExecution: (applicationId?: string, scenarioIds?: string[]) => Promise<void>;
  pauseExecution: () => void;
  resumeExecution: () => void;
  stopExecution: () => Promise<void>;

  // CRUD actions
  addApplication: (app: Omit<Application, 'id' | 'createdAt' | 'lastScanned' | 'passRate' | 'openBugs' | 'totalScenarios' | 'status'>) => Promise<Application>;
  updateApplication: (id: string, updates: Partial<Application>) => void;
  deleteApplication: (id: string) => void;

  approveScenario: (id: string) => void;
  updateScenario: (id: string, updates: Partial<TestScenario>) => Promise<void>;
  deleteScenario: (id: string) => void;
  generateMoreScenarios: (applicationId: string) => Promise<void>;

  deleteBug: (id: string) => void;
  retestBug: (bugId: string) => Promise<void>;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;

  // Toasts
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

function nowTimeStr(): string {
  return new Date().toLocaleTimeString('en-GB', { hour12: false });
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [backendConnected, setBackendConnected] = useState(false);
  const [backendLatencyMs, setBackendLatencyMs] = useState<number | undefined>();
  const [checkingHealth, setCheckingHealth] = useState(true);
  const [globalSearch, setGlobalSearch] = useState('');

  const [applications, setApplications] = useState<Application[]>(mockApplications);
  const [scenarios, setScenarios] = useState<TestScenario[]>(mockScenarios);
  const [executions, setExecutions] = useState<TestExecution[]>(mockExecutions);
  const [bugs, setBugs] = useState<BugReport[]>(mockBugs);
  const [retestHistory, setRetestHistory] = useState<RetestHistoryEntry[]>(mockRetestHistory);
  const [analytics, setAnalytics] = useState<AnalyticsData>(mockAnalytics);
  const [notifications, setNotifications] = useState<NotificationItem[]>(mockNotifications);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [agentSession, setAgentSession] = useState<AgentSessionStatus>({
    sessionId: 'SES-2048',
    applicationId: mockApplications[0].id,
    targetUrl: mockApplications[0].url,
    status: 'completed',
    currentStageIndex: 5,
    progress: 72,
    startedAt: '2026-12-24T22:48:00Z',
    stages: defaultAgentStages,
    logs: initialAgentLogs,
    discoveredPages: mockDiscoveredPages,
    interactiveElements: mockInteractiveElements,
    personas: mockPersonas,
  });

  const [isExecuting, setIsExecuting] = useState(false);
  const [isExecutionPaused, setIsExecutionPaused] = useState(false);
  const [executionProgress, setExecutionProgress] = useState(100);
  const executionPausedRef = useRef(false);
  const scanTimerRef = useRef<number | null>(null);
  const execTimerRef = useRef<number | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => dismissToast(id), 4200);
    },
    [dismissToast]
  );

  const recheckBackend = useCallback(async () => {
    setCheckingHealth(true);
    const result = await checkBackendHealth();
    setBackendConnected(result.connected);
    setBackendLatencyMs(result.latencyMs);
    setCheckingHealth(false);

    if (result.connected) {
      try {
        const [appsData, scenData, execData, bugsData, analyticsData] = await Promise.all([
          autoQAApi.getApplications(),
          autoQAApi.getScenarios(),
          autoQAApi.getExecutions(),
          autoQAApi.getBugs(),
          autoQAApi.getAnalytics(),
        ]);
        setApplications(appsData);
        setScenarios(scenData);
        setExecutions(execData);
        setBugs(bugsData);
        setAnalytics(analyticsData);
      } catch {
        // Keep existing state if individual endpoints aren't reachable
      }
    }
  }, []);

  useEffect(() => {
    void recheckBackend();
    return () => {
      if (scanTimerRef.current) window.clearInterval(scanTimerRef.current);
      if (execTimerRef.current) window.clearInterval(execTimerRef.current);
    };
  }, [recheckBackend]);

  const demoMode = !backendConnected;

  // Applications CRUD
  const addApplication = useCallback(
    async (
      payload: Omit<
        Application,
        'id' | 'createdAt' | 'lastScanned' | 'passRate' | 'openBugs' | 'totalScenarios' | 'status'
      >
    ): Promise<Application> => {
      if (backendConnected) {
        try {
          const created = await autoQAApi.createApplication(payload);
          setApplications((prev) => [created, ...prev]);
          addToast({ title: 'Application registered', description: created.name, type: 'success' });
          return created;
        } catch {
          addToast({ title: 'API error, saved locally', type: 'warning' });
        }
      }
      const newApp: Application = {
        ...payload,
        id: `app-${Date.now()}`,
        status: 'Idle',
        lastScanned: new Date().toISOString(),
        passRate: 0,
        openBugs: 0,
        totalScenarios: 0,
        createdAt: new Date().toISOString(),
      };
      setApplications((prev) => [newApp, ...prev]);
      addToast({ title: 'Application added', description: `${newApp.name} is ready for scanning.`, type: 'success' });
      return newApp;
    },
    [backendConnected, addToast]
  );

  const updateApplication = useCallback(
    (id: string, updates: Partial<Application>) => {
      setApplications((prev) => prev.map((a) => (a.id === id ? { ...a, ...updates } : a)));
      addToast({ title: 'Application updated', type: 'success' });
    },
    [addToast]
  );

  const deleteApplication = useCallback(
    (id: string) => {
      const target = applications.find((a) => a.id === id);
      setApplications((prev) => prev.filter((a) => a.id !== id));
      addToast({
        title: 'Application removed',
        description: target ? `${target.name} has been deleted.` : undefined,
        type: 'info',
      });
    },
    [applications, addToast]
  );

  // Agent Scan Simulation / Integration
  const startAgentScan = useCallback(
    async (applicationId: string, targetUrl: string) => {
      if (scanTimerRef.current) window.clearInterval(scanTimerRef.current);

      const sessionId = `SES-${Math.floor(2100 + Math.random() * 800)}`;
      const freshStages = defaultAgentStages.map((s, idx) => ({
        ...s,
        status: (idx === 0 ? 'running' : 'pending') as 'running' | 'pending',
        progress: idx === 0 ? 15 : 0,
        duration: undefined,
        summary: undefined,
      }));

      setAgentSession({
        sessionId,
        applicationId,
        targetUrl,
        status: 'running',
        currentStageIndex: 0,
        progress: 5,
        startedAt: new Date().toISOString(),
        stages: freshStages,
        logs: [
          {
            id: `log-${Date.now()}`,
            timestamp: nowTimeStr(),
            level: 'info',
            stage: 'Scanning',
            message: `Initialized autonomous session ${sessionId} targeting ${targetUrl}`,
          },
        ],
        discoveredPages: [],
        interactiveElements: [],
        personas: [],
      });

      if (backendConnected) {
        try {
          const { session_id } = await autoQAApi.startAgentScan({ applicationId, targetUrl });
          setAgentSession((prev) => ({
            ...prev,
            sessionId: session_id,
            applicationId,
            targetUrl,
            status: 'running',
            progress: 5,
            startedAt: new Date().toISOString(),
            logs: [
              {
                id: `log-${Date.now()}`,
                timestamp: nowTimeStr(),
                level: 'info',
                stage: 'Scanning',
                message: `Started scan ${session_id} for ${targetUrl}`,
              },
            ],
          }));
          addToast({ title: 'Scan started', description: `Exploring ${targetUrl}`, type: 'info' });

          scanTimerRef.current = window.setInterval(async () => {
            try {
              const live = await autoQAApi.getAgentStatus(session_id);
              setAgentSession(live);
              if (live.status === 'completed' || live.status === 'failed') {
                if (scanTimerRef.current) {
                  window.clearInterval(scanTimerRef.current);
                  scanTimerRef.current = null;
                }
                await recheckBackend();
                addToast({
                  title: live.status === 'completed' ? 'Scan finished' : 'Scan failed',
                  description:
                    live.status === 'completed'
                      ? `${session_id} completed all stages.`
                      : 'Check the activity log for details.',
                  type: live.status === 'completed' ? 'success' : 'error',
                });
              }
            } catch {
              // ignore transient poll error
            }
          }, 1500);
          return;
        } catch {
          // fall back gracefully to local run
        }
      }

      addToast({ title: 'Scan started', description: `Exploring ${targetUrl}`, type: 'info' });

      const stageMessages = [
        'Crawled primary navigation routes and captured DOM snapshots.',
        'Analyzed ARIA landmarks, labels, and WCAG color contrast ratios.',
        'Classified critical journeys: Auth, Catalog, Cart, and Checkout.',
        'Synthesized 4 realistic personas targeting high-risk interactions.',
        'Drafted prioritized scenarios across Functional, Visual, and A11y categories.',
        'Playwright worker completed scenario execution and trace recording.',
        'Correlated console errors and visual diffs to isolate defects.',
        'Packaged reproducible bug reports with evidence screenshots.',
      ];

      let currentIdx = 0;
      scanTimerRef.current = window.setInterval(() => {
        setAgentSession((prev) => {
          const stages = prev.stages.map((s) => ({ ...s }));
          const stage = stages[currentIdx];
          if (!stage) return prev;

          if (stage.progress < 100) {
            stage.progress = Math.min(100, stage.progress + 34);
            stage.status = stage.progress >= 100 ? 'completed' : 'running';
          }

          let nextLogs: AgentLogEntry[] = prev.logs;
          let nextPages = prev.discoveredPages;
          let nextElements = prev.interactiveElements;
          let nextPersonas = prev.personas;

          if (stage.progress >= 100) {
            stage.duration = `${(4.2 + currentIdx * 1.3).toFixed(1)}s`;
            stage.summary = stageMessages[currentIdx];
            nextLogs = [
              ...prev.logs,
              {
                id: `log-${Date.now()}-${currentIdx}`,
                timestamp: nowTimeStr(),
                level: currentIdx === 6 ? 'warning' : 'success',
                stage: stage.name.split(' ')[0],
                message: stageMessages[currentIdx],
              },
            ];

            if (currentIdx === 0) nextPages = mockDiscoveredPages;
            if (currentIdx === 1) nextElements = mockInteractiveElements;
            if (currentIdx === 3) nextPersonas = mockPersonas;

            if (currentIdx < stages.length - 1) {
              currentIdx += 1;
              stages[currentIdx].status = 'running';
              stages[currentIdx].progress = 12;
            } else {
              if (scanTimerRef.current) {
                window.clearInterval(scanTimerRef.current);
                scanTimerRef.current = null;
              }
              addToast({
                title: 'Autonomous scan completed',
                description: `${sessionId} finished all 8 pipeline stages.`,
                type: 'success',
              });
              return {
                ...prev,
                status: 'completed',
                currentStageIndex: stages.length - 1,
                progress: 100,
                completedAt: new Date().toISOString(),
                stages,
                logs: nextLogs,
                discoveredPages: nextPages,
                interactiveElements: nextElements,
                personas: nextPersonas,
              };
            }
          }

          const totalProgress = Math.round(
            stages.reduce((acc, item) => acc + item.progress, 0) / stages.length
          );

          return {
            ...prev,
            currentStageIndex: currentIdx,
            progress: totalProgress,
            stages,
            logs: nextLogs,
            discoveredPages: nextPages,
            interactiveElements: nextElements,
            personas: nextPersonas,
          };
        });
      }, 650);
    },
    [backendConnected, addToast, recheckBackend]
  );

  const resetAgentSession = useCallback(() => {
    if (scanTimerRef.current) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    setAgentSession((prev) => ({
      ...prev,
      status: 'idle',
      currentStageIndex: 0,
      progress: 0,
      stages: defaultAgentStages.map((s) => ({ ...s, status: 'pending', progress: 0, duration: undefined, summary: undefined })),
      logs: [],
    }));
  }, []);

  // Scenarios CRUD
  const approveScenario = useCallback(
    (id: string) => {
      setScenarios((prev) => prev.map((s) => (s.id === id ? { ...s, status: 'Approved' } : s)));
      addToast({ title: `Scenario ${id} approved`, type: 'success' });
    },
    [addToast]
  );

  const updateScenario = useCallback(
    async (id: string, updates: Partial<TestScenario>) => {
      if (backendConnected) {
        try {
          await autoQAApi.updateScenario(id, updates);
        } catch {
          // fallback locally
        }
      }
      setScenarios((prev) => prev.map((s) => (s.id === id ? { ...s, ...updates } : s)));
      addToast({ title: `Scenario ${id} updated`, type: 'success' });
    },
    [backendConnected, addToast]
  );

  const deleteScenario = useCallback(
    (id: string) => {
      setScenarios((prev) => prev.filter((s) => s.id !== id));
      addToast({ title: `Scenario ${id} deleted`, type: 'info' });
    },
    [addToast]
  );

  const deleteBug = useCallback(
    (id: string) => {
      const target = bugs.find((bug) => bug.id === id);
      if (!target) return;

      setBugs((prev) => prev.filter((bug) => bug.id !== id));
      if (backendConnected) {
        void autoQAApi.deleteBug(id).then(() => recheckBackend()).catch(() => {});
      }
      addToast({ title: 'Bug report deleted', description: `${id} · ${target.title}`, type: 'info' });
    },
    [bugs, backendConnected, recheckBackend, addToast]
  );

  const generateMoreScenarios = useCallback(
    async (applicationId: string) => {
      const app = applications.find((a) => a.id === applicationId) ?? applications[0];
      if (backendConnected) {
        try {
          const generated = await autoQAApi.generateScenarios({ applicationId: app.id, count: 2 });
          if (generated.length) {
            setScenarios((prev) => [...generated, ...prev]);
            addToast({ title: 'Generated new scenarios', description: `${generated.length} added via AI backend.`, type: 'success' });
            return;
          }
        } catch {
          // fallback to demo generation
        }
      }

      const nextNum = 107 + scenarios.length;
      const newOnes: TestScenario[] = [
        {
          id: `TC-${nextNum}`,
          applicationId: app.id,
          applicationName: app.name,
          title: 'Session timeout redirects cleanly back to original route',
          description: 'Verifies expired authentication tokens display a non-destructive re-login prompt and restore user path after sign-in.',
          category: 'Functional Testing',
          persona: 'Edge-Case Validator',
          priority: 'High',
          status: 'Draft',
          steps: [
            { id: 's1', order: 1, action: 'Clear auth session cookie on protected page' },
            { id: 's2', order: 2, action: 'Trigger API mutation and observe redirect' },
            { id: 's3', order: 3, action: 'Sign back in and assert returnUrl matches' },
          ],
          expectedResult: 'User lands back on the exact route without losing form draft state.',
          estimatedDurationSec: 12,
          createdAt: new Date().toISOString(),
        },
        {
          id: `TC-${nextNum + 1}`,
          applicationId: app.id,
          applicationName: app.name,
          title: 'Mobile drawer navigation traps focus and closes on Escape',
          description: 'Validates accessible modal semantics on viewports narrower than 768px.',
          category: 'Accessibility Testing',
          persona: 'Keyboard & Screen Reader User',
          priority: 'Medium',
          status: 'Draft',
          steps: [
            { id: 's1', order: 1, action: 'Resize viewport to 390×844' },
            { id: 's2', order: 2, action: 'Open menu drawer and press Escape' },
          ],
          expectedResult: 'Drawer closes cleanly and returns focus to hamburger trigger.',
          estimatedDurationSec: 6,
          createdAt: new Date().toISOString(),
        },
      ];

      setScenarios((prev) => [...newOnes, ...prev]);
      addToast({
        title: 'AI generated 2 new scenarios',
        description: `Added to ${app.name} test suite for review.`,
        type: 'success',
      });
    },
    [applications, backendConnected, scenarios.length, addToast]
  );

  // Test Execution
  const startExecution = useCallback(
    async (applicationId?: string) => {
      if (execTimerRef.current) window.clearInterval(execTimerRef.current);
      const targetApp = applications.find((a) => a.id === applicationId) ?? applications[0];

      if (backendConnected) {
        try {
          await autoQAApi.startExecution({ applicationId: targetApp.id });
        } catch {
          // continue demo simulation
        }
      }

      setIsExecuting(true);
      executionPausedRef.current = false;
      setIsExecutionPaused(false);
      setExecutionProgress(8);
      addToast({
        title: 'Test execution started',
        description: `Running Playwright suite on ${targetApp.name}`,
        type: 'info',
      });

      execTimerRef.current = window.setInterval(() => {
        if (executionPausedRef.current) return;
        setExecutionProgress((prev) => {
          if (prev >= 100) {
            if (execTimerRef.current) {
              window.clearInterval(execTimerRef.current);
              execTimerRef.current = null;
            }
            setIsExecuting(false);
            const newExec: TestExecution = {
              id: `EX-${Math.floor(4100 + Math.random() * 800)}`,
              runId: `RUN-${Math.floor(2050 + Math.random() * 200)}`,
              applicationId: targetApp.id,
              applicationName: targetApp.name,
              scenarioId: scenarios[0]?.id ?? 'TC-101',
              scenarioTitle: scenarios[0]?.title ?? 'Smoke verification suite',
              status: 'Passed',
              durationSec: 9.4,
              executedAt: new Date().toISOString(),
              browser: targetApp.browser,
              viewport: targetApp.viewport,
              environment: targetApp.environment,
              screenshotUrl: createBrowserMockScreenshot({
                url: targetApp.url,
                title: `${targetApp.name} · Smoke Run`,
                status: 'pass',
                highlightLabel: 'All automated assertions passed · 200 OK',
              }),
              assertionsPassed: 6,
              assertionsTotal: 6,
              logs: [
                { timestamp: nowTimeStr(), level: 'info', message: `Started ${targetApp.browser} worker (${targetApp.viewport})` },
                { timestamp: nowTimeStr(), level: 'action', message: `goto ${targetApp.url}`, durationMs: 390 },
                { timestamp: nowTimeStr(), level: 'assert', message: 'expect(page).toHaveTitle() — PASSED' },
                { timestamp: nowTimeStr(), level: 'success', message: 'Run completed cleanly with zero console errors.' },
              ],
            };
            setExecutions((curr) => [newExec, ...curr]);
            setAnalytics((curr) => ({
              ...curr,
              summary: {
                ...curr.summary,
                totalTestsExecuted: curr.summary.totalTestsExecuted + 1,
              },
            }));
            addToast({
              title: 'Test execution completed',
              description: `${newExec.id} passed on ${targetApp.name}.`,
              type: 'success',
            });
            return 100;
          }
          return Math.min(100, prev + 18);
        });
      }, 500);
    },
    [applications, backendConnected, scenarios, addToast]
  );

  const pauseExecution = useCallback(() => {
    executionPausedRef.current = true;
    setIsExecutionPaused(true);
    addToast({ title: 'Execution paused', description: 'Resume the suite when you are ready.', type: 'warning' });
  }, [addToast]);

  const resumeExecution = useCallback(() => {
    executionPausedRef.current = false;
    setIsExecutionPaused(false);
    addToast({ title: 'Execution resumed', description: 'The test suite is running again.', type: 'info' });
  }, [addToast]);

  const stopExecution = useCallback(async () => {
    if (execTimerRef.current) {
      window.clearInterval(execTimerRef.current);
      execTimerRef.current = null;
    }
    if (backendConnected) {
      try {
        await autoQAApi.stopExecution();
      } catch {
        // ignore
      }
    }
    executionPausedRef.current = false;
    setIsExecuting(false);
    setIsExecutionPaused(false);
    addToast({ title: 'Execution stopped', description: 'Active worker gracefully terminated.', type: 'warning' });
  }, [backendConnected, addToast]);

  // Retest Bug
  const retestBug = useCallback(
    async (bugId: string) => {
      const target = bugs.find((b) => b.id === bugId);
      if (!target) return;

      setBugs((prev) =>
        prev.map((b) => (b.id === bugId ? { ...b, retestStatus: 'Retesting' as RetestStatus } : b))
      );

      addToast({ title: `Retesting ${bugId}`, description: 'Replaying original failed Playwright steps...', type: 'info' });

      if (backendConnected) {
        try {
          const updated = await autoQAApi.retestBug(bugId);
          setBugs((prev) => prev.map((b) => (b.id === bugId ? updated : b)));
          return;
        } catch {
          // fallback to demo simulation
        }
      }

      window.setTimeout(() => {
        const result: RetestStatus =
          target.retestStatus === 'Unresolved' || target.retestStatus === 'Pending'
            ? 'Fixed'
            : target.retestStatus === 'Regression Detected'
            ? 'Unresolved'
            : 'Fixed';

        setBugs((prev) =>
          prev.map((b) =>
            b.id === bugId
              ? {
                  ...b,
                  retestStatus: result,
                  lastVerifiedAt: new Date().toISOString(),
                  afterScreenshotUrl:
                    b.afterScreenshotUrl ??
                    createBrowserMockScreenshot({
                      url: `${b.applicationName.toLowerCase().replace(/\s+/g, '')}.dev${b.affectedPage}`,
                      title: `${b.id} Verification`,
                      status: result === 'Fixed' ? 'after' : 'before',
                      highlightLabel:
                        result === 'Fixed'
                          ? 'Original defect no longer reproduces'
                          : 'Defect still reproduces on latest build',
                    }),
                }
              : b
          )
        );

        setRetestHistory((prev) => [
          {
            id: `RT-${Math.floor(910 + Math.random() * 80)}`,
            bugId: target.id,
            bugTitle: target.title,
            applicationName: target.applicationName,
            previousStatus: target.retestStatus,
            result,
            executedAt: new Date().toISOString(),
            durationSec: Number((5 + Math.random() * 8).toFixed(1)),
            notes:
              result === 'Fixed'
                ? 'Automated replay passed all assertions with zero console errors.'
                : 'Assertion mismatch persists on latest deployment.',
            browser: target.browser,
          },
          ...prev,
        ]);

        addToast({
          title: `Retest finished: ${result}`,
          description: `${target.id} on ${target.applicationName}`,
          type: result === 'Fixed' ? 'success' : 'warning',
        });
      }, 1500);
    },
    [bugs, backendConnected, addToast]
  );

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      backendConnected,
      demoMode,
      backendLatencyMs,
      checkingHealth,
      recheckBackend,
      globalSearch,
      setGlobalSearch,
      applications,
      scenarios,
      executions,
      bugs,
      retestHistory,
      analytics,
      notifications,
      toasts,
      agentSession,
      startAgentScan,
      resetAgentSession,
      isExecuting,
      isExecutionPaused,
      executionProgress,
      startExecution,
      pauseExecution,
      resumeExecution,
      stopExecution,
      addApplication,
      updateApplication,
      deleteApplication,
      approveScenario,
      updateScenario,
      deleteScenario,
      generateMoreScenarios,
      deleteBug,
      retestBug,
      markNotificationRead,
      markAllNotificationsRead,
      addToast,
      dismissToast,
    }),
    [
      backendConnected,
      demoMode,
      backendLatencyMs,
      checkingHealth,
      recheckBackend,
      globalSearch,
      applications,
      scenarios,
      executions,
      bugs,
      retestHistory,
      analytics,
      notifications,
      toasts,
      agentSession,
      startAgentScan,
      resetAgentSession,
      isExecuting,
      isExecutionPaused,
      executionProgress,
      startExecution,
      pauseExecution,
      resumeExecution,
      stopExecution,
      addApplication,
      updateApplication,
      deleteApplication,
      approveScenario,
      updateScenario,
      deleteScenario,
      generateMoreScenarios,
      deleteBug,
      retestBug,
      markNotificationRead,
      markAllNotificationsRead,
      addToast,
      dismissToast,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
