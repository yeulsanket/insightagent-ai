import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  GitBranch,
  Lightbulb,
  Loader2,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
  Zap,
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { DynamicChart } from '../components/DynamicChart';
import { api, extractApiError } from '../lib/api';
import type { ApiResponse } from '../types/auth';
import type { DatasetSummary } from '../types/dataset';
import type {
  AgentRun,
  AgentStep,
  AnalysisSession,
  ChatMessage,
  SessionSummary,
} from '../types/agent';

const SUGGESTIONS = [
  'Show total revenue by region',
  'Show monthly revenue trend',
  'What drives profit most?',
  'Top 5 performing products',
  'Show unusual spikes in revenue',
];

const AGENT_ICONS: Record<string, typeof Bot> = {
  Planner: GitBranch,
  Quality: ShieldCheck,
  Analyst: Wrench,
  Visualizer: Activity,
  Reporter: Sparkles,
  Verifier: CheckCircle2,
};

export function AgentStudioPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialDatasetId = searchParams.get('datasetId') || '';

  const [datasets, setDatasets] = useState<DatasetSummary[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState(initialDatasetId);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const [prompt, setPrompt] = useState('');
  const [running, setRunning] = useState(false);
  const [liveStatus, setLiveStatus] = useState<string | null>(null);
  const [traceSteps, setTraceSteps] = useState<AgentStep[]>([]);
  const [activeRunMeta, setActiveRunMeta] = useState<AgentRun | null>(null);
  const [expandedStep, setExpandedStep] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingDatasets, setLoadingDatasets] = useState(true);

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, running]);

  useEffect(() => {
    (async () => {
      setLoadingDatasets(true);
      try {
        const { data } = await api.get<ApiResponse<{ datasets: DatasetSummary[] }>>('/datasets');
        const list = data.data.datasets;
        setDatasets(list);
        if (list.length > 0) {
          setSelectedDatasetId((prev) =>
            prev && list.some((d) => d.id === prev) ? prev : list[0].id
          );
        }
      } catch (err) {
        setError(extractApiError(err).message);
      } finally {
        setLoadingDatasets(false);
      }
    })();
  }, []);

  const loadSessions = useCallback(async (dsId: string) => {
    if (!dsId) return;
    try {
      const { data } = await api.get<ApiResponse<{ sessions: SessionSummary[] }>>(
        '/agents/sessions',
        { params: { datasetId: dsId } }
      );
      setSessions(data.data.sessions);
    } catch {
      setSessions([]);
    }
  }, []);

  useEffect(() => {
    if (selectedDatasetId) {
      setSearchParams({ datasetId: selectedDatasetId }, { replace: true });
      loadSessions(selectedDatasetId);
    }
  }, [selectedDatasetId, loadSessions, setSearchParams]);

  const openSession = async (sessionId: string) => {
    setError(null);
    try {
      const { data } = await api.get<ApiResponse<{ session: AnalysisSession }>>(
        `/agents/sessions/${sessionId}`
      );
      setActiveSessionId(sessionId);
      setMessages(data.data.session.messages);
      const lastRunId = [...data.data.session.messages]
        .reverse()
        .find((m) => m.agentRunId)?.agentRunId;
      if (lastRunId) inspectRun(lastRunId);
      else {
        setTraceSteps([]);
        setActiveRunMeta(null);
      }
    } catch (err) {
      setError(extractApiError(err).message);
    }
  };

  const inspectRun = async (runId: string) => {
    try {
      const { data } = await api.get<ApiResponse<{ run: AgentRun }>>(`/agents/runs/${runId}`);
      setActiveRunMeta(data.data.run);
      setTraceSteps(data.data.run.steps);
      setExpandedStep(null);
    } catch {
      // ignore if deleted
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    try {
      await api.delete(`/agents/sessions/${sessionId}`);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      if (activeSessionId === sessionId) startNewChat();
    } catch (err) {
      setError(extractApiError(err).message);
    }
  };

  const startNewChat = () => {
    setActiveSessionId(null);
    setMessages([]);
    setTraceSteps([]);
    setActiveRunMeta(null);
    setError(null);
  };

  const sendPrompt = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || !selectedDatasetId || running) return;

    setError(null);
    setPrompt('');
    setRunning(true);
    setTraceSteps([]);
    setActiveRunMeta(null);
    setExpandedStep(null);
    setLiveStatus('Connecting to 6-agent pipeline...');

    setMessages((prev) => [
      ...prev,
      { role: 'user', content: trimmed, createdAt: new Date().toISOString() },
    ]);

    try {
      const baseURL = import.meta.env.VITE_API_URL || '/api';
      const doAnalyzeFetch = () =>
        fetch(`${baseURL}/agents/analyze`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            datasetId: selectedDatasetId,
            prompt: trimmed,
            sessionId: activeSessionId || undefined,
          }),
        });

      let response = await doAnalyzeFetch();
      if (response.status === 401) {
        try {
          await api.post('/auth/refresh');
          response = await doAnalyzeFetch();
        } catch {
          // fall through to standard error handling
        }
      }

      if (!response.ok) {
        let errMsg = `Request failed (${response.status})`;
        try {
          const j = await response.json();
          errMsg = j?.error?.message || errMsg;
        } catch {
          // keep fallback message
        }
        throw new Error(errMsg);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('Streaming response unavailable.');

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() || '';

        for (const rawBlock of chunks) {
          const lines = rawBlock.split('\n');
          let eventName = 'message';
          let dataRaw = '';
          for (const line of lines) {
            if (line.startsWith('event:')) eventName = line.slice(6).trim();
            if (line.startsWith('data:')) dataRaw += line.slice(5).trim();
          }
          if (!dataRaw) continue;
          const payload = JSON.parse(dataRaw);

          if (eventName === 'session') setActiveSessionId(payload.sessionId);
          else if (eventName === 'step_start') setLiveStatus(`${payload.agent}: ${payload.message}`);
          else if (eventName === 'step_complete') setTraceSteps((prev) => [...prev, payload as AgentStep]);
          else if (eventName === 'done') {
            setActiveRunMeta(payload.agentRun as AgentRun);
            setMessages((prev) => [...prev, payload.message as ChatMessage]);
            setLiveStatus(null);
            loadSessions(selectedDatasetId);
          } else if (eventName === 'error') {
            setError(payload.message || 'Agent run failed.');
            setLiveStatus(null);
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run agent analysis.');
    } finally {
      setRunning(false);
      setLiveStatus(null);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendPrompt(prompt);
  };

  if (loadingDatasets) {
    return (
      <DashboardLayout>
        <div className="py-24 flex items-center justify-center gap-3 text-[#6E6E73]">
          <Loader2 className="h-6 w-6 animate-spin text-[#0071E3]" />
          Loading Agent Studio...
        </div>
      </DashboardLayout>
    );
  }

  if (datasets.length === 0) {
    return (
      <DashboardLayout>
        <div className="surface-card rounded-3xl p-10 text-center max-w-xl mx-auto mt-10 space-y-4">
          <div className="h-14 w-14 rounded-2xl bg-[#1D1D1F] flex items-center justify-center mx-auto shadow-sm">
            <Bot className="h-7 w-7 text-white" />
          </div>
          <h2 className="font-display text-xl font-extrabold text-[#1D1D1F]">
            Upload a dataset first
          </h2>
          <p className="text-sm text-[#6E6E73]">
            Agent Studio analyzes your CSV, Excel, or JSON datasets with live tool-calling traces.
          </p>
          <Link
            to="/datasets"
            className="btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold"
          >
            Go to Datasets
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-4">
        {/* Top Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#1D1D1F] flex items-center gap-2">
              <Zap className="h-6 w-6 text-[#0071E3] fill-[#0071E3]" />
              Agent Studio
            </h2>
            <p className="text-xs text-[#6E6E73] mt-0.5">
              Ask any business question — every answer and figure is verified automatically.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedDatasetId}
              onChange={(e) => {
                setSelectedDatasetId(e.target.value);
                startNewChat();
              }}
              className="px-3 py-2 rounded-xl bg-white border border-[#D2D2D7] text-sm font-semibold text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
            >
              {datasets.map((ds) => (
                <option key={ds.id} value={ds.id}>
                  {ds.name} ({ds.rowCount} rows)
                </option>
              ))}
            </select>
            <button
              onClick={startNewChat}
              className="btn-yellow inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer shrink-0"
            >
              <MessageSquarePlus className="h-4 w-4" />
              New Chat
            </button>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* 3-Column Studio */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* History */}
          <div className="xl:col-span-2 surface-card rounded-2xl p-3 space-y-2 max-h-[700px] overflow-y-auto">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#86868B] px-1.5">
              History ({sessions.length})
            </div>
            {sessions.length === 0 ? (
              <p className="text-xs text-[#86868B] px-1.5 py-4">No chats yet for this dataset.</p>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.id}
                  onClick={() => openSession(s.id)}
                  className={`group rounded-xl px-2.5 py-2 cursor-pointer flex items-start justify-between gap-2 transition ${
                    activeSessionId === s.id
                      ? 'bg-[#F0F1F5] border border-[#D2D2D7] text-[#1D1D1F]'
                      : 'hover:bg-[#F2F2F5] border border-transparent text-[#48484A]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{s.title}</div>
                    <div className="text-[10px] text-[#86868B] mt-0.5">
                      {s.messageCount} msg(s)
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteSession(s.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 text-[#86868B] hover:text-red-600 p-0.5 cursor-pointer"
                    title="Delete chat"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Chat Panel */}
          <div className="xl:col-span-6 surface-card rounded-2xl flex flex-col h-[700px] overflow-hidden">
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-4">
                  <div className="h-14 w-14 rounded-2xl bg-[#1D1D1F] flex items-center justify-center mb-4 shadow-sm">
                    <Sparkles className="h-7 w-7 text-white" />
                  </div>
                  <h3 className="font-display text-lg font-extrabold text-[#1D1D1F]">
                    Ask your data anything
                  </h3>
                  <p className="text-xs text-[#6E6E73] mt-1 max-w-sm">
                    We calculate totals, spot trends, build clear charts, and verify every figure
                    before answering.
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2 max-w-lg">
                    {SUGGESTIONS.map((q) => (
                      <button
                        key={q}
                        onClick={() => sendPrompt(q)}
                        className="text-xs font-semibold px-3.5 py-2 rounded-full bg-[#F5F5F7] hover:bg-[#F0F1F5] border border-[#D2D2D7] hover:border-[#D2D2D7] text-[#2C2C2E] hover:text-[#1D1D1F] transition cursor-pointer"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {msg.role === 'user' ? (
                      <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#0071E3] text-white px-4 py-2.5 text-sm font-medium shadow-xs">
                        {msg.content}
                      </div>
                    ) : (
                      <div className="w-full rounded-2xl rounded-tl-sm bg-white border border-[#E4E7EC] shadow-xs p-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1D1D1F]">
                              <span className="h-5 w-5 rounded-md bg-[#1D1D1F] inline-flex items-center justify-center">
                                <Zap className="h-3 w-3 text-white fill-white" />
                              </span>
                              InsightAgent
                            </span>
                            {msg.verified !== null && msg.verified !== undefined && (
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                                  msg.verified
                                    ? 'bg-[#EBF3FC] text-[#0071E3] border-[#BBD6F4]'
                                    : 'bg-amber-50 text-amber-700 border-amber-200'
                                }`}
                              >
                                {msg.verified ? (
                                  <CheckCircle2 className="h-3 w-3" />
                                ) : (
                                  <AlertTriangle className="h-3 w-3" />
                                )}
                                {msg.verified ? `verified (${msg.confidence})` : 'check numbers'}
                              </span>
                            )}
                            {msg.mode && (
                              <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#F2F2F5] text-[#6E6E73]">
                                {msg.mode === 'gemini' ? 'Gemini' : 'Tool Engine'}
                              </span>
                            )}
                          </div>
                          {msg.agentRunId && (
                            <button
                              onClick={() => inspectRun(msg.agentRunId!)}
                              className="text-[11px] font-bold text-[#0071E3] hover:underline cursor-pointer"
                            >
                              View Trace →
                            </button>
                          )}
                        </div>

                        <p className="text-sm text-[#1D1D1F] leading-relaxed">{msg.content}</p>

                        {msg.chart && <DynamicChart chart={msg.chart} />}

                        {msg.insights && msg.insights.length > 0 && (
                          <div className="pt-2 space-y-1">
                            <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#6E6E73]">
                              Key Insights
                            </div>
                            <ul className="space-y-1 text-xs text-[#2C2C2E] list-disc list-inside">
                              {msg.insights.map((ins, i) => (
                                <li key={i}>{ins}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {msg.recommendations && msg.recommendations.length > 0 && (
                          <div className="rounded-xl bg-[#F0F1F5] border border-[#D2D2D7] p-3 space-y-1">
                            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#1D1D1F]">
                              <Lightbulb className="h-3.5 w-3.5 text-[#0071E3]" />
                              Recommendations
                            </div>
                            <ul className="space-y-1 text-xs text-[#2C2C2E] list-disc list-inside">
                              {msg.recommendations.map((rec, i) => (
                                <li key={i}>{rec}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}

              {running && liveStatus && (
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0071E3] bg-[#EBF3FC] border border-[#BBD6F4] rounded-xl px-3.5 py-2.5">
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                  <span>{liveStatus}</span>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={handleSubmit}
              className="p-3 border-t border-[#E5E5EA] bg-[#F5F5F7] flex items-center gap-2"
            >
              <input
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                disabled={running}
                placeholder="Ask e.g. 'Show revenue by region' or 'Top 5 products'..."
                className="flex-1 px-4 py-2.5 rounded-xl bg-white border border-[#D2D2D7] text-sm text-[#1D1D1F] placeholder-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#0071E3] focus:border-[#0071E3] transition"
              />
              <button
                type="submit"
                disabled={running || !prompt.trim()}
                className="btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl disabled:opacity-50 text-sm font-bold cursor-pointer shrink-0"
              >
                {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </form>
          </div>

          {/* Right Panel: Live Agent Execution Trace */}
          <div className="xl:col-span-4 surface-card rounded-2xl p-4 h-[700px] flex flex-col">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E5E5EA]">
              <div>
                <h3 className="font-display text-sm font-extrabold text-[#1D1D1F]">
                  Live Agent Trace
                </h3>
                <p className="text-[11px] text-[#6E6E73]">
                  Real-time tool calls, timings &amp; verification
                </p>
              </div>
              {activeRunMeta && (
                <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#F0F1F5] text-[#1D1D1F] border border-[#D2D2D7]">
                  <Clock className="h-3 w-3" />
                  {activeRunMeta.totalDurationMs}ms
                </span>
              )}
            </div>

            {activeRunMeta?.fallbackReason && (
              <div className="mt-3 p-2.5 rounded-xl bg-[#F0F1F5] border border-[#D2D2D7] text-[11px] text-[#48484A] flex items-start gap-2">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-600" />
                <span>
                  Using local analytical tool engine: {activeRunMeta.fallbackReason}
                </span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto mt-3 space-y-2.5 pr-1 relative">
              {traceSteps.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-xs text-[#86868B] px-4">
                  <GitBranch className="h-8 w-8 text-[#AEAEB2] mb-2" />
                  Send a prompt to watch all 6 agents execute step-by-step live.
                </div>
              ) : (
                traceSteps.map((step, idx) => {
                  const Icon = AGENT_ICONS[step.agent] || Bot;
                  const isExpanded = expandedStep === idx;
                  const isLast = idx === traceSteps.length - 1;
                  return (
                    <div key={idx} className="relative flex gap-2.5">
                      <div className="flex flex-col items-center shrink-0">
                        <div
                          className={`h-7 w-7 rounded-lg border flex items-center justify-center z-10 ${
                            step.status === 'warning'
                              ? 'bg-[#F0F1F5] border-[#D2D2D7] text-amber-700'
                              : step.status === 'skipped'
                                ? 'bg-[#F2F2F5] border-[#D2D2D7] text-[#86868B]'
                                : 'bg-[#EBF3FC] border-[#BBD6F4] text-[#0071E3]'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </div>
                        {!isLast && <div className="w-[2px] flex-1 bg-[#E5E5EA] my-1" />}
                      </div>

                      <div
                        className={`flex-1 min-w-0 rounded-xl border p-3 transition mb-1 ${
                          step.status === 'warning'
                            ? 'bg-[#F7F7FA] border-[#D2D2D7]'
                            : 'bg-[#F5F5F7] border-[#E5E5EA] hover:border-[#0071E3]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedStep(isExpanded ? null : idx)}
                          className="w-full text-left flex items-start gap-2 cursor-pointer"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-[#1D1D1F]">
                                {step.agent}
                                {step.toolName && (
                                  <span className="ml-1.5 font-mono text-[10px] text-[#0071E3]">
                                    {step.toolName}()
                                  </span>
                                )}
                              </span>
                              <span className="text-[10px] font-mono font-bold tabular-nums text-[#0071E3] bg-[#EBF3FC] px-1.5 py-0.5 rounded shrink-0">
                                {step.durationMs}ms
                              </span>
                            </div>
                            <p className="text-[11px] text-[#515154] mt-1 leading-snug">
                              {step.summary}
                            </p>
                          </div>
                          {step.toolOutputPreview ? (
                            isExpanded ? (
                              <ChevronDown className="h-3.5 w-3.5 text-[#86868B] shrink-0 mt-0.5" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 text-[#86868B] shrink-0 mt-0.5" />
                            )
                          ) : null}
                        </button>

                        {isExpanded && step.toolOutputPreview !== undefined && (
                          <pre className="mt-2.5 p-2.5 rounded-lg bg-[#1D1D1F] text-[#E5E5EA] text-[10.5px] font-mono overflow-x-auto max-h-48">
                            {JSON.stringify(step.toolOutputPreview, null, 2)}
                          </pre>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
