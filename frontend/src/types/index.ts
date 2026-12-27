export type Environment = 'Development' | 'Staging' | 'Production';
export type BrowserType = 'Chromium' | 'Firefox' | 'WebKit';
export type ViewportType = 'Desktop' | 'Tablet' | 'Mobile';

export type AgentStageStatus = 'pending' | 'running' | 'completed' | 'failed';
export type Priority = 'Critical' | 'High' | 'Medium' | 'Low';
export type ScenarioStatus = 'Draft' | 'Approved' | 'Rejected' | 'Executed';
export type ScenarioCategory =
  | 'Functional Testing'
  | 'Navigation Testing'
  | 'Form Validation'
  | 'Visual Testing'
  | 'Responsiveness Testing'
  | 'Accessibility Testing';

export type ExecutionStatus = 'Passed' | 'Failed' | 'Running' | 'Skipped' | 'Queued' | 'Stopped';
export type BugCategory = 'Functional' | 'Visual' | 'Usability' | 'Accessibility';
export type BugSeverity = 'Critical' | 'High' | 'Medium' | 'Low';
export type ReproducibilityStatus = 'Always' | 'Intermittent' | 'Verified Once' | 'Unable to Reproduce';
export type RetestStatus = 'Pending' | 'Retesting' | 'Fixed' | 'Unresolved' | 'Regression Detected';

export interface Application {
  id: string;
  name: string;
  url: string;
  environment: Environment;
  browser: BrowserType;
  viewport: ViewportType;
  authorizedDomains: string[];
  status: 'Healthy' | 'Warning' | 'Failing' | 'Idle';
  lastScanned: string;
  passRate: number;
  openBugs: number;
  totalScenarios: number;
  description?: string;
  createdAt: string;
}

export interface AgentStage {
  id: number;
  key: string;
  name: string;
  description: string;
  status: AgentStageStatus;
  duration?: string;
  progress: number;
  summary?: string;
}

export interface AgentLogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'success' | 'warning' | 'error' | 'agent';
  stage: string;
  message: string;
}

export interface DiscoveredPage {
  id: string;
  path: string;
  title: string;
  statusCode: number;
  loadTimeMs: number;
  elementsCount: number;
  accessibilityScore: number;
}

export interface InteractiveElement {
  id: string;
  tag: string;
  selector: string;
  label: string;
  page: string;
  role: string;
  interactable: boolean;
}

export interface UserPersona {
  id: string;
  name: string;
  role: string;
  goal: string;
  behavior: string;
  riskFocus: string;
  avatarColor: string;
}

export interface TestStep {
  id: string;
  order: number;
  action: string;
  target?: string;
  value?: string;
  expected?: string;
}

export interface TestScenario {
  id: string;
  applicationId: string;
  applicationName: string;
  title: string;
  description: string;
  category: ScenarioCategory;
  persona: string;
  priority: Priority;
  status: ScenarioStatus;
  steps: TestStep[];
  expectedResult: string;
  estimatedDurationSec: number;
  createdAt: string;
  lastRunStatus?: ExecutionStatus;
}

export interface ExecutionLog {
  timestamp: string;
  level: 'info' | 'action' | 'assert' | 'warning' | 'error' | 'success';
  message: string;
  durationMs?: number;
}

export interface TestExecution {
  id: string;
  runId: string;
  applicationId: string;
  applicationName: string;
  scenarioId: string;
  scenarioTitle: string;
  status: ExecutionStatus;
  durationSec: number;
  executedAt: string;
  browser: BrowserType;
  viewport: ViewportType;
  environment: Environment;
  screenshotUrl: string;
  logs: ExecutionLog[];
  errorMessage?: string;
  assertionsPassed: number;
  assertionsTotal: number;
}

export interface BugReport {
  id: string;
  title: string;
  description: string;
  applicationId: string;
  applicationName: string;
  affectedPage: string;
  category: BugCategory;
  severity: BugSeverity;
  reproducibility: ReproducibilityStatus;
  reproductionSteps: string[];
  expectedBehavior: string;
  actualBehavior: string;
  screenshotUrl: string;
  afterScreenshotUrl?: string;
  logs: string[];
  firstDetectedAt: string;
  lastVerifiedAt?: string;
  scenarioId: string;
  retestStatus: RetestStatus;
  browser: BrowserType;
  viewport: ViewportType;
}

export interface RetestHistoryEntry {
  id: string;
  bugId: string;
  bugTitle: string;
  applicationName: string;
  previousStatus: RetestStatus;
  result: RetestStatus;
  executedAt: string;
  durationSec: number;
  notes: string;
  browser: BrowserType;
}

export interface AnalyticsData {
  summary: {
    totalTestsExecuted: number;
    bugsDiscovered: number;
    testPassRate: number;
    userJourneyCoverage: number;
    precision: number;
    recall: number;
    avgExecutionDurationSec: number;
    activeAgents: number;
  };
  executionTrend: Array<{
    date: string;
    total: number;
    passed: number;
    failed: number;
    skipped: number;
  }>;
  bugsBySeverity: Array<{
    severity: BugSeverity;
    count: number;
    color: string;
  }>;
  bugsByCategory: Array<{
    category: BugCategory;
    count: number;
    color: string;
  }>;
  bugsOverTime: Array<{
    date: string;
    critical: number;
    high: number;
    medium: number;
    low: number;
  }>;
  applicationCoverage: Array<{
    name: string;
    coverage: number;
    passRate: number;
    bugs: number;
  }>;
}

export interface NotificationItem {
  id: string;
  title: string;
  description: string;
  time: string;
  type: 'info' | 'success' | 'warning' | 'error';
  read: boolean;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  type: 'success' | 'error' | 'warning' | 'info';
}

export interface AgentSessionStatus {
  sessionId: string;
  applicationId: string;
  targetUrl: string;
  status: 'idle' | 'running' | 'completed' | 'failed';
  currentStageIndex: number;
  progress: number;
  startedAt?: string;
  completedAt?: string;
  stages: AgentStage[];
  logs: AgentLogEntry[];
  discoveredPages: DiscoveredPage[];
  interactiveElements: InteractiveElement[];
  personas: UserPersona[];
}
