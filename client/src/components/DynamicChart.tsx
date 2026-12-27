import { useId, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ChartSpec } from '../types/agent';

type RenderChartType = ChartSpec['type'];

const PIE_COLORS = ['#0071E3', '#1D1D1F', '#6E6E73', '#AEAEB2', '#5AC8FA', '#8E8E93'];

const tooltipStyle = {
  backgroundColor: 'rgba(255, 255, 255, 0.98)',
  borderColor: '#D2D2D7',
  borderRadius: 12,
  fontSize: 12,
  color: '#1D1D1F',
  boxShadow: '0 10px 30px rgba(0, 0, 0, 0.1)',
};

const SWITCH_OPTIONS: Array<{ type: RenderChartType; label: string }> = [
  { type: 'bar', label: 'Col' },
  { type: 'horizontal_bar', label: 'Rank' },
  { type: 'line', label: 'Trend' },
  { type: 'pie', label: 'Share' },
  { type: 'radar', label: 'Index' },
];

const TYPE_LABEL: Record<RenderChartType, string> = {
  bar: 'Column',
  horizontal_bar: 'Leaderboard',
  line: 'Trend',
  pie: 'Share',
  scatter: 'Driver Plot',
  radar: 'Balance',
};

function fmtTick(v: unknown) {
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v ?? '').slice(0, 12);
  const abs = Math.abs(n);
  if (abs >= 10_000_000) return `${(n / 10_000_000).toFixed(1)}Cr`;
  if (abs >= 100_000) return `${(n / 100_000).toFixed(1)}L`;
  if (abs >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return String(Math.round(n * 10) / 10);
}

