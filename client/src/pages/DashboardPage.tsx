import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Database,
  FileBarChart2,
  FileSpreadsheet,
  GitBranch,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  Wrench,
  Zap,
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { QualityRing } from '../components/QualityRing';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import type { ApiResponse, HealthData } from '../types/auth';
import type { DatasetSummary } from '../types/dataset';

const agentPipeline = [
  { name: 'Planner', role: 'Breaks prompt into tool calls', icon: GitBranch, tint: 'bg-[#F0F1F5] text-[#1D1D1F] border-[#D2D2D7]' },
  { name: 'Quality', role: 'Audits nulls & outliers', icon: ShieldCheck, tint: 'bg-[#EBF3FC] text-[#0071E3] border-[#BBD6F4]' },
  { name: 'Analyst', role: 'Executes exact math tools', icon: Wrench, tint: 'bg-[#F0F1F5] text-[#1D1D1F] border-[#D2D2D7]' },
  { name: 'Visualizer', role: 'Builds Recharts specs', icon: Activity, tint: 'bg-[#EBF3FC] text-[#0071E3] border-[#BBD6F4]' },
  { name: 'Reporter', role: 'Drafts executive insights', icon: Sparkles, tint: 'bg-[#F0F1F5] text-[#1D1D1F] border-[#D2D2D7]' },
  { name: 'Verifier', role: 'Grounds every number', icon: CheckCircle2, tint: 'bg-[#EBF3FC] text-[#0071E3] border-[#BBD6F4]' },
];

const modules = [
  {
    title: 'Dataset Studio',
    desc: 'Drag & drop CSV, Excel, or JSON. Run instant profiling, IQR outlier checks, and versioned cleaning.',
    to: '/datasets',
    cta: 'Open Datasets',
    icon: FileSpreadsheet,
    iconBg: 'bg-[#EBF3FC] text-[#0071E3]',
  },
  {
    title: 'Agent Studio',
    desc: 'Ask natural-language questions and watch all 6 agents stream execution traces & charts live via SSE.',
    to: '/agent-studio',
    cta: 'Launch AI Analyst',
    icon: Bot,
    iconBg: 'bg-[#F0F1F5] text-[#1D1D1F]',
  },
  {
    title: 'Executive Reports',
    desc: 'Compile boardroom-ready PDF/HTML/Markdown reports and publish revocable read-only share links.',
    to: '/reports',
    cta: 'View Reports',
    icon: FileBarChart2,
    iconBg: 'bg-[#EBF3FC] text-[#0071E3]',
  },
  {
    title: 'Observability & Metrics',
    desc: 'Monitor MongoDB aggregations for agent latency, verification pass rates, and Swagger API specs.',
    to: '/metrics',
    cta: 'Inspect Metrics',
    icon: Activity,
    iconBg: 'bg-[#F0F1F5] text-[#1D1D1F]',
  },
];

