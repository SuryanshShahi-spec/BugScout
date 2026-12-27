import axios from 'axios';
import type {
  AgentSessionStatus,
  AnalyticsData,
  Application,
  BugReport,
  TestExecution,
  TestScenario,
} from '../types';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 12000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export interface ApiHealthResult {
  connected: boolean;
  latencyMs?: number;
  message?: string;
}

export async function checkBackendHealth(): Promise<ApiHealthResult> {
  const start = performance.now();
  try {
    await apiClient.get('/applications', { timeout: 2500 });
    return {
      connected: true,
      latencyMs: Math.round(performance.now() - start),
    };
  } catch {
    return {
      connected: false,
      message: 'Backend unavailable — running in Demo Mode',
    };
  }
}

export const autoQAApi = {
  // Applications
  async getApplications(): Promise<Application[]> {
    const { data } = await apiClient.get<Application[]>('/applications');
    return data;
  },
  async getApplication(id: string): Promise<Application> {
    const { data } = await apiClient.get<Application>(`/applications/${id}`);
    return data;
  },
  async createApplication(payload: Omit<Application, 'id' | 'createdAt' | 'lastScanned' | 'passRate' | 'openBugs' | 'totalScenarios' | 'status'>): Promise<Application> {
    const { data } = await apiClient.post<Application>('/applications', payload);
    return data;
  },

  // AI Agent
  async startAgentScan(payload: { applicationId: string; targetUrl: string }): Promise<{ session_id: string }> {
    const { data } = await apiClient.post<{ session_id: string }>('/agent/scan', payload);
    return data;
  },
  async getAgentStatus(sessionId: string): Promise<AgentSessionStatus> {
    const { data } = await apiClient.get<AgentSessionStatus>(`/agent/status/${sessionId}`);
    return data;
  },

  // Scenarios
  async generateScenarios(payload: { applicationId: string; count?: number }): Promise<TestScenario[]> {
    const { data } = await apiClient.post<TestScenario[]>('/scenarios/generate', payload);
    return data;
  },
  async getScenarios(): Promise<TestScenario[]> {
    const { data } = await apiClient.get<TestScenario[]>('/scenarios');
    return data;
  },
  async updateScenario(id: string, payload: Partial<TestScenario>): Promise<TestScenario> {
    const { data } = await apiClient.put<TestScenario>(`/scenarios/${id}`, payload);
    return data;
  },

  // Executions
  async startExecution(payload: { applicationId?: string; scenarioIds?: string[] }): Promise<{ execution_id: string }> {
    const { data } = await apiClient.post<{ execution_id: string }>('/executions/start', payload);
    return data;
  },
  async stopExecution(executionId?: string): Promise<void> {
    await apiClient.post('/executions/stop', { execution_id: executionId });
  },
  async getExecutions(): Promise<TestExecution[]> {
    const { data } = await apiClient.get<TestExecution[]>('/executions');
    return data;
  },
  async getExecution(id: string): Promise<TestExecution> {
    const { data } = await apiClient.get<TestExecution>(`/executions/${id}`);
    return data;
  },

  // Bugs & Retesting
  async getBugs(): Promise<BugReport[]> {
    const { data } = await apiClient.get<BugReport[]>('/bugs');
    return data;
  },
  async getBug(id: string): Promise<BugReport> {
    const { data } = await apiClient.get<BugReport>(`/bugs/${id}`);
    return data;
  },
  async deleteBug(id: string): Promise<void> {
    await apiClient.delete(`/bugs/${id}`);
  },
  async retestBug(id: string): Promise<BugReport> {
    const { data } = await apiClient.post<BugReport>(`/bugs/${id}/retest`);
    return data;
  },

  // Analytics
  async getAnalytics(): Promise<AnalyticsData> {
    const { data } = await apiClient.get<AnalyticsData>('/analytics');
    return data;
  },
};

/**
 * WebSocket-ready helper for future real-time agent/execution streaming.
 * Gracefully returns a cleanup function if the backend WS endpoint is offline.
 */
export function createLiveUpdatesSocket(
  channel: string,
  onMessage: (payload: unknown) => void,
  onStatusChange?: (status: 'connecting' | 'open' | 'closed' | 'error') => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${protocol}//${window.location.host}/api/ws/${channel}`;
  let socket: WebSocket | null = null;

  try {
    onStatusChange?.('connecting');
    socket = new WebSocket(wsUrl);
    socket.onopen = () => onStatusChange?.('open');
    socket.onmessage = (event) => {
      try {
        onMessage(JSON.parse(event.data));
      } catch {
        onMessage(event.data);
      }
    };
    socket.onerror = () => onStatusChange?.('error');
    socket.onclose = () => onStatusChange?.('closed');
  } catch {
    onStatusChange?.('error');
  }

  return () => {
    if (socket && socket.readyState <= WebSocket.OPEN) {
      socket.close();
    }
  };
}