export function DynamicChart({
  chart,
  allowSwitch = false,
  tall = false,
}: {
  chart: ChartSpec;
  allowSwitch?: boolean;
  tall?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const [activeType, setActiveType] = useState<RenderChartType>(chart.type);

  if (!chart?.data || chart.data.length === 0) return null;

  const canSwitch = allowSwitch && chart.type !== 'scatter' && chart.data.length >= 2;
  const maxVal = Math.max(
    ...chart.data.map((d) => Number(d[chart.yKey]) || 0)
  );
  const totalVal =
    chart.data.reduce((sum, d) => sum + (Number(d[chart.yKey]) || 0), 0) || 1;
  const chartHeight = tall ? 'h-72' : 'h-64';

  return (
    <div className="bg-white border border-[#E5E5EA] rounded-2xl p-4 sm:p-5 shadow-[0_2px_14px_-6px_rgba(0,0,0,0.06)] transition hover:border-[#D2D2D7] break-inside-avoid">
      <div className="mb-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="font-display text-[14.5px] font-semibold text-[#1D1D1F] tracking-tight">
              {chart.title}
            </h4>
            {!canSwitch && (
              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#F5F5F7] text-[#6E6E73] border border-[#E5E5EA] shrink-0">
                {TYPE_LABEL[activeType]}
              </span>
            )}
          </div>
          {chart.summary && (
            <p className="text-[12px] text-[#6E6E73] mt-0.5 leading-snug">{chart.summary}</p>
          )}
        </div>

        {canSwitch && (
          <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#F5F5F7] border border-[#E5E5EA] shrink-0 print:hidden">
            {SWITCH_OPTIONS.map((opt) => (
              <button
                key={opt.type}
                type="button"
                onClick={() => setActiveType(opt.type)}
                className={`px-2 py-1 rounded-md text-[10.5px] font-semibold transition cursor-pointer ${
                  activeType === opt.type
                    ? 'bg-white text-[#1D1D1F] shadow-xs'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className={`${chartHeight} w-full`}>
        {activeType === 'bar' && (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart.data} margin={{ top: 8, right: 8, left: -10, bottom: 4 }}>
              <defs>
                <linearGradient id={`barTop-${uid}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0077ED" stopOpacity={1} />
                  <stop offset="100%" stopColor="#0071E3" stopOpacity={0.85} />
                </linearGradient>
                <linearGradient id={`barBase-${uid}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3A3A3C" stopOpacity={0.88} />
                  <stop offset="100%" stopColor="#8E8E93" stopOpacity={0.72} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#EFEFF4" vertical={false} />
              <XAxis
                dataKey={chart.xKey}
                tick={{ fill: '#6E6E73', fontSize: 10.5 }}
                axisLine={{ stroke: '#E5E5EA' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={fmtTick}
                tick={{ fill: '#6E6E73', fontSize: 10.5 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val) => Number(val).toLocaleString()}
                cursor={{ fill: 'rgba(0, 113, 227, 0.05)' }}
              />
              <Bar dataKey={chart.yKey} radius={[8, 8, 2, 2]} maxBarSize={54}>
                {chart.data.map((entry, idx) => (
                  <Cell
                    key={idx}
                    fill={
                      Number(entry[chart.yKey]) === maxVal && maxVal > 0
                        ? `url(#barTop-${uid})`
                        : `url(#barBase-${uid})`
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}

        {activeType === 'horizontal_bar' && (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chart.data.slice(0, 7)}
              layout="vertical"
              margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#EFEFF4" horizontal={false} />
              <XAxis
                type="number"
                tickFormatter={fmtTick}
                tick={{ fill: '#6E6E73', fontSize: 10.5 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey={chart.xKey}
                width={92}
                tick={{ fill: '#2C2C2E', fontSize: 11, fontWeight: 500 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val) => Number(val).toLocaleString()}
                cursor={{ fill: 'rgba(0, 113, 227, 0.05)' }}
              />
              <Bar dataKey={chart.yKey} radius={[0, 8, 8, 0]} barSize={20}>
                {chart.data.slice(0, 7).map((_, idx) => (
                  <Cell
                    key={idx}
                    fill={idx === 0 ? '#0071E3' : idx === 1 ? '#1D1D1F' : '#8E8E93'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}

        {activeType === 'line' && (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chart.data} margin={{ top: 8, right: 12, left: -10, bottom: 4 }}>
              <defs>
                <linearGradient id={`areaGrad-${uid}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0071E3" stopOpacity={0.24} />
                  <stop offset="100%" stopColor="#0071E3" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#EFEFF4" vertical={false} />
              <XAxis
                dataKey={chart.xKey}
                tick={{ fill: '#6E6E73', fontSize: 10.5 }}
                axisLine={{ stroke: '#E5E5EA' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={fmtTick}
                tick={{ fill: '#6E6E73', fontSize: 10.5 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val) => Number(val).toLocaleString()}
              />
              <Area
                type="monotone"
                dataKey={chart.yKey}
                stroke="#0071E3"
                strokeWidth={2.5}
                fill={`url(#areaGrad-${uid})`}
                dot={{ r: 3.5, fill: '#FFFFFF', stroke: '#0071E3', strokeWidth: 2 }}
                activeDot={{ r: 6, fill: '#0071E3' }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}

        {activeType === 'pie' && (
          <div className="h-full flex flex-col sm:flex-row items-center gap-3">
            <div className="flex-1 w-full h-44 sm:h-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={chart.data.slice(0, 6)}
                    dataKey={chart.yKey}
                    nameKey={chart.xKey}
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={3}
                    stroke="#FFFFFF"
                    strokeWidth={2}
                  >
                    {chart.data.slice(0, 6).map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val) => {
                      const n = Number(val) || 0;
                      return `${n.toLocaleString()} (${((n / totalVal) * 100).toFixed(1)}%)`;
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="w-full sm:w-44 space-y-1.5 text-[11px] shrink-0 overflow-y-auto max-h-44">
              {chart.data.slice(0, 6).map((item, idx) => {
                const v = Number(item[chart.yKey]) || 0;
                const pct = ((v / totalVal) * 100).toFixed(0);
                return (
                  <div key={idx} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                      />
                      <span className="text-[#2C2C2E] truncate font-medium">
                        {String(item[chart.xKey] ?? '')}
                      </span>
                    </span>
                    <span className="font-mono font-semibold text-[#1D1D1F] shrink-0">{pct}%</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeType === 'radar' && (
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={chart.data.slice(0, 7)} outerRadius="72%">
              <PolarGrid stroke="#E5E5EA" />
              <PolarAngleAxis
                dataKey={chart.xKey}
                tick={{ fill: '#48484A', fontSize: 11, fontWeight: 500 }}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val) => Number(val).toLocaleString()}
              />
              <Radar
                dataKey={chart.yKey}
                stroke="#0071E3"
                strokeWidth={2}
                fill="#0071E3"
                fillOpacity={0.18}
              />
            </RadarChart>
          </ResponsiveContainer>
        )}

        {activeType === 'scatter' && (
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 8, right: 12, left: -10, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#EFEFF4" />
              <XAxis
                dataKey={chart.xKey}
                type="number"
                tickFormatter={fmtTick}
                tick={{ fill: '#6E6E73', fontSize: 10.5 }}
                axisLine={{ stroke: '#E5E5EA' }}
                tickLine={false}
              />
              <YAxis
                dataKey={chart.yKey}
                type="number"
                tickFormatter={fmtTick}
                tick={{ fill: '#6E6E73', fontSize: 10.5 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val) => Number(val).toLocaleString()}
                cursor={{ strokeDasharray: '3 3', stroke: '#AEAEB2' }}
              />
              <Scatter data={chart.data} fill="#0071E3" fillOpacity={0.78} />
            </ScatterChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