export function DashboardPage() {
  const { user } = useAuth();
  const [health, setHealth] = useState<HealthData | null>(null);
  const [datasets, setDatasets] = useState<DatasetSummary[]>([]);
  const [agentRunCount, setAgentRunCount] = useState<number>(0);
  const [reportCount, setReportCount] = useState<number>(0);
  const [checking, setChecking] = useState(true);

  const loadWorkspace = useCallback(async () => {
    setChecking(true);
    try {
      const [hRes, dRes, rRes, repRes] = await Promise.allSettled([
        api.get<ApiResponse<HealthData>>('/health'),
        api.get<ApiResponse<{ datasets: DatasetSummary[] }>>('/datasets'),
        api.get<ApiResponse<{ runs: Array<{ id: string }> }>>('/agents/runs'),
        api.get<ApiResponse<{ reports: Array<{ id: string }> }>>('/reports'),
      ]);
      setHealth(hRes.status === 'fulfilled' ? hRes.value.data.data : null);
      if (dRes.status === 'fulfilled') setDatasets(dRes.value.data.data.datasets);
      if (rRes.status === 'fulfilled') setAgentRunCount(rRes.value.data.data.runs.length);
      if (repRes.status === 'fulfilled') setReportCount(repRes.value.data.data.reports.length);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const dbConnected = health?.database === 'connected';
  const avgQuality =
    datasets.length > 0
      ? Math.round(
          (datasets.reduce((acc, d) => acc + d.qualityScore, 0) / datasets.length) * 10
        ) / 10
      : 0;
  const totalRows = datasets.reduce((acc, d) => acc + d.rowCount, 0);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Blinkit Yellow Hero Banner */}
        <section className="blinkit-hero rounded-3xl p-6 sm:p-8 lg:p-9 relative overflow-hidden">
          <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-white text-[#0071E3] shadow-sm">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#0071E3] animate-pulse-soft" />
                  {dbConnected ? 'Atlas Connected' : checking ? 'Connecting...' : 'DB Offline'}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold px-2.5 py-1 rounded-full bg-[#1D1D1F]/10 text-[#1D1D1F]">
                  API {health ? `up · ${health.uptimeSeconds}s` : 'checking'}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#1D1D1F] text-[#0071E3]">
                  <Zap className="h-3 w-3 fill-[#0071E3]" />
                  6-Agent Engine
                </span>
              </div>

              <h2 className="font-display text-2xl sm:text-3xl lg:text-[34px] font-extrabold tracking-tight text-[#1D1D1F]">
                Welcome back, {user?.name.split(' ')[0]}.
              </h2>
              <p className="text-sm text-[#1D1D1F]/80 font-medium leading-relaxed">
                Upload spreadsheets, run automated EDA, or ask our 6-agent AI team — answers,
                charts, and verified reports delivered in seconds.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                to="/business"
                className="btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold"
              >
                <Zap className="h-4 w-4 fill-white" />
                Open Business HQ (3D)
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/agent-studio"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#F5F5F7] border border-[#1D1D1F]/10 text-sm font-bold text-[#1D1D1F] shadow-sm transition"
              >
                <Bot className="h-4 w-4 text-[#0071E3]" />
                Agent Studio
              </Link>
              <Link
                to="/datasets"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#F5F5F7] border border-[#1D1D1F]/10 text-sm font-bold text-[#1D1D1F] shadow-sm transition"
              >
                <UploadCloud className="h-4 w-4 text-[#0071E3]" />
                Upload Data
              </Link>
              <button
                onClick={loadWorkspace}
                disabled={checking}
                className="p-2.5 rounded-xl bg-white hover:bg-[#F5F5F7] border border-[#1D1D1F]/10 text-[#1D1D1F] shadow-sm transition cursor-pointer disabled:opacity-50"
                title="Refresh workspace status"
                aria-label="Refresh workspace status"
              >
                <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        </section>

        {/* KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <Link to="/datasets" className="surface-card surface-card-hover rounded-2xl p-5 block">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-[#6E6E73]">Datasets Indexed</p>
                <p className="font-display text-3xl font-extrabold text-[#1D1D1F] tabular-nums mt-1.5">
                  {datasets.length}
                </p>
              </div>
              <div className="h-10 w-10 rounded-xl bg-[#EBF3FC] flex items-center justify-center">
                <Database className="h-5 w-5 text-[#0071E3]" />
              </div>
            </div>
            <p className="text-xs text-[#86868B] mt-3 font-mono tabular-nums">
              {totalRows.toLocaleString()} rows in Atlas
            </p>
          </Link>

          <Link
            to="/datasets"
            className="surface-card surface-card-hover rounded-2xl p-5 flex items-center justify-between gap-3"
          >
            <div>
              <p className="text-xs font-semibold text-[#6E6E73]">Avg Quality Score</p>
              <p className="font-display text-3xl font-extrabold text-[#1D1D1F] tabular-nums mt-1.5">
                {datasets.length > 0 ? avgQuality : '—'}
                {datasets.length > 0 && (
                  <span className="text-sm font-medium text-[#86868B] ml-0.5">/100</span>
                )}
              </p>
              <p className="text-xs text-[#86868B] mt-3">
                {datasets.length > 0 ? 'Completeness & IQR health' : 'Upload a file to score'}
              </p>
            </div>
            <QualityRing score={datasets.length > 0 ? avgQuality : 0} size={60} strokeWidth={5.5} />
          </Link>

          <Link to="/agent-studio" className="surface-card surface-card-hover rounded-2xl p-5 block">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-[#6E6E73]">AI Agent Runs</p>
                <p className="font-display text-3xl font-extrabold text-[#1D1D1F] tabular-nums mt-1.5">
                  {agentRunCount}
                </p>
              </div>
              <div className="h-10 w-10 rounded-xl bg-[#F0F1F5] border border-[#D2D2D7] flex items-center justify-center">
                <Bot className="h-5 w-5 text-[#1D1D1F]" />
              </div>
            </div>
            <p className="text-xs text-[#0071E3] mt-3 inline-flex items-center gap-1 font-bold">
              Stream live trace <ArrowUpRight className="h-3.5 w-3.5" />
            </p>
          </Link>

          <Link to="/reports" className="surface-card surface-card-hover rounded-2xl p-5 block">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-[#6E6E73]">Executive Reports</p>
                <p className="font-display text-3xl font-extrabold text-[#1D1D1F] tabular-nums mt-1.5">
                  {reportCount}
                </p>
              </div>
              <div className="h-10 w-10 rounded-xl bg-[#EBF3FC] flex items-center justify-center">
                <FileBarChart2 className="h-5 w-5 text-[#0071E3]" />
              </div>
            </div>
            <p className="text-xs text-[#0071E3] mt-3 inline-flex items-center gap-1 font-bold">
              Export PDF or share <ArrowUpRight className="h-3.5 w-3.5" />
            </p>
          </Link>
        </section>

        {/* Connected 6-Agent Pipeline */}
        <section className="surface-card rounded-2xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
            <div>
              <h3 className="font-display text-base font-extrabold text-[#1D1D1F]">
                Six Specialized Intelligence Agents
              </h3>
              <p className="text-xs text-[#6E6E73] mt-0.5">
                Deterministic math runs inside isolated tools — AI plans, visualizes, and verifies
                every number.
              </p>
            </div>
            <Link
              to="/agent-studio"
              className="text-xs font-bold text-[#0071E3] hover:text-[#005BB5] inline-flex items-center gap-1 w-fit"
            >
              Try it live <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 relative">
            {agentPipeline.map((agent, index) => {
              const Icon = agent.icon;
              return (
                <div key={agent.name} className="relative group">
                  <div className="bg-[#F5F5F7] border border-[#E5E5EA] hover:border-[#0071E3] rounded-xl p-4 h-full flex flex-col gap-3 transition-colors">
                    <div className="flex items-center justify-between">
                      <div
                        className={`h-9 w-9 rounded-xl border flex items-center justify-center ${agent.tint}`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="text-[10px] font-mono text-[#86868B] font-bold">
                        0{index + 1}
                      </span>
                    </div>
                    <div>
                      <div className="font-display text-sm font-bold text-[#1D1D1F]">
                        {agent.name}
                      </div>
                      <div className="text-[11px] text-[#6E6E73] mt-0.5 leading-snug">
                        {agent.role}
                      </div>
                    </div>
                  </div>
                  {index < agentPipeline.length - 1 && (
                    <div className="hidden lg:block absolute top-1/2 -right-3 w-3 h-[2px] bg-[#E5E5EA] overflow-hidden z-10">
                      <div
                        className="h-full w-2 bg-[#0071E3] animate-flow-dot"
                        style={{ animationDelay: `${index * 0.35}s` }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Modules + Recent Datasets */}
        <section className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <div className="xl:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {modules.map((mod) => {
              const Icon = mod.icon;
              return (
                <Link
                  key={mod.title}
                  to={mod.to}
                  className="surface-card surface-card-hover rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div
                      className={`h-10 w-10 rounded-xl flex items-center justify-center ${mod.iconBg}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="font-display text-base font-extrabold text-[#1D1D1F]">
                      {mod.title}
                    </h3>
                    <p className="text-xs text-[#6E6E73] leading-relaxed">{mod.desc}</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0071E3]">
                    {mod.cta}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              );
            })}
          </div>

          <div className="surface-card rounded-2xl p-5 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-sm font-extrabold text-[#1D1D1F]">
                Recent Datasets
              </h3>
              <Link to="/datasets" className="text-xs font-bold text-[#0071E3] hover:underline">
                View all
              </Link>
            </div>
            {datasets.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-3">
                <FileSpreadsheet className="h-9 w-9 text-[#AEAEB2] mb-2.5" />
                <p className="text-xs font-bold text-[#2C2C2E]">No datasets yet</p>
                <p className="text-[11px] text-[#6E6E73] mt-1 mb-4">
                  Upload <span className="font-mono text-[#1D1D1F]">sample_sales_analytics.xlsx</span>{' '}
                  for instant charts.
                </p>
                <Link
                  to="/datasets"
                  className="btn-primary text-xs font-bold px-3.5 py-2 rounded-xl"
                >
                  Upload First Dataset
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                {datasets.slice(0, 4).map((ds) => (
                  <Link
                    key={ds.id}
                    to={`/datasets/${ds.id}`}
                    className="bg-[#F5F5F7] border border-[#E5E5EA] hover:border-[#0071E3] rounded-xl p-3 flex items-center justify-between gap-3 transition"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#1D1D1F] truncate">{ds.name}</div>
                      <div className="text-[11px] text-[#6E6E73] font-mono mt-0.5 tabular-nums">
                        {ds.rowCount.toLocaleString()} rows · {ds.columnCount} cols · v{ds.version}
                      </div>
                    </div>
                    <QualityRing score={ds.qualityScore} size={38} strokeWidth={3.5} />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </DashboardLayout>
  );
}
