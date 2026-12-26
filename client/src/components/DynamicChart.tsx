import { useId } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ChartSpec } from '../types/agent';

const PIE_COLORS = ['#0071E3', '#1D1D1F', '#6E6E73', '#AEAEB2', '#5AC8FA', '#8E8E93'];

const tooltipStyle = {
  backgroundColor: 'rgba(255, 255, 255, 0.96)',
  borderColor: '#D2D2D7',
  borderRadius: 12,
  fontSize: 12,
  color: '#1D1D1F',
  boxShadow: '0 8px 28px rgba(0, 0, 0, 0.1)',
};

export function DynamicChart({ chart }: { chart: ChartSpec }) {
  const uid = useId().replace(/:/g, '');
  if (!chart?.data || chart.data.length === 0) return null;

  return (
    <div className="bg-[#F5F5F7]/80 border border-[#E5E5EA] rounded-2xl p-4 mt-3">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="font-display text-sm font-semibold text-[#1D1D1F] truncate">
            {chart.title}
          </h4>
          {chart.summary && (
            <p className="text-[11.5px] text-[#6E6E73] mt-0.5 leading-snug">{chart.summary}</p>
          )}
        </div>
        <span className="text-[10px] font-mono font-medium uppercase px-2 py-0.5 rounded-full bg-white text-[#6E6E73] border border-[#D2D2D7] shrink-0">
          {chart.type}
        </span>
      </div>

      <div className="h-60 w-full">
        {chart.type === 'bar' && (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart.data} margin={{ top: 4, right: 8, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id={`barGrad-${uid}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1D1D1F" stopOpacity={0.92} />
                  <stop offset="100%" stopColor="#6E6E73" stopOpacity={0.75} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E5EA" vertical={false} />
              <XAxis
                dataKey={chart.xKey}
                tick={{ fill: '#6E6E73', fontSize: 10.5 }}
                axisLine={{ stroke: '#D2D2D7' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: '#6E6E73', fontSize: 10.5 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(0, 113, 227, 0.06)' }} />
              <Bar dataKey={chart.yKey} fill={`url(#barGrad-${uid})`} radius={[7, 7, 2, 2]} />
            </BarChart>
          </ResponsiveContainer>
        )}

        {chart.type === 'line' && (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chart.data} margin={{ top: 4, right: 8, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id={`areaGrad-${uid}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0071E3" stopOpacity={0.22} />
                  <stop offset="100%" stopColor="#0071E3" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E5EA" vertical={false} />
              <XAxis
                dataKey={chart.xKey}
                tick={{ fill: '#6E6E73', fontSize: 10.5 }}
                axisLine={{ stroke: '#D2D2D7' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: '#6E6E73', fontSize: 10.5 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip contentStyle={tooltipStyle} />
              <Area
                type="monotone"
                dataKey={chart.yKey}
                stroke="#0071E3"
                strokeWidth={2.2}
                fill={`url(#areaGrad-${uid})`}
                dot={{ r: 3, fill: '#FFFFFF', stroke: '#0071E3', strokeWidth: 2 }}
                activeDot={{ r: 5, fill: '#0071E3' }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}

        {chart.type === 'pie' && (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chart.data}
                dataKey={chart.yKey}
                nameKey={chart.xKey}
                cx="50%"
                cy="50%"
                innerRadius={52}
                outerRadius={82}
                paddingAngle={2.5}
                stroke="#FFFFFF"
                strokeWidth={2}
                label={({ name, percent }) =>
                  `${String(name ?? '').slice(0, 12)} ${((percent || 0) * 100).toFixed(0)}%`
                }
              >
                {chart.data.map((_, idx) => (
                  <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} />
            </PieChart>
          </ResponsiveContainer>
        )}

        {chart.type === 'scatter' && (
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 4, right: 8, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E5EA" />
              <XAxis
                dataKey={chart.xKey}
                type="number"
                tick={{ fill: '#6E6E73', fontSize: 10.5 }}
                axisLine={{ stroke: '#D2D2D7' }}
                tickLine={false}
              />
              <YAxis
                dataKey={chart.yKey}
                type="number"
                tick={{ fill: '#6E6E73', fontSize: 10.5 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip contentStyle={tooltipStyle} cursor={{ strokeDasharray: '3 3', stroke: '#AEAEB2' }} />
              <Scatter data={chart.data} fill="#0071E3" fillOpacity={0.78} />
            </ScatterChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
