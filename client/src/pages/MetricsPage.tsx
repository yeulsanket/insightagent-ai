import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Bot,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  FileBarChart2,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { DashboardLayout } from '../components/DashboardLayout';
import { api, extractApiError } from '../lib/api';
import type { ApiResponse } from '../types/auth';

interface MetricsData {
  datasets: {
    totalDatasets: number;
    totalRows: number;
    avgQualityScore: number;
    totalNullCells: number;
    totalOutliers: number;
  };
  agents: {
    totalRuns: number;
    completedRuns: number;
    successRate: number;
    verificationPassRate: number;
    avgDurationMs: number;
    modeBreakdown: Array<{ name: string; value: number }>;
  };
  reports: {
    totalReports: number;
    publicReports: number;
    totalViews: number;
  };
  recentRuns: Array<{
    id: string;
    prompt: string;
    mode: string;
    model: string;
    status: string;
    verified: boolean;
    confidence: string;
    totalDurationMs: number;
    createdAt: string;
  }>;
}

const COLORS = ['#0071E3', '#0071E3'];

export function MetricsPage() {
  const [metrics, setMetrics] = useState<MetricsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get<ApiResponse<MetricsData>>('/metrics');
      setMetrics(data.data);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#1D1D1F] flex items-center gap-2">
              <Activity className="h-6 w-6 text-[#0071E3]" />
              Observability &amp; Metrics
            </h2>
            <p className="text-xs text-[#6E6E73] mt-1">
              Live MongoDB aggregation pipelines measuring dataset health, AI latency &amp;
              verification reliability.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="/api/docs"
              target="_blank"
              rel="noreferrer"
              className="btn-yellow inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Swagger API Docs
            </a>
            <button
              onClick={loadMetrics}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#F2F2F5] border border-[#D2D2D7] text-xs font-bold text-[#1D1D1F] cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {loading && !metrics ? (
          <div className="py-20 flex items-center justify-center gap-2 text-[#6E6E73] text-sm">
            <Loader2 className="h-5 w-5 animate-spin text-[#0071E3]" />
            Aggregating metrics from MongoDB...
          </div>
        ) : metrics ? (
          <>
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="surface-card surface-card-hover rounded-2xl p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#6E6E73] mb-2">
                  Avg Quality Score
                  <Database className="h-4 w-4 text-[#0071E3]" />
                </div>
                <div className="font-display text-2xl font-extrabold text-[#1D1D1F] tabular-nums">
                  {metrics.datasets.avgQualityScore}
                  <span className="text-xs text-[#86868B] font-normal">/100</span>
                </div>
                <p className="text-xs text-[#6E6E73] mt-1 font-mono tabular-nums">
                  {metrics.datasets.totalDatasets} dataset(s) ·{' '}
                  {metrics.datasets.totalRows.toLocaleString()} rows
                </p>
              </div>

              <div className="surface-card surface-card-hover rounded-2xl p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#6E6E73] mb-2">
                  Agent Success Rate
                  <Bot className="h-4 w-4 text-[#0071E3]" />
                </div>
                <div className="font-display text-2xl font-extrabold text-[#0071E3] tabular-nums">
                  {metrics.agents.successRate}%
                </div>
                <p className="text-xs text-[#6E6E73] mt-1 font-mono tabular-nums">
                  {metrics.agents.completedRuns}/{metrics.agents.totalRuns} runs completed
                </p>
              </div>

              <div className="surface-card surface-card-hover rounded-2xl p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#6E6E73] mb-2">
                  Verifier Pass Rate
                  <ShieldCheck className="h-4 w-4 text-[#0071E3]" />
                </div>
                <div className="font-display text-2xl font-extrabold text-[#1D1D1F] tabular-nums">
                  {metrics.agents.verificationPassRate}%
                </div>
                <p className="text-xs text-[#6E6E73] mt-1 font-mono tabular-nums">
                  <Clock className="h-3 w-3 inline mr-1" />
                  avg latency {metrics.agents.avgDurationMs}ms
                </p>
              </div>

              <div className="surface-card surface-card-hover rounded-2xl p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#6E6E73] mb-2">
                  Report Views
                  <FileBarChart2 className="h-4 w-4 text-[#0071E3]" />
                </div>
                <div className="font-display text-2xl font-extrabold text-[#1D1D1F] tabular-nums">
                  {metrics.reports.totalViews}
                </div>
                <p className="text-xs text-[#6E6E73] mt-1 font-mono tabular-nums">
                  {metrics.reports.totalReports} total · {metrics.reports.publicReports} shared
                </p>
              </div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="surface-card rounded-2xl p-5">
                <h3 className="font-display text-sm font-extrabold text-[#1D1D1F] mb-1">
                  Execution Engine Split
                </h3>
                <p className="text-xs text-[#6E6E73] mb-4">Gemini AI vs Deterministic Fallback</p>

                <div className="h-52">
                  {metrics.agents.totalRuns === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-[#86868B]">
                      Run an analysis in Agent Studio to populate metrics.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={metrics.agents.modeBreakdown.filter((d) => d.value > 0)}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={45}
                          outerRadius={72}
                          label
                        >
                          {metrics.agents.modeBreakdown
                            .filter((d) => d.value > 0)
                            .map((_, idx) => (
                              <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                            ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#FFFFFF',
                            borderColor: '#E5E5EA',
                            borderRadius: 10,
                            fontSize: 12,
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              <div className="lg:col-span-2 surface-card rounded-2xl p-5 overflow-hidden">
                <h3 className="font-display text-sm font-extrabold text-[#1D1D1F] mb-3">
                  Recent Agent Execution Runs
                </h3>
                {metrics.recentRuns.length === 0 ? (
                  <p className="text-xs text-[#86868B] py-8 text-center">No agent runs logged yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#E5E5EA] text-[#6E6E73]">
                          <th className="py-2 pr-3 font-bold">Prompt</th>
                          <th className="py-2 pr-3 font-bold">Mode</th>
                          <th className="py-2 pr-3 font-bold">Verified</th>
                          <th className="py-2 pr-3 font-bold text-right">Latency</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ECECF0]">
                        {metrics.recentRuns.map((run) => (
                          <tr key={run.id} className="hover:bg-[#F7F7FA]">
                            <td className="py-2.5 pr-3 text-[#1D1D1F] font-medium max-w-[260px] truncate">
                              {run.prompt}
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-[11px] text-[#6E6E73] whitespace-nowrap">
                              {run.mode === 'gemini' ? 'Gemini' : 'Tool Engine'}
                            </td>
                            <td className="py-2.5 pr-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                                  run.verified
                                    ? 'bg-[#EBF3FC] text-[#0071E3]'
                                    : 'bg-[#F0F1F5] text-amber-800'
                                }`}
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                {run.confidence}
                              </span>
                            </td>
                            <td className="py-2.5 text-right font-mono font-bold text-[#1D1D1F] whitespace-nowrap">
                              {run.totalDurationMs}ms
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : null}
      </div>
    </DashboardLayout>
  );
}
