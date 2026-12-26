import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowUpDown,
  BarChart3,
  Bot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  History,
  Info,
  Loader2,
  Search,
  Sparkles,
  Table as TableIcon,
  Wand2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DashboardLayout } from '../components/DashboardLayout';
import { Interactive3DBarChart } from '../components/Interactive3DChart';
import { QualityRing } from '../components/QualityRing';
import { api, extractApiError } from '../lib/api';
import type { ApiResponse } from '../types/auth';
import type {
  ColumnProfile,
  DatasetDetail,
  DatasetRowsResponse,
} from '../types/dataset';

type TabKey = 'overview' | 'explorer' | 'visual' | 'clean';

const typeBadgeColors: Record<string, string> = {
  numeric: 'bg-[#EBF3FC] text-[#0071E3] border-[#BBD6F4]',
  categorical: 'bg-[#F0F1F5] text-[#48484A] border-[#D2D2D7]',
  date: 'bg-sky-50 text-sky-700 border-sky-200',
  boolean: 'bg-purple-50 text-purple-700 border-purple-200',
  text: 'bg-[#F2F2F5] text-[#515154] border-[#D2D2D7]',
};

function corrCellColor(value: number) {
  const abs = Math.abs(value);
  if (value === 1) return 'bg-[#1D1D1F] text-white font-semibold';
  if (value > 0) {
    if (abs >= 0.7) return 'bg-[#0071E3] text-white';
    if (abs >= 0.4) return 'bg-[#0071E3]/25 text-[#005BB5]';
    return 'bg-[#EBF3FC] text-[#0071E3]';
  }
  if (abs >= 0.7) return 'bg-[#D93025] text-white';
  if (abs >= 0.4) return 'bg-[#FDECEC] text-[#B3261E]';
  return 'bg-[#F5F5F7] text-[#6E6E73]';
}

const tooltipStyle = {
  backgroundColor: '#FFFFFF',
  borderColor: '#E5E5EA',
  borderRadius: 10,
  fontSize: 12,
  color: '#1D1D1F',
  boxShadow: '0 8px 20px rgba(0,0,0,0.08)',
};

