import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Bot,
  Briefcase,
  Crown,
  Loader2,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DashboardLayout } from '../components/DashboardLayout';
import {
  Interactive3DBarChart,
  Interactive3DBubbleChart,
} from '../components/Interactive3DChart';
import { QualityRing } from '../components/QualityRing';
import { api, extractApiError } from '../lib/api';
import { buildBusinessSnapshot } from '../lib/businessAnalytics';
import type { ApiResponse } from '../types/auth';
import type { DatasetDetail, DatasetRowsResponse, DatasetSummary } from '../types/dataset';

const PIE_COLORS = ['#0071E3', '#1D1D1F', '#6E6E73', '#AEAEB2', '#5AC8FA', '#8E8E93'];

const tooltipStyle = {
  backgroundColor: '#FFFFFF',
  borderColor: '#E5E5EA',
  borderRadius: 12,
  fontSize: 12,
  color: '#1D1D1F',
  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.1)',
};

function fmtMoney(n: number, isCurrency: boolean) {
  const abs = Math.abs(n);
  const p = isCurrency ? '₹' : '';
  if (abs >= 10_000_000) return `${p}${(n / 10_000_000).toFixed(2)}Cr`;
  if (abs >= 100_000) return `${p}${(n / 100_000).toFixed(2)}L`;
  if (abs >= 1_000) return `${p}${(n / 1_000).toFixed(1)}K`;
  return `${p}${n.toLocaleString()}`;
}

