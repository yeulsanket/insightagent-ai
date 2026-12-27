export interface ChartSpec {
  type: 'bar' | 'horizontal_bar' | 'line' | 'pie' | 'scatter' | 'radar';
  title: string;
  xKey: string;
  yKey: string;
  summary?: string;
  data: Array<Record<string, unknown>>;
}

export interface AgentStep {
  agent: 'Planner' | 'Quality' | 'Analyst' | 'Visualizer' | 'Reporter' | 'Verifier';
  status: 'completed' | 'warning' | 'skipped' | 'failed';
  summary: string;
  toolName: string | null;
  toolInput?: unknown;
  toolOutputPreview?: unknown;
  durationMs: number;
  timestamp: string;
}

export interface AgentVerification {
  passed: boolean;
  confidence: 'high' | 'medium' | 'low';
  checkedNumbers: number;
  matchedNumbers: number;
  warnings: string[];
}

export interface AgentRun {
  id: string;
  datasetId: string;
  sessionId: string;
  prompt: string;
  mode: 'gemini' | 'deterministic-fallback';
  model: string;
  status: 'running' | 'completed' | 'failed';
  plan: string[];
  steps: AgentStep[];
  verification: AgentVerification;
  totalDurationMs: number;
  fallbackReason?: string | null;
  createdAt: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  agentRunId?: string | null;
  chart?: ChartSpec | null;
  insights?: string[];
  recommendations?: string[];
  verified?: boolean | null;
  confidence?: 'high' | 'medium' | 'low' | null;
  mode?: 'gemini' | 'deterministic-fallback' | null;
  createdAt: string;
}

export interface SessionSummary {
  id: string;
  datasetId: string;
  title: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AnalysisSession {
  id: string;
  datasetId: string;
  title: string;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}