export function DatasetDetailPage() {
  const { id } = useParams<{ id: string }>();

  const [dataset, setDataset] = useState<DatasetDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>('overview');

  const [rowsData, setRowsData] = useState<DatasetRowsResponse | null>(null);
  const [rowsLoading, setRowsLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [selectedChartCol, setSelectedChartCol] = useState<string>('');
  const [cleanColumn, setCleanColumn] = useState<string>('');
  const [cleaning, setCleaning] = useState<string | null>(null);

  const loadDataset = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get<ApiResponse<{ dataset: DatasetDetail }>>(`/datasets/${id}`);
      setDataset(data.data.dataset);
      setSelectedChartCol((prev) => {
        if (prev && data.data.dataset.columns.some((c) => c.name === prev)) return prev;
        const preferred =
          data.data.dataset.columns.find((c) => c.inferredType === 'numeric') ||
          data.data.dataset.columns.find((c) => c.inferredType === 'categorical') ||
          data.data.dataset.columns[0];
        return preferred?.name || '';
      });
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  const loadRows = useCallback(async () => {
    if (!id) return;
    setRowsLoading(true);
    try {
      const { data } = await api.get<ApiResponse<DatasetRowsResponse>>(`/datasets/${id}/rows`, {
        params: { page, limit: 25, search, sortBy, sortDir },
      });
      setRowsData(data.data);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setRowsLoading(false);
    }
  }, [id, page, search, sortBy, sortDir]);

  useEffect(() => {
    loadDataset();
  }, [loadDataset]);

  useEffect(() => {
    if (tab === 'explorer') loadRows();
  }, [tab, loadRows]);

  const missingChartData = useMemo(() => {
    if (!dataset) return [];
    return dataset.columns
      .filter((c) => c.nullCount > 0)
      .map((c) => ({ column: c.name, missing: c.nullCount, percent: c.nullPercent }));
  }, [dataset]);

  const activeColProfile: ColumnProfile | undefined = useMemo(
    () => dataset?.columns.find((c) => c.name === selectedChartCol),
    [dataset, selectedChartCol]
  );

  const handleSort = (col: string) => {
    if (sortBy === col) setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir('asc');
    }
    setPage(1);
  };

  const handleClean = async (action: string) => {
    if (!id) return;
    setCleaning(action);
    setError(null);
    setNotice(null);
    try {
      const { data } = await api.post<
        ApiResponse<{ dataset: DatasetDetail; summary: { note: string; affectedRows: number } }>
      >(`/datasets/${id}/clean`, {
        action,
        ...(cleanColumn ? { column: cleanColumn } : {}),
      });
      setDataset(data.data.dataset);
      setNotice(data.data.summary.note);
      if (tab === 'explorer') loadRows();
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setCleaning(null);
    }
  };

  const handleExport = () => {
    if (!id) return;
    window.open(`/api/datasets/${id}/export`, '_blank');
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="py-24 flex items-center justify-center gap-3 text-[#6E6E73]">
          <Loader2 className="h-6 w-6 animate-spin text-[#0071E3]" />
          Loading dataset profile...
        </div>
      </DashboardLayout>
    );
  }

  if (!dataset) {
    return (
      <DashboardLayout>
        <div className="surface-card rounded-2xl p-8 text-center space-y-4">
          <AlertCircle className="h-8 w-8 text-red-500 mx-auto" />
          <p className="text-[#1D1D1F] font-semibold">{error || 'Dataset not found.'}</p>
          <Link to="/datasets" className="inline-flex items-center gap-2 text-sm font-bold text-[#0071E3]">
            <ArrowLeft className="h-4 w-4" />
            Back to Datasets
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  const tabs: Array<{ key: TabKey; label: string; icon: typeof Sparkles }> = [
    { key: 'overview', label: 'Overview & Quality', icon: Sparkles },
    { key: 'explorer', label: 'Data Explorer', icon: TableIcon },
    { key: 'visual', label: 'Visual EDA', icon: BarChart3 },
    { key: 'clean', label: 'Clean & History', icon: Wand2 },
  ];

  const missingPct = (
    (dataset.quality.totalNullCells / Math.max(1, dataset.rowCount * dataset.columnCount)) *
    100
  ).toFixed(1);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <Link
              to="/datasets"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E6E73] hover:text-[#0071E3] mb-2 transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Datasets
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#1D1D1F]">
                {dataset.name}
              </h2>
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-[#F0F1F5] text-[#1D1D1F] border border-[#D2D2D7]">
                v{dataset.version}
              </span>
              <span className="text-[11px] uppercase font-mono font-bold px-2 py-0.5 rounded bg-[#EBF3FC] text-[#0071E3]">
                {dataset.fileType}
              </span>
            </div>
            <p className="text-xs text-[#6E6E73] mt-1 font-mono">
              {dataset.originalFilename} · Stored safely in MongoDB + GridFS
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              to={`/agent-studio?datasetId=${dataset.id}`}
              className="btn-yellow inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-bold"
            >
              <Bot className="h-4 w-4" />
              Analyze with AI
            </Link>
            <button
              onClick={handleExport}
              className="btn-primary inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-bold cursor-pointer"
            >
              <Download className="h-4 w-4" />
              Export CSV
            </button>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#EBF3FC] border border-[#BBD6F4] text-[#0071E3] text-sm font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
        )}

        {/* KPI Cards */}
        <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="surface-card rounded-2xl p-4 flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold text-[#6E6E73]">Quality</div>
              <div className="font-display text-xl font-extrabold text-[#1D1D1F] mt-0.5 tabular-nums">
                {dataset.quality.score}
                <span className="text-[11px] text-[#86868B] font-normal">/100</span>
              </div>
            </div>
            <QualityRing score={dataset.quality.score} size={44} strokeWidth={4} />
          </div>
          <div className="surface-card rounded-2xl p-4">
            <div className="text-[11px] font-semibold text-[#6E6E73]">Rows</div>
            <div className="font-display text-2xl font-extrabold text-[#1D1D1F] mt-1 tabular-nums">
              {dataset.rowCount.toLocaleString()}
            </div>
          </div>
          <div className="surface-card rounded-2xl p-4">
            <div className="text-[11px] font-semibold text-[#6E6E73]">Columns</div>
            <div className="font-display text-2xl font-extrabold text-[#1D1D1F] mt-1 tabular-nums">
              {dataset.columnCount}
            </div>
          </div>
          <div className="surface-card rounded-2xl p-4">
            <div className="text-[11px] font-semibold text-[#6E6E73]">Missing Cells</div>
            <div className="font-display text-2xl font-extrabold text-red-600 mt-1 tabular-nums">
              {dataset.quality.totalNullCells}
              <span className="text-[11px] text-[#86868B] font-normal ml-1">({missingPct}%)</span>
            </div>
          </div>
          <div className="surface-card rounded-2xl p-4">
            <div className="text-[11px] font-semibold text-[#6E6E73]">Duplicates</div>
            <div className="font-display text-2xl font-extrabold text-amber-600 mt-1 tabular-nums">
              {dataset.quality.duplicateRows}
            </div>
          </div>
          <div className="surface-card rounded-2xl p-4">
            <div className="text-[11px] font-semibold text-[#6E6E73]">Outliers (IQR)</div>
            <div className="font-display text-2xl font-extrabold text-[#0071E3] mt-1 tabular-nums">
              {dataset.quality.totalOutliers}
            </div>
          </div>
        </section>

        {/* Segmented Pill Tabs */}
        <div className="inline-flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-white border border-[#E5E5EA] shadow-xs">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#1D1D1F] text-white shadow-xs'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#F2F2F5]'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-white' : 'text-[#86868B]'}`} />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Overview & Quality */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="surface-card rounded-2xl p-5 space-y-4">
                <h3 className="font-display text-sm font-extrabold text-[#1D1D1F]">
                  Data Quality Breakdown
                </h3>
                {[
                  { label: 'Completeness (No Nulls)', value: dataset.quality.completeness, color: 'bg-[#0071E3]' },
                  { label: 'Uniqueness (No Duplicates)', value: dataset.quality.uniqueness, color: 'bg-[#0071E3]' },
                  { label: 'Validity (Outlier Health)', value: dataset.quality.validity, color: 'bg-[#6E6E73]' },
                ].map((item) => (
                  <div key={item.label} className="space-y-1.5">
                    <div className="flex justify-between text-xs font-medium">
                      <span className="text-[#515154]">{item.label}</span>
                      <span className="font-mono font-bold text-[#1D1D1F]">{item.value}%</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[#E5E5EA] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${item.color} transition-all duration-500`}
                        style={{ width: `${Math.min(100, Math.max(0, item.value))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="surface-card rounded-2xl p-5">
                <h3 className="font-display text-sm font-extrabold text-[#1D1D1F] mb-3">
                  Detected Issues ({dataset.quality.issues.length})
                </h3>
                {dataset.quality.issues.length === 0 ? (
                  <div className="flex items-center gap-2 text-sm text-[#0071E3] bg-[#EBF3FC] border border-[#BBD6F4] rounded-xl p-4 font-medium">
                    <CheckCircle2 className="h-5 w-5 shrink-0" />
                    Dataset is spotless and ready for Agentic AI!
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                    {dataset.quality.issues.map((issue, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl bg-[#F5F5F7] border border-[#E5E5EA] p-3 flex items-start gap-2.5"
                      >
                        {issue.severity === 'high' ? (
                          <AlertCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                        ) : issue.severity === 'medium' ? (
                          <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                        ) : (
                          <Info className="h-4 w-4 text-[#0071E3] shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#1D1D1F]">{issue.message}</div>
                          <div className="text-[11px] text-[#6E6E73] mt-0.5">
                            {issue.recommendation}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div>
              <h3 className="font-display text-sm font-extrabold text-[#1D1D1F] mb-3">
                Column Profiles ({dataset.columnCount})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {dataset.columns.map((col) => (
                  <div key={col.name} className="surface-card rounded-2xl p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-[#1D1D1F] truncate">
                        {col.name}
                      </span>
                      <span
                        className={`text-[10px] uppercase font-mono font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                          typeBadgeColors[col.inferredType] || typeBadgeColors.text
                        }`}
                      >
                        {col.inferredType}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-[#F5F5F7] border border-[#E5E5EA] p-2">
                        <span className="text-[#86868B] block text-[10px] font-semibold">Nulls</span>
                        <span
                          className={`font-mono font-bold ${
                            col.nullCount > 0 ? 'text-red-600' : 'text-[#1D1D1F]'
                          }`}
                        >
                          {col.nullCount} ({col.nullPercent}%)
                        </span>
                      </div>
                      <div className="rounded-lg bg-[#F5F5F7] border border-[#E5E5EA] p-2">
                        <span className="text-[#86868B] block text-[10px] font-semibold">Unique</span>
                        <span className="text-[#1D1D1F] font-mono font-bold">{col.uniqueCount}</span>
                      </div>
                    </div>

                    {col.inferredType === 'numeric' && col.stats && (
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] font-mono pt-2 border-t border-[#E5E5EA] text-[#515154]">
                        <div>min: <span className="text-[#1D1D1F] font-semibold">{col.stats.min}</span></div>
                        <div>max: <span className="text-[#1D1D1F] font-semibold">{col.stats.max}</span></div>
                        <div>mean: <span className="text-[#0071E3] font-bold">{col.stats.mean}</span></div>
                        <div>med: <span className="text-[#1D1D1F] font-semibold">{col.stats.median}</span></div>
                        <div>std: <span className="text-[#1D1D1F] font-semibold">{col.stats.stdDev}</span></div>
                        <div>
                          out:{' '}
                          <span className={col.stats.outlierCount ? 'text-amber-600 font-bold' : 'text-[#86868B]'}>
                            {col.stats.outlierCount ?? 0}
                          </span>
                        </div>
                      </div>
                    )}

                    {col.inferredType !== 'numeric' && col.stats?.topValues && col.stats.topValues.length > 0 && (
                      <div className="pt-2 border-t border-[#E5E5EA] space-y-1">
                        {col.stats.topValues.slice(0, 3).map((tv) => (
                          <div key={tv.value} className="flex justify-between text-[11px] gap-2">
                            <span className="text-[#2C2C2E] font-medium truncate">{tv.value}</span>
                            <span className="font-mono text-[#6E6E73] shrink-0">
                              {tv.count} ({tv.percent}%)
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Data Explorer */}
        {tab === 'explorer' && (
          <div className="surface-card rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-[#E5E5EA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setPage(1);
                  setSearch(searchInput.trim());
                }}
                className="relative flex-1 max-w-sm"
              >
                <Search className="h-4 w-4 text-[#86868B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search across all columns..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F2F2F5] border border-[#D2D2D7] text-sm text-[#1D1D1F] placeholder-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#0071E3] focus:bg-white"
                />
              </form>

              <div className="text-xs text-[#6E6E73] font-mono font-semibold">
                {rowsData
                  ? `${rowsData.pagination.totalRows.toLocaleString()} matching row(s)`
                  : 'Loading...'}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F5F5F7] border-b border-[#E5E5EA]">
                    <th className="px-3 py-2.5 text-[11px] font-mono text-[#86868B] whitespace-nowrap">
                      #
                    </th>
                    {dataset.columns.map((col) => (
                      <th
                        key={col.name}
                        onClick={() => handleSort(col.name)}
                        className="px-3 py-2.5 text-xs font-bold text-[#2C2C2E] whitespace-nowrap cursor-pointer hover:text-[#0071E3] select-none"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {col.name}
                          <ArrowUpDown
                            className={`h-3 w-3 ${
                              sortBy === col.name ? 'text-[#0071E3]' : 'text-[#AEAEB2]'
                            }`}
                          />
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECECF0]">
                  {rowsLoading ? (
                    <tr>
                      <td
                        colSpan={dataset.columnCount + 1}
                        className="py-12 text-center text-sm text-[#6E6E73]"
                      >
                        <Loader2 className="h-5 w-5 animate-spin inline mr-2 text-[#0071E3]" />
                        Loading rows...
                      </td>
                    </tr>
                  ) : !rowsData || rowsData.rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={dataset.columnCount + 1}
                        className="py-12 text-center text-sm text-[#86868B]"
                      >
                        No matching rows found.
                      </td>
                    </tr>
                  ) : (
                    rowsData.rows.map((row) => (
                      <tr key={row.__rowIndex} className="hover:bg-[#F7F7FA] transition-colors">
                        <td className="px-3 py-2 text-[11px] font-mono text-[#86868B]">
                          {row.__rowIndex + 1}
                        </td>
                        {dataset.columns.map((col) => {
                          const val = row[col.name];
                          const isEmpty = val === null || val === undefined || val === '';
                          return (
                            <td
                              key={col.name}
                              className={`px-3 py-2 text-xs whitespace-nowrap max-w-[220px] truncate ${
                                isEmpty
                                  ? 'text-red-500 italic font-mono bg-red-50/40'
                                  : 'text-[#1D1D1F]'
                              }`}
                            >
                              {isEmpty ? 'null' : String(val)}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {rowsData && (
              <div className="p-3.5 border-t border-[#E5E5EA] bg-[#F5F5F7] flex items-center justify-between text-xs text-[#6E6E73]">
                <span>
                  Page <span className="text-[#1D1D1F] font-mono font-bold">{rowsData.pagination.page}</span>{' '}
                  of{' '}
                  <span className="text-[#1D1D1F] font-mono font-bold">
                    {rowsData.pagination.totalPages}
                  </span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#D2D2D7] hover:border-[#0071E3] disabled:opacity-40 text-[#1D1D1F] font-semibold cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <button
                    disabled={page >= rowsData.pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#D2D2D7] hover:border-[#0071E3] disabled:opacity-40 text-[#1D1D1F] font-semibold cursor-pointer"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Visual EDA */}
        {tab === 'visual' && (
          <div className="space-y-6">
            {/* Live Interactive 3D View of Selected Column */}
            {activeColProfile && (
              <Interactive3DBarChart
                title={`3D Distribution — ${activeColProfile.name}`}
                subtitle="Drag to rotate 360°, scroll to zoom, hover bars for values"
                data={
                  activeColProfile.inferredType === 'numeric' &&
                  activeColProfile.stats?.histogram?.length
                    ? activeColProfile.stats.histogram.map((b) => ({
                        label: b.label,
                        value: b.count,
                      }))
                    : (activeColProfile.stats?.topValues || []).slice(0, 10).map((tv) => ({
                        label: tv.value,
                        value: tv.count,
                        secondary: tv.percent,
                      }))
                }
                height={320}
              />
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="surface-card rounded-2xl p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                  <div>
                    <h3 className="font-display text-sm font-extrabold text-[#1D1D1F]">
                      Column Distribution
                    </h3>
                    <p className="text-xs text-[#6E6E73]">
                      {activeColProfile?.inferredType === 'numeric'
                        ? 'Histogram (8 bins)'
                        : 'Top values frequency'}
                    </p>
                  </div>
                  <select
                    value={selectedChartCol}
                    onChange={(e) => setSelectedChartCol(e.target.value)}
                    className="px-3 py-1.5 rounded-lg bg-[#F2F2F5] border border-[#D2D2D7] text-xs font-semibold text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                  >
                    {dataset.columns.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name} ({c.inferredType})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="h-64">
                  {activeColProfile?.inferredType === 'numeric' &&
                  activeColProfile.stats?.histogram?.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={activeColProfile.stats.histogram}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E5EA" vertical={false} />
                        <XAxis dataKey="label" tick={{ fill: '#515154', fontSize: 10 }} />
                        <YAxis tick={{ fill: '#515154', fontSize: 10 }} allowDecimals={false} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Bar dataKey="count" fill="#0071E3" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : activeColProfile?.stats?.topValues?.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={activeColProfile.stats.topValues}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E5EA" vertical={false} />
                        <XAxis dataKey="value" tick={{ fill: '#515154', fontSize: 10 }} />
                        <YAxis tick={{ fill: '#515154', fontSize: 10 }} allowDecimals={false} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Bar dataKey="count" fill="#0071E3" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center text-xs text-[#86868B]">
                      Not enough data to visualize this column.
                    </div>
                  )}
                </div>
              </div>

              <div className="surface-card rounded-2xl p-5">
                <div className="mb-4">
                  <h3 className="font-display text-sm font-extrabold text-[#1D1D1F]">
                    Missing Values by Column
                  </h3>
                  <p className="text-xs text-[#6E6E73]">Identifies gaps before AI analysis</p>
                </div>
                <div className="h-64">
                  {missingChartData.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center gap-2 text-[#0071E3] font-semibold text-sm">
                      <CheckCircle2 className="h-7 w-7" />
                      Zero missing values across all columns!
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={missingChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E5EA" vertical={false} />
                        <XAxis dataKey="column" tick={{ fill: '#515154', fontSize: 10 }} />
                        <YAxis tick={{ fill: '#515154', fontSize: 10 }} allowDecimals={false} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Bar dataKey="missing" fill="#DC2626" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <div className="mb-4">
                <h3 className="font-display text-sm font-extrabold text-[#1D1D1F]">
                  Pearson Correlation Heatmap
                </h3>
                <p className="text-xs text-[#6E6E73]">
                  Relationships between numeric columns (-1 negative to +1 positive)
                </p>
              </div>

              {dataset.correlations.labels.length < 2 ? (
                <p className="text-xs text-[#86868B] py-6 text-center">
                  Need at least 2 numeric columns to compute correlations.
                </p>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                  <div className="xl:col-span-2 overflow-x-auto">
                    <table className="border-separate border-spacing-1 text-[11px] font-mono">
                      <thead>
                        <tr>
                          <th />
                          {dataset.correlations.labels.map((label) => (
                            <th
                              key={label}
                              className="px-2 py-1 text-[#515154] font-bold max-w-[90px] truncate"
                              title={label}
                            >
                              {label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {dataset.correlations.labels.map((rowLabel, i) => (
                          <tr key={rowLabel}>
                            <td className="pr-2 text-[#515154] font-bold whitespace-nowrap">
                              {rowLabel}
                            </td>
                            {dataset.correlations.matrix[i].map((val, j) => (
                              <td
                                key={`${i}-${j}`}
                                className={`px-2.5 py-2 rounded-md text-center font-semibold ${corrCellColor(
                                  val
                                )}`}
                              >
                                {val.toFixed(2)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-[#515154] uppercase tracking-wider">
                      Strongest Pairs
                    </h4>
                    {dataset.correlations.topPairs.slice(0, 6).map((pair) => (
                      <div
                        key={`${pair.colA}-${pair.colB}`}
                        className="rounded-xl bg-[#F5F5F7] border border-[#E5E5EA] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="text-[#1D1D1F] font-medium truncate">
                          {pair.colA} ↔ {pair.colB}
                        </span>
                        <span
                          className={`font-mono font-bold shrink-0 ${
                            pair.value >= 0 ? 'text-[#0071E3]' : 'text-red-600'
                          }`}
                        >
                          {pair.value > 0 ? `+${pair.value.toFixed(2)}` : pair.value.toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 4: Clean & History */}
        {tab === 'clean' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="surface-card rounded-2xl p-5 space-y-4">
              <div>
                <h3 className="font-display text-sm font-extrabold text-[#1D1D1F]">
                  One-Click Cleaning Actions
                </h3>
                <p className="text-xs text-[#6E6E73] mt-0.5">
                  Every operation bumps dataset version and re-runs full EDA profiling.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#515154] mb-1.5">
                  Target Column (optional)
                </label>
                <select
                  value={cleanColumn}
                  onChange={(e) => setCleanColumn(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F2F2F5] border border-[#D2D2D7] text-sm font-medium text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                >
                  <option value="">All eligible columns</option>
                  {dataset.columns.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name} ({c.inferredType} · {c.nullCount} nulls)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  { action: 'drop_duplicates', label: 'Drop Duplicates', desc: 'Remove exact duplicate rows' },
                  { action: 'trim_strings', label: 'Trim Whitespace', desc: 'Clean extra spaces in text' },
                  { action: 'fill_nulls_median', label: 'Fill Nulls (Median)', desc: 'Best for skewed numbers' },
                  { action: 'fill_nulls_mean', label: 'Fill Nulls (Mean)', desc: 'Impute numeric average' },
                  { action: 'fill_nulls_mode', label: 'Fill Nulls (Mode)', desc: 'Most frequent value' },
                  { action: 'drop_null_rows', label: 'Drop Null Rows', desc: 'Delete incomplete rows' },
                ].map((btn) => (
                  <button
                    key={btn.action}
                    onClick={() => handleClean(btn.action)}
                    disabled={cleaning !== null}
                    className="text-left rounded-xl bg-[#F5F5F7] hover:bg-[#F0F1F5] border border-[#E5E5EA] hover:border-[#D2D2D7] p-3 transition cursor-pointer disabled:opacity-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#1D1D1F]">{btn.label}</span>
                      {cleaning === btn.action && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0071E3]" />
                      )}
                    </div>
                    <div className="text-[11px] text-[#6E6E73] mt-0.5">{btn.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#0071E3]" />
                <h3 className="font-display text-sm font-extrabold text-[#1D1D1F]">
                  Version &amp; Cleaning Audit Log
                </h3>
              </div>

              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {[...dataset.cleaningLog].reverse().map((entry, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-[#F5F5F7] border border-[#E5E5EA] p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-bold text-[#0071E3]">
                        {entry.action}
                        {entry.column ? ` (${entry.column})` : ''}
                      </span>
                      <span className="text-[10px] font-mono text-[#86868B]">
                        {new Date(entry.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-xs text-[#2C2C2E]">{entry.note}</p>
                    <p className="text-[11px] text-[#86868B] font-mono">
                      affected rows/cells: {entry.affectedRows}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