export function BusinessHQPage() {
  const [datasets, setDatasets] = useState<DatasetSummary[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [detail, setDetail] = useState<DatasetDetail | null>(null);
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [loadingData, setLoadingData] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const { data } = await api.get<ApiResponse<{ datasets: DatasetSummary[] }>>('/datasets');
        const list = data.data.datasets;
        setDatasets(list);
        if (list.length > 0) setSelectedId(list[0].id);
      } catch (err) {
        setError(extractApiError(err).message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const loadBusinessData = useCallback(async (id: string) => {
    if (!id) return;
    setLoadingData(true);
    setError(null);
    try {
      const [dRes, rRes] = await Promise.all([
        api.get<ApiResponse<{ dataset: DatasetDetail }>>(`/datasets/${id}`),
        api.get<ApiResponse<DatasetRowsResponse>>(`/datasets/${id}/rows`, {
          params: { page: 1, limit: 200 },
        }),
      ]);
      setDetail(dRes.data.data.dataset);
      setRows(rRes.data.data.rows);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (selectedId) loadBusinessData(selectedId);
  }, [selectedId, loadBusinessData]);

  const snap = useMemo(() => {
    if (!detail || rows.length === 0) return null;
    return buildBusinessSnapshot(detail, rows);
  }, [detail, rows]);

  if (loading) {
    return (
      <DashboardLayout>
        <div className="py-24 flex items-center justify-center gap-3 text-[#6E6E73]">
          <Loader2 className="h-6 w-6 animate-spin text-[#0071E3]" />
          Loading Business HQ...
        </div>
      </DashboardLayout>
    );
  }

  if (datasets.length === 0) {
    return (
      <DashboardLayout>
        <div className="surface-card rounded-3xl p-10 text-center max-w-xl mx-auto mt-10 space-y-4">
          <div className="h-14 w-14 rounded-2xl bg-[#1D1D1F] flex items-center justify-center mx-auto shadow-sm">
            <Briefcase className="h-7 w-7 text-white" />
          </div>
          <h2 className="font-display text-2xl font-extrabold text-[#1D1D1F]">
            Unlock Your Business HQ
          </h2>
          <p className="text-sm text-[#6E6E73]">
            Upload <span className="font-mono text-[#1D1D1F]">sample_sales_analytics.xlsx</span> to
            see live Founder KPIs, rotatable 3D charts, profit margins, and your AI growth playbook.
          </p>
          <Link
            to="/datasets"
            className="btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold"
          >
            Upload Dataset
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Executive Brand Strategy Hero */}
        <section className="blinkit-hero rounded-3xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-[#1D1D1F] text-white px-2.5 py-1 rounded-full">
              <Crown className="h-3.5 w-3.5 text-[#5AC8FA]" />
              EXECUTIVE INTELLIGENCE · 3D
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1D1D1F]">
              Your business, in three dimensions.
            </h2>
            <p className="text-sm text-[#1D1D1F]/80 font-medium">
              Every revenue driver, margin win, regional leader, and growth opportunity — distilled
              into clear next moves for your business.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-white border border-[#1D1D1F]/15 text-sm font-bold text-[#1D1D1F] shadow-xs focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
            >
              {datasets.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.rowCount} rows)
                </option>
              ))}
            </select>
            <Link
              to={`/agent-studio?datasetId=${selectedId}`}
              className="btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold"
            >
              <Bot className="h-4 w-4" />
              Ask Strategist
            </Link>
          </div>
        </section>

        {error && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {loadingData || !snap || !detail ? (
          <div className="surface-card rounded-2xl p-16 flex items-center justify-center gap-3 text-[#6E6E73]">
            <Loader2 className="h-6 w-6 animate-spin text-[#0071E3]" />
            Computing executive KPIs &amp; 3D geometry...
          </div>
        ) : (
          <>
            {/* Business Owner KPI Strip */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="surface-card surface-card-hover rounded-2xl p-5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#6E6E73]">
                  Total {snap.primaryMetricName}
                </p>
                <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#1D1D1F] tabular-nums mt-1.5">
                  {fmtMoney(snap.totalPrimary, snap.isCurrency)}
                </p>
                {snap.momGrowthPct !== null ? (
                  <span
                    className={`mt-2 inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                      snap.momGrowthPct >= 0
                        ? 'bg-[#EBF3FC] text-[#0071E3]'
                        : 'bg-red-50 text-red-600'
                    }`}
                  >
                    {snap.momGrowthPct >= 0 ? (
                      <TrendingUp className="h-3 w-3" />
                    ) : (
                      <TrendingDown className="h-3 w-3" />
                    )}
                    {snap.momGrowthPct > 0 ? `+${snap.momGrowthPct}%` : `${snap.momGrowthPct}%`} MoM
                  </span>
                ) : (
                  <p className="text-[11px] text-[#86868B] mt-2 font-mono">
                    {rows.length} orders analyzed
                  </p>
                )}
              </div>

              <div className="surface-card surface-card-hover rounded-2xl p-5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#6E6E73]">
                  {snap.totalProfit !== null ? 'Net Profit' : 'Avg per Row'}
                </p>
                <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#0071E3] tabular-nums mt-1.5">
                  {snap.totalProfit !== null
                    ? fmtMoney(snap.totalProfit, snap.isCurrency)
                    : fmtMoney(snap.avgOrderValue, snap.isCurrency)}
                </p>
                <p className="text-[11px] text-[#6E6E73] mt-2 font-bold">
                  {snap.profitMarginPct !== null
                    ? `${snap.profitMarginPct}% net margin`
                    : `Mean ${snap.primaryMetricName}`}
                </p>
              </div>

              <div className="surface-card surface-card-hover rounded-2xl p-5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#6E6E73]">
                  Avg Order Value
                </p>
                <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#1D1D1F] tabular-nums mt-1.5">
                  {fmtMoney(snap.avgOrderValue, snap.isCurrency)}
                </p>
                <p className="text-[11px] text-[#86868B] mt-2 font-mono">
                  across {rows.length} records
                </p>
              </div>

              <div className="surface-card surface-card-hover rounded-2xl p-5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#6E6E73]">
                  #1 Growth Engine
                </p>
                <p className="font-display text-2xl font-extrabold text-[#1D1D1F] truncate mt-1.5">
                  {snap.topSegment?.name || '—'}
                </p>
                <p className="text-[11px] font-bold text-[#0071E3] mt-2">
                  {snap.topSegment ? `${snap.topSegment.sharePct}% revenue share` : 'Add category col'}
                </p>
              </div>

              <div className="surface-card surface-card-hover rounded-2xl p-5 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#6E6E73]">
                    Data Trust
                  </p>
                  <p className="font-display text-2xl font-extrabold text-[#1D1D1F] tabular-nums mt-1.5">
                    {detail.quality.score}%
                  </p>
                  <p className="text-[11px] text-[#6E6E73] mt-2">
                    v{detail.version} · {detail.quality.duplicateRows} dups
                  </p>
                </div>
                <QualityRing score={detail.quality.score} size={52} strokeWidth={5} />
              </div>
            </section>

            {/* TRUE INTERACTIVE 3D CHARTS ROW */}
            <section className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              {snap.segmentBars3D.length > 0 && (
                <Interactive3DBarChart
                  title={`3D ${snap.primaryMetricName} Towers by ${snap.groupColName}`}
                  subtitle="Drag to rotate 360°, scroll to zoom, hover towers for exact rank & share"
                  data={snap.segmentBars3D}
                  valuePrefix={snap.isCurrency ? '₹' : ''}
                  height={370}
                />
              )}

              {snap.bubble3D.length > 0 && (
                <Interactive3DBubbleChart
                  title="3D Deal Performance Cube"
                  subtitle={`Spatial map of ${snap.bubbleLabels.x}, ${snap.bubbleLabels.y} & ${snap.bubbleLabels.z}`}
                  xLabel={snap.bubbleLabels.x}
                  yLabel={snap.bubbleLabels.y}
                  zLabel={snap.bubbleLabels.z}
                  points={snap.bubble3D}
                  height={370}
                />
              )}
            </section>

            {/* Business Combo Chart + Segment Radar */}
            <section className="grid grid-cols-1 xl:grid-cols-3 gap-5">
              <div className="xl:col-span-2 surface-card rounded-2xl p-5">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="font-display text-base font-extrabold text-[#1D1D1F]">
                      {snap.profitMetricName
                        ? `${snap.primaryMetricName} vs ${snap.profitMetricName} by ${snap.groupColName}`
                        : `${snap.primaryMetricName} Performance Breakdown`}
                    </h3>
                    <p className="text-xs text-[#6E6E73]">
                      Compare top-line volume (bars) against profitability / secondary KPI (line)
                    </p>
                  </div>
                </div>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={snap.comboByGroup}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E5EA" vertical={false} />
                      <XAxis dataKey="name" tick={{ fill: '#48484A', fontSize: 11 }} />
                      <YAxis tick={{ fill: '#515154', fontSize: 11 }} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar
                        dataKey="primary"
                        name={snap.primaryMetricName}
                        fill="#0071E3"
                        radius={[7, 7, 2, 2]}
                      />
                      {snap.profitMetricName && (
                        <Line
                          type="monotone"
                          dataKey="secondary"
                          name={snap.profitMetricName}
                          stroke="#1D1D1F"
                          strokeWidth={3}
                          dot={{ r: 4, fill: '#0071E3', stroke: '#1D1D1F', strokeWidth: 1.5 }}
                        />
                      )}
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="surface-card rounded-2xl p-5">
                <h3 className="font-display text-base font-extrabold text-[#1D1D1F]">
                  Segment Balance Radar
                </h3>
                <p className="text-xs text-[#6E6E73] mb-2">
                  Normalized Value Index vs Volume Index
                </p>
                <div className="h-72">
                  {snap.radarData.length >= 3 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart data={snap.radarData}>
                        <PolarGrid stroke="#E5E5EA" />
                        <PolarAngleAxis dataKey="subject" tick={{ fill: '#2C2C2E', fontSize: 11 }} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Radar
                          name="Value"
                          dataKey="score"
                          stroke="#0071E3"
                          fill="#0071E3"
                          fillOpacity={0.35}
                        />
                        <Radar
                          name="Volume"
                          dataKey="volume"
                          stroke="#D97706"
                          fill="#0071E3"
                          fillOpacity={0.35}
                        />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                      </RadarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center text-xs text-[#86868B] text-center">
                      Need at least 3 distinct segments to draw a radar chart.
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Monthly Growth Area + Category Share Donut & Pareto */}
            <section className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              {snap.monthlyTrend.length > 0 && (
                <div className="surface-card rounded-2xl p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="font-display text-base font-extrabold text-[#1D1D1F]">
                        Monthly Growth Trajectory
                      </h3>
                      <p className="text-xs text-[#6E6E73]">
                        Trend across {snap.monthlyTrend.length} month(s)
                      </p>
                    </div>
                    {snap.momGrowthPct !== null && (
                      <span
                        className={`text-xs font-mono font-bold px-2.5 py-1 rounded-full ${
                          snap.momGrowthPct >= 0
                            ? 'bg-[#EBF3FC] text-[#0071E3]'
                            : 'bg-red-50 text-red-600'
                        }`}
                      >
                        {snap.momGrowthPct >= 0 ? `+${snap.momGrowthPct}%` : `${snap.momGrowthPct}%`}
                      </span>
                    )}
                  </div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={snap.monthlyTrend}>
                        <defs>
                          <linearGradient id="bizTrendFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#0071E3" stopOpacity={0.22} />
                            <stop offset="100%" stopColor="#0071E3" stopOpacity={0.0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E5EA" vertical={false} />
                        <XAxis dataKey="period" tick={{ fill: '#515154', fontSize: 11 }} />
                        <YAxis tick={{ fill: '#515154', fontSize: 11 }} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Area
                          type="monotone"
                          dataKey="primary"
                          name={snap.primaryMetricName}
                          stroke="#0071E3"
                          strokeWidth={2.5}
                          fill="url(#bizTrendFill)"
                          dot={{ r: 3.5, fill: '#0071E3', stroke: '#0071E3', strokeWidth: 2 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {snap.productTop.length > 0 && (
                <div className="surface-card rounded-2xl p-5">
                  <div className="mb-4">
                    <h3 className="font-display text-base font-extrabold text-[#1D1D1F]">
                      {snap.secondaryGroupName} Revenue Mix
                    </h3>
                    <p className="text-xs text-[#6E6E73]">
                      Pareto contribution breakdown
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                    <div className="h-56">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={snap.productTop.slice(0, 6)}
                            dataKey="primary"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={44}
                            outerRadius={76}
                            paddingAngle={2}
                            stroke="#FFFFFF"
                            strokeWidth={2}
                          >
                            {snap.productTop.slice(0, 6).map((_, idx) => (
                              <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip contentStyle={tooltipStyle} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="space-y-2.5">
                      {snap.productTop.slice(0, 5).map((item, idx) => (
                        <div key={item.name} className="space-y-1">
                          <div className="flex justify-between text-xs font-semibold gap-2">
                            <span className="truncate text-[#1D1D1F] flex items-center gap-1.5">
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                              />
                              {item.name}
                            </span>
                            <span className="font-mono text-[#0071E3] shrink-0">
                              {item.sharePct}%
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[#E5E5EA] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(100, item.sharePct)}%`,
                                backgroundColor: PIE_COLORS[idx % PIE_COLORS.length],
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* CEO Brand & Growth Action Playbook */}
            <section className="surface-card rounded-2xl p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 rounded-xl bg-[#1D1D1F] flex items-center justify-center">
                    <Target className="h-5 w-5 text-white" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-extrabold text-[#1D1D1F]">
                      CEO Action Playbook
                    </h3>
                    <p className="text-xs text-[#6E6E73]">
                      Strategic decisions computed directly from your live numbers
                    </p>
                  </div>
                </div>
                <Link
                  to={`/datasets/${detail.id}`}
                  className="text-xs font-bold text-[#0071E3] inline-flex items-center gap-1"
                >
                  Open full dataset studio <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {snap.playbook.map((p, idx) => (
                  <div
                    key={idx}
                    className={`rounded-2xl p-4 border space-y-1.5 ${
                      p.priority === 'HIGH'
                        ? 'bg-red-50/60 border-red-200'
                        : p.priority === 'OPPORTUNITY'
                          ? 'bg-[#EBF3FC] border-[#BBD6F4]'
                          : 'bg-[#F0F1F5] border-[#D2D2D7]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                          p.priority === 'HIGH'
                            ? 'bg-red-600 text-white'
                            : p.priority === 'OPPORTUNITY'
                              ? 'bg-[#0071E3] text-white'
                              : 'bg-[#1D1D1F] text-white'
                        }`}
                      >
                        {p.priority}
                      </span>
                      <span className="text-[11px] font-semibold text-[#515154]">{p.impact}</span>
                    </div>
                    <h4 className="font-display text-sm font-extrabold text-[#1D1D1F]">
                      {p.title}
                    </h4>
                    <p className="text-xs text-[#2C2C2E] leading-relaxed">{p.action}</p>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
