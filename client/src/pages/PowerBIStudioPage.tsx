import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Filter,
  Loader2,
  Network,
  Plus,
  Save,
  Sigma,
  Table2,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DashboardLayout } from '../components/DashboardLayout';
import { Interactive3DBarChart } from '../components/Interactive3DChart';
import { ModelViewCanvas } from '../components/ModelViewCanvas';
import { api, extractApiError } from '../lib/api';
import {
  aggregateRows,
  applyCalculatedColumns,
  evaluateDaxMeasureClient,
  formatMeasureValue,
} from '../lib/dax';
import type { ApiResponse } from '../types/auth';
import type { DatasetDetail, DatasetRowsResponse, DatasetSummary } from '../types/dataset';
import type {
  AggType,
  CalculatedColumn,
  DataModel,
  DaxMeasure,
  ReportPageConfig,
  VisualConfig,
  VisualType,
} from '../types/powerbi';

type StudioView = 'report' | 'data' | 'model';

const PIE_COLORS = ['#0071E3', '#1D1D1F', '#6E6E73', '#AEAEB2', '#5AC8FA', '#8E8E93'];
const tooltipStyle = {
  backgroundColor: 'rgba(255,255,255,0.96)',
  borderColor: '#D2D2D7',
  borderRadius: 10,
  fontSize: 12,
  color: '#1D1D1F',
  boxShadow: '0 8px 24px rgba(0,0,0,0.08)',
};

const VISUAL_TYPES: Array<{ type: VisualType; label: string }> = [
  { type: 'kpi', label: 'KPI Card' },
  { type: 'column', label: 'Column' },
  { type: 'bar', label: 'Bar' },
  { type: 'area', label: 'Area' },
  { type: 'line', label: 'Line' },
  { type: 'pie', label: 'Donut' },
  { type: 'scatter', label: 'Scatter' },
  { type: 'table', label: 'Matrix' },
  { type: 'bar3d', label: '3D Towers' },
];

export function PowerBIStudioPage() {
  const [view, setView] = useState<StudioView>('report');
  const [model, setModel] = useState<DataModel | null>(null);
  const [datasetsMap, setDatasetsMap] = useState<Record<string, DatasetDetail>>({});
  const [rowsMap, setRowsMap] = useState<Record<string, Array<Record<string, unknown>>>>({});

  const [activePageId, setActivePageId] = useState('');
  const [selectedVisualId, setSelectedVisualId] = useState<string | null>(null);
  const [activeDataTableId, setActiveDataTableId] = useState('');

  // Power BI Live Slicers + Click-to-Cross-Filter
  const [slicerFilters, setSlicerFilters] = useState<Record<string, string>>({});
  const [crossFilter, setCrossFilter] = useState<{ field: string; value: string } | null>(null);

  // Formula bar state (DAX Measures & Calculated Columns)
  const [formulaMode, setFormulaMode] = useState<'none' | 'measure' | 'calc'>('none');
  const [formulaTableId, setFormulaTableId] = useState('');
  const [formulaName, setFormulaName] = useState('');
  const [formulaExpr, setFormulaExpr] = useState('');
  const [formulaFormat, setFormulaFormat] = useState<'number' | 'currency' | 'percent'>('currency');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [autoDetecting, setAutoDetecting] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const loadStudio = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [mRes, listRes] = await Promise.all([
        api.get<ApiResponse<{ model: DataModel }>>('/models'),
        api.get<ApiResponse<{ datasets: DatasetSummary[] }>>('/datasets'),
      ]);
      const loadedModel = mRes.data.data.model;
      const dsSummaries = listRes.data.data.datasets;

      // Load full profiles & rows for all user tables (up to 6 tables for snappy load)
      const activeDs = dsSummaries.slice(0, 6);
      const dMap: Record<string, DatasetDetail> = {};
      const rMap: Record<string, Array<Record<string, unknown>>> = {};

      await Promise.all(
        activeDs.map(async (ds) => {
          const [detRes, rowRes] = await Promise.all([
            api.get<ApiResponse<{ dataset: DatasetDetail }>>(`/datasets/${ds.id}`),
            api.get<ApiResponse<DatasetRowsResponse>>(`/datasets/${ds.id}/rows`, {
              params: { page: 1, limit: 200 },
            }),
          ]);
          dMap[ds.id] = detRes.data.data.dataset;
          rMap[ds.id] = rowRes.data.data.rows;
        })
      );

      setModel(loadedModel);
      setDatasetsMap(dMap);
      setRowsMap(rMap);
      setActivePageId(loadedModel.pages[0]?.id || '');
      const firstTableId = activeDs[0]?.id || '';
      setActiveDataTableId(firstTableId);
      setFormulaTableId(firstTableId);
      setDirty(false);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStudio();
  }, [loadStudio]);

  const updateModel = (next: DataModel) => {
    setModel(next);
    setDirty(true);
  };

  const handleSave = async () => {
    if (!model) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const { data } = await api.put<ApiResponse<{ model: DataModel }>>(
        `/models/${model.id}`,
        {
          name: model.name,
          tables: model.tables,
          relationships: model.relationships,
          measures: model.measures,
          calculatedColumns: model.calculatedColumns,
          pages: model.pages,
        }
      );
      setModel(data.data.model);
      setDirty(false);
      setNotice('Model, relationships, DAX & report layout saved to MongoDB Atlas.');
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  const handleAutoDetectRelationships = async () => {
    if (!model) return;
    setAutoDetecting(true);
    setError(null);
    setNotice(null);
    try {
      const { data } = await api.post<
        ApiResponse<{ model: DataModel; addedCount: number }>
      >(`/models/${model.id}/auto-relationships`);
      setModel(data.data.model);
      setNotice(data.message || `Detected ${data.data.addedCount} relationship(s).`);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setAutoDetecting(false);
    }
  };

  // Enrich rows with calculated columns per table
  const enrichedRowsMap = useMemo(() => {
    if (!model) return rowsMap;
    const out: Record<string, Array<Record<string, unknown>>> = {};
    for (const [dsId, rows] of Object.entries(rowsMap)) {
      const calcs = model.calculatedColumns.filter((c) => c.tableId === dsId);
      out[dsId] = applyCalculatedColumns(rows, calcs);
    }
    return out;
  }, [model, rowsMap]);

  const activePage: ReportPageConfig | undefined = model?.pages.find(
    (p) => p.id === activePageId
  ) || model?.pages[0];

  const selectedVisual: VisualConfig | undefined = activePage?.visuals.find(
    (v) => v.id === selectedVisualId
  );

  const primaryTableId =
    selectedVisual?.tableId || activePage?.visuals[0]?.tableId || activeDataTableId;
  const primaryDs = datasetsMap[primaryTableId];

  const getFilteredRows = (tableId: string) => {
    const base = enrichedRowsMap[tableId] || [];
    return base.filter((row) => {
      for (const [field, val] of Object.entries(slicerFilters)) {
        if (val && field in row && String(row[field] ?? '') !== val) return false;
      }
      if (crossFilter && crossFilter.field in row) {
        if (String(row[crossFilter.field] ?? '') !== crossFilter.value) return false;
      }
      return true;
    });
  };

  const liveFormulaPreview = useMemo(() => {
    if (formulaMode !== 'measure' || !formulaExpr.trim()) return null;
    const rows = enrichedRowsMap[formulaTableId] || [];
    return evaluateDaxMeasureClient(formulaExpr, rows);
  }, [formulaMode, formulaExpr, formulaTableId, enrichedRowsMap]);

  const handleCommitFormula = () => {
    if (!model || !formulaName.trim() || !formulaExpr.trim() || !formulaTableId) return;
    if (formulaMode === 'measure') {
      const m: DaxMeasure = {
        id: crypto.randomUUID(),
        name: formulaName.trim(),
        tableId: formulaTableId,
        expression: formulaExpr.trim(),
        format: formulaFormat,
      };
      updateModel({ ...model, measures: [...model.measures, m] });
      setNotice(`Added DAX Measure "${m.name}". Click Save Model to persist.`);
    } else if (formulaMode === 'calc') {
      const c: CalculatedColumn = {
        id: crypto.randomUUID(),
        name: formulaName.trim(),
        tableId: formulaTableId,
        expression: formulaExpr.trim(),
      };
      updateModel({ ...model, calculatedColumns: [...model.calculatedColumns, c] });
      setNotice(`Added Calculated Column "${c.name}". Click Save Model to persist.`);
    }
    setFormulaMode('none');
    setFormulaName('');
    setFormulaExpr('');
  };

  const updateVisual = (visualId: string, patch: Partial<VisualConfig>) => {
    if (!model || !activePage) return;
    updateModel({
      ...model,
      pages: model.pages.map((p) =>
        p.id !== activePage.id
          ? p
          : {
              ...p,
              visuals: p.visuals.map((v) => (v.id === visualId ? { ...v, ...patch } : v)),
            }
      ),
    });
  };

  const addVisual = (type: VisualType) => {
    if (!model || !activePage || !primaryDs) return;
    const numCol = primaryDs.columns.find((c) => c.inferredType === 'numeric');
    const catCol = primaryDs.columns.find((c) => c.inferredType === 'categorical');
    const newVis: VisualConfig = {
      id: crypto.randomUUID(),
      type,
      title: `${type.toUpperCase()} — ${numCol?.name || 'Count'}`,
      tableId: primaryDs.id,
      xField: type === 'kpi' ? '' : catCol?.name || '',
      yField: numCol?.name || '',
      agg: numCol ? 'sum' : 'count',
      span: type === 'kpi' ? 1 : type === 'bar3d' ? 2 : 1,
    };
    updateModel({
      ...model,
      pages: model.pages.map((p) =>
        p.id === activePage.id ? { ...p, visuals: [...p.visuals, newVis] } : p
      ),
    });
    setSelectedVisualId(newVis.id);
    setView('report');
  };

  const deleteVisual = (visualId: string) => {
    if (!model || !activePage) return;
    updateModel({
      ...model,
      pages: model.pages.map((p) =>
        p.id === activePage.id
          ? { ...p, visuals: p.visuals.filter((v) => v.id !== visualId) }
          : p
      ),
    });
    if (selectedVisualId === visualId) setSelectedVisualId(null);
  };

  const addPage = () => {
    if (!model) return;
    const p: ReportPageConfig = {
      id: crypto.randomUUID(),
      name: `Page ${model.pages.length + 1}`,
      slicers: [],
      visuals: [],
    };
    updateModel({ ...model, pages: [...model.pages, p] });
    setActivePageId(p.id);
    setSelectedVisualId(null);
  };

  const runPowerQueryStep = async (action: string) => {
    if (!activeDataTableId) return;
    setCleaning(true);
    setError(null);
    setNotice(null);
    try {
      const { data } = await api.post<
        ApiResponse<{ dataset: DatasetDetail; summary: { note: string } }>
      >(`/datasets/${activeDataTableId}/clean`, { action });
      const rowRes = await api.get<ApiResponse<DatasetRowsResponse>>(
        `/datasets/${activeDataTableId}/rows`,
        { params: { page: 1, limit: 200 } }
      );
      setDatasetsMap((prev) => ({ ...prev, [activeDataTableId]: data.data.dataset }));
      setRowsMap((prev) => ({ ...prev, [activeDataTableId]: rowRes.data.data.rows }));
      setNotice(`Power Query step applied: ${data.data.summary.note}`);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setCleaning(false);
    }
  };

  const groupRowsForVisual = (vis: VisualConfig, rows: Array<Record<string, unknown>>) => {
    if (!vis.xField) return [];
    const groups = new Map<string, Array<Record<string, unknown>>>();
    for (const r of rows) {
      const rawKey = r[vis.xField];
      const key =
        rawKey === null || rawKey === undefined || rawKey === ''
          ? '(Blank)'
          : /^\d{4}-\d{2}-\d{2}/.test(String(rawKey))
            ? String(rawKey).slice(0, 7)
            : String(rawKey);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(r);
    }
    const measure = vis.measureId
      ? model?.measures.find((m) => m.id === vis.measureId)
      : null;

    const list = [...groups.entries()].map(([name, grpRows]) => ({
      name,
      value: measure
        ? evaluateDaxMeasureClient(measure.expression, grpRows).value
        : aggregateRows(grpRows, vis.yField, vis.agg),
      count: grpRows.length,
    }));

    if (vis.type === 'line' || vis.type === 'area') {
      list.sort((a, b) => a.name.localeCompare(b.name));
      return list.slice(0, 24);
    }
    list.sort((a, b) => b.value - a.value);
    return list.slice(0, 12);
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="py-24 flex items-center justify-center gap-3 text-[#6E6E73]">
          <Loader2 className="h-6 w-6 animate-spin text-[#0071E3]" />
          Loading Power BI Studio...
        </div>
      </DashboardLayout>
    );
  }

  if (!model || Object.keys(datasetsMap).length === 0) {
    return (
      <DashboardLayout>
        <div className="surface-card rounded-3xl p-10 text-center max-w-xl mx-auto mt-10 space-y-4">
          <div className="h-14 w-14 rounded-2xl bg-[#1D1D1F] flex items-center justify-center mx-auto">
            <Network className="h-7 w-7 text-white" />
          </div>
          <h2 className="font-display text-2xl font-semibold text-[#1D1D1F]">
            Power BI Studio Needs Data
          </h2>
          <p className="text-sm text-[#6E6E73]">
            Upload one or more CSV/Excel datasets to build Star-Schema relationships, DAX measures,
            and interactive cross-filtered reports.
          </p>
          <Link
            to="/datasets"
            className="btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold"
          >
            Upload Datasets
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  const activeDataDs = datasetsMap[activeDataTableId];
  const activeDataRows = enrichedRowsMap[activeDataTableId] || [];
  const activeCalcCols = model.calculatedColumns.filter((c) => c.tableId === activeDataTableId);

  return (
    <DashboardLayout>
      <div className="space-y-3">
        {/* Power BI Top Ribbon */}
        <div className="surface-card rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-sm font-semibold text-[#1D1D1F] mr-1">
              {model.name}
            </span>
            <button
              onClick={() => {
                setFormulaMode(formulaMode === 'measure' ? 'none' : 'measure');
                setFormulaExpr('DIVIDE(SUM(profit), SUM(revenue)) * 100');
                setFormulaName('Margin %');
              }}
              className="btn-yellow inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            >
              <Sigma className="h-3.5 w-3.5 text-[#0071E3]" />
              New Measure
            </button>
            <button
              onClick={() => {
                setFormulaMode(formulaMode === 'calc' ? 'none' : 'calc');
                setFormulaExpr('[revenue] - [profit]');
                setFormulaName('cost_est');
              }}
              className="btn-yellow inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            >
              <span className="font-mono text-[#0071E3] font-bold">fx</span>
              New Column
            </button>
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  addVisual(e.target.value as VisualType);
                  e.target.value = '';
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-[#F5F5F7] border border-[#D2D2D7] text-xs font-semibold text-[#1D1D1F] cursor-pointer"
            >
              <option value="">+ Add Visual</option>
              {VISUAL_TYPES.map((vt) => (
                <option key={vt.type} value={vt.type}>
                  {vt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            {(crossFilter || Object.values(slicerFilters).some(Boolean)) && (
              <button
                onClick={() => {
                  setCrossFilter(null);
                  setSlicerFilters({});
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EBF3FC] text-[#0071E3] border border-[#BBD6F4] text-[11px] font-semibold cursor-pointer"
              >
                <Filter className="h-3 w-3" />
                Clear Filters {crossFilter ? `(${crossFilter.field}=${crossFilter.value})` : ''}
                <X className="h-3 w-3" />
              </button>
            )}
            <button
              onClick={handleSave}
              disabled={saving}
              className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              {dirty ? 'Save Changes *' : 'Saved'}
            </button>
          </div>
        </div>

        {/* DAX / Calculated Column Formula Bar */}
        {formulaMode !== 'none' && (
          <div className="surface-card rounded-2xl p-3 flex flex-wrap items-center gap-2 border border-[#0071E3]/40">
            <span className="text-xs font-mono font-bold text-[#0071E3] px-2">
              {formulaMode === 'measure' ? 'Σ DAX' : 'fx COL'}
            </span>
            <select
              value={formulaTableId}
              onChange={(e) => setFormulaTableId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-[#F5F5F7] border border-[#D2D2D7] text-xs"
            >
              {Object.values(datasetsMap).map((ds) => (
                <option key={ds.id} value={ds.id}>
                  {ds.name}
                </option>
              ))}
            </select>
            <input
              value={formulaName}
              onChange={(e) => setFormulaName(e.target.value)}
              placeholder={formulaMode === 'measure' ? 'Measure Name' : 'column_name'}
              className="w-36 px-2.5 py-1.5 rounded-lg bg-[#F5F5F7] border border-[#D2D2D7] text-xs font-semibold"
            />
            <span className="font-mono text-[#6E6E73]">=</span>
            <input
              value={formulaExpr}
              onChange={(e) => setFormulaExpr(e.target.value)}
              placeholder={
                formulaMode === 'measure'
                  ? 'DIVIDE(SUM(profit), SUM(revenue)) * 100'
                  : '[revenue] - [profit]'
              }
              className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-white border border-[#D2D2D7] text-xs font-mono"
            />
            {formulaMode === 'measure' && (
              <select
                value={formulaFormat}
                onChange={(e) => setFormulaFormat(e.target.value as 'number' | 'currency' | 'percent')}
                className="px-2 py-1.5 rounded-lg bg-[#F5F5F7] border border-[#D2D2D7] text-xs"
              >
                <option value="currency">₹ Currency</option>
                <option value="percent">% Percent</option>
                <option value="number">Number</option>
              </select>
            )}
            {liveFormulaPreview && (
              <span
                className={`text-xs font-mono font-semibold px-2 py-1 rounded-lg ${
                  liveFormulaPreview.error
                    ? 'bg-[#FDECEC] text-[#D93025]'
                    : 'bg-[#EBF3FC] text-[#0071E3]'
                }`}
              >
                {liveFormulaPreview.error
                  ? 'Invalid'
                  : `= ${formatMeasureValue(liveFormulaPreview.value, formulaFormat)}`}
              </span>
            )}
            <button
              onClick={handleCommitFormula}
              className="btn-primary px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Apply
            </button>
            <button
              onClick={() => setFormulaMode('none')}
              className="p-1 text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-[#FDECEC] border border-[#F5C6C4] text-[#B3261E] text-xs">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}
        {notice && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-[#EBF3FC] border border-[#BBD6F4] text-[#005BB5] text-xs font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {notice}
          </div>
        )}

        {/* Main Power BI Desktop Shell: Left Rail + Workspace */}
        <div className="flex gap-3 items-start">
          {/* Left View Switcher Rail */}
          <div className="surface-card rounded-2xl p-1.5 flex flex-col gap-1.5 shrink-0 sticky top-[84px]">
            {[
              { id: 'report' as const, label: 'Report', icon: BarChart3 },
              { id: 'data' as const, label: 'Data', icon: Table2 },
              { id: 'model' as const, label: 'Model', icon: Network },
            ].map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setView(item.id)}
                  title={`${item.label} View`}
                  className={`flex flex-col items-center justify-center w-14 h-14 rounded-xl text-[10px] font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-[#1D1D1F] text-white shadow-sm'
                      : 'text-[#6E6E73] hover:bg-[#F2F2F5] hover:text-[#1D1D1F]'
                  }`}
                >
                  <Icon className="h-4.5 w-4.5 mb-1" />
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Center Workspace */}
          <div className="flex-1 min-w-0 space-y-3">
            {/* VIEW 1: MODEL VIEW (Star-Schema ER Canvas) */}
            {view === 'model' && (
              <ModelViewCanvas
                model={model}
                datasetsMap={datasetsMap}
                onUpdateModel={updateModel}
                onAutoDetect={handleAutoDetectRelationships}
                autoDetecting={autoDetecting}
              />
            )}

            {/* VIEW 2: DATA VIEW + POWER QUERY APPLIED STEPS */}
            {view === 'data' && activeDataDs && (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
                <div className="xl:col-span-9 surface-card rounded-2xl overflow-hidden">
                  <div className="p-3 border-b border-[#E5E5EA] flex flex-wrap items-center justify-between gap-2">
                    <select
                      value={activeDataTableId}
                      onChange={(e) => setActiveDataTableId(e.target.value)}
                      className="px-3 py-1.5 rounded-lg bg-[#F5F5F7] border border-[#D2D2D7] text-xs font-semibold"
                    >
                      {Object.values(datasetsMap).map((ds) => (
                        <option key={ds.id} value={ds.id}>
                          {ds.name} ({ds.rowCount} rows · v{ds.version})
                        </option>
                      ))}
                    </select>
                    <span className="text-[11px] font-mono text-[#6E6E73]">
                      Showing {Math.min(100, activeDataRows.length)} rows · {activeCalcCols.length}{' '}
                      calculated col(s)
                    </span>
                  </div>
                  <div className="overflow-auto max-h-[520px]">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-[#F5F5F7] sticky top-0 border-b border-[#E5E5EA]">
                        <tr>
                          {activeDataDs.columns.map((c) => (
                            <th key={c.name} className="px-3 py-2 font-semibold whitespace-nowrap">
                              {c.name}
                            </th>
                          ))}
                          {activeCalcCols.map((c) => (
                            <th
                              key={c.id}
                              className="px-3 py-2 font-semibold text-[#0071E3] bg-[#EBF3FC] whitespace-nowrap"
                            >
                              fx {c.name}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ECECF0]">
                        {activeDataRows.slice(0, 100).map((row, i) => (
                          <tr key={i} className="hover:bg-[#F7F7FA]">
                            {activeDataDs.columns.map((c) => (
                              <td key={c.name} className="px-3 py-1.5 whitespace-nowrap">
                                {row[c.name] === null || row[c.name] === undefined
                                  ? 'null'
                                  : String(row[c.name])}
                              </td>
                            ))}
                            {activeCalcCols.map((c) => (
                              <td
                                key={c.id}
                                className="px-3 py-1.5 font-mono font-semibold text-[#0071E3] bg-[#EBF3FC]/40 whitespace-nowrap"
                              >
                                {row[c.name] === null || row[c.name] === undefined
                                  ? '—'
                                  : String(row[c.name])}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Power Query Applied Steps Pane */}
                <div className="xl:col-span-3 surface-card rounded-2xl p-4 space-y-4">
                  <div className="flex items-center gap-2">
                    <Wand2 className="h-4 w-4 text-[#0071E3]" />
                    <h3 className="font-display text-sm font-semibold text-[#1D1D1F]">
                      Power Query Steps
                    </h3>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[10.5px] font-semibold uppercase text-[#86868B]">
                      Quick Transforms
                    </p>
                    {[
                      { action: 'trim_strings', label: 'Trim Whitespace' },
                      { action: 'drop_duplicates', label: 'Remove Duplicates' },
                      { action: 'fill_nulls_median', label: 'Replace Nulls (Median)' },
                      { action: 'drop_null_rows', label: 'Remove Empty Rows' },
                    ].map((t) => (
                      <button
                        key={t.action}
                        disabled={cleaning}
                        onClick={() => runPowerQueryStep(t.action)}
                        className="w-full text-left px-3 py-2 rounded-xl bg-[#F5F5F7] hover:bg-[#EBF3FC] border border-[#E5E5EA] text-xs font-medium text-[#1D1D1F] cursor-pointer transition disabled:opacity-50"
                      >
                        + {t.label}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-[#E5E5EA]">
                    <p className="text-[10.5px] font-semibold uppercase text-[#86868B]">
                      Applied Steps ({activeDataDs.cleaningLog.length})
                    </p>
                    <div className="space-y-1 max-h-56 overflow-y-auto">
                      {activeDataDs.cleaningLog.map((st, idx) => (
                        <div
                          key={idx}
                          className="text-[11px] px-2.5 py-1.5 rounded-lg bg-white border border-[#E5E5EA] font-mono text-[#1D1D1F]"
                        >
                          {idx + 1}. {st.action}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* VIEW 3: REPORT VIEW (Interactive Canvas + Cross-Filtering + Slicers + Right Panes) */}
            {view === 'report' && activePage && (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-start">
                {/* Report Canvas */}
                <div className="xl:col-span-9 space-y-3">
                  {/* Live Slicers Row */}
                  {activePage.slicers.length > 0 && primaryDs && (
                    <div className="surface-card rounded-2xl px-4 py-3 flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase text-[#6E6E73]">
                        <Filter className="h-3.5 w-3.5 text-[#0071E3]" />
                        Slicers
                      </span>
                      {activePage.slicers.map((field) => {
                        const rows = enrichedRowsMap[primaryDs.id] || [];
                        const vals = [...new Set(rows.map((r) => String(r[field] ?? '')).filter(Boolean))].sort();
                        return (
                          <select
                            key={field}
                            value={slicerFilters[field] || ''}
                            onChange={(e) =>
                              setSlicerFilters((prev) => ({ ...prev, [field]: e.target.value }))
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#F5F5F7] border border-[#D2D2D7] text-xs font-medium text-[#1D1D1F]"
                          >
                            <option value="">All {field}</option>
                            {vals.slice(0, 30).map((v) => (
                              <option key={v} value={v}>
                                {v}
                              </option>
                            ))}
                          </select>
                        );
                      })}
                    </div>
                  )}

                  {/* Multi-Visual Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {activePage.visuals.map((vis) => {
                      const rows = getFilteredRows(vis.tableId);
                      const isSel = selectedVisualId === vis.id;
                      const spanCls =
                        vis.span === 3
                          ? 'md:col-span-3'
                          : vis.span === 2
                            ? 'md:col-span-2'
                            : 'md:col-span-1';

                      const linkedMeasure = vis.measureId
                        ? model.measures.find((m) => m.id === vis.measureId)
                        : null;
                      const kpiVal = linkedMeasure
                        ? evaluateDaxMeasureClient(linkedMeasure.expression, rows).value
                        : aggregateRows(rows, vis.yField, vis.agg);
                      const grouped = vis.type === 'kpi' ? [] : groupRowsForVisual(vis, rows);

                      return (
                        <div
                          key={vis.id}
                          onClick={() => setSelectedVisualId(vis.id)}
                          className={`${spanCls} surface-card rounded-2xl p-4 cursor-pointer transition-all relative ${
                            isSel ? 'ring-2 ring-[#0071E3] border-[#0071E3]' : 'hover:border-[#AEAEB2]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <h4 className="font-display text-xs font-semibold text-[#1D1D1F] truncate">
                              {vis.title}
                            </h4>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteVisual(vis.id);
                              }}
                              className="text-[#AEAEB2] hover:text-[#D93025] cursor-pointer"
                              title="Remove visual"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          {vis.type === 'kpi' && (
                            <div className="py-3">
                              <div className="font-display text-3xl font-semibold text-[#1D1D1F] tabular-nums">
                                {formatMeasureValue(
                                  kpiVal,
                                  linkedMeasure?.format ||
                                    (/revenue|profit|sales|price|amount/i.test(vis.yField)
                                      ? 'currency'
                                      : 'number')
                                )}
                              </div>
                              <div className="text-[10.5px] font-mono text-[#86868B] mt-1">
                                {linkedMeasure ? `Σ ${linkedMeasure.expression}` : `${vis.agg.toUpperCase()}(${vis.yField})`} · {rows.length} rows
                              </div>
                            </div>
                          )}

                          {vis.type === 'bar3d' && (
                            <Interactive3DBarChart
                              title=""
                              data={grouped.map((g) => ({ label: g.name, value: g.value }))}
                              height={260}
                            />
                          )}

                          {(vis.type === 'column' || vis.type === 'bar') && (
                            <div className="h-52">
                              <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                  data={grouped}
                                  layout={vis.type === 'bar' ? 'vertical' : 'horizontal'}
                                >
                                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E5EA" />
                                  {vis.type === 'bar' ? (
                                    <>
                                      <XAxis type="number" tick={{ fontSize: 10, fill: '#6E6E73' }} />
                                      <YAxis dataKey="name" type="category" width={72} tick={{ fontSize: 10, fill: '#6E6E73' }} />
                                    </>
                                  ) : (
                                    <>
                                      <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#6E6E73' }} />
                                      <YAxis tick={{ fontSize: 10, fill: '#6E6E73' }} />
                                    </>
                                  )}
                                  <Tooltip contentStyle={tooltipStyle} />
                                  <Bar
                                    dataKey="value"
                                    radius={[5, 5, 2, 2]}
                                    onClick={(entry) => {
                                      if (!vis.xField || !entry?.name) return;
                                      const val = String(entry.name);
                                      setCrossFilter((prev) =>
                                        prev && prev.field === vis.xField && prev.value === val
                                          ? null
                                          : { field: vis.xField, value: val }
                                      );
                                    }}
                                  >
                                    {grouped.map((g, idx) => (
                                      <Cell
                                        key={idx}
                                        fill={
                                          crossFilter?.field === vis.xField &&
                                          crossFilter.value === g.name
                                            ? '#0071E3'
                                            : idx === 0
                                              ? '#0071E3'
                                              : '#8E8E93'
                                        }
                                        className="cursor-pointer"
                                      />
                                    ))}
                                  </Bar>
                                </BarChart>
                              </ResponsiveContainer>
                            </div>
                          )}

                          {(vis.type === 'area' || vis.type === 'line') && (
                            <div className="h-52">
                              <ResponsiveContainer width="100%" height="100%">
                                {vis.type === 'area' ? (
                                  <AreaChart data={grouped}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E5EA" />
                                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#6E6E73' }} />
                                    <YAxis tick={{ fontSize: 10, fill: '#6E6E73' }} />
                                    <Tooltip contentStyle={tooltipStyle} />
                                    <Area
                                      type="monotone"
                                      dataKey="value"
                                      stroke="#0071E3"
                                      fill="#0071E3"
                                      fillOpacity={0.14}
                                      strokeWidth={2}
                                    />
                                  </AreaChart>
                                ) : (
                                  <LineChart data={grouped}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E5EA" />
                                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#6E6E73' }} />
                                    <YAxis tick={{ fontSize: 10, fill: '#6E6E73' }} />
                                    <Tooltip contentStyle={tooltipStyle} />
                                    <Line type="monotone" dataKey="value" stroke="#0071E3" strokeWidth={2} />
                                  </LineChart>
                                )}
                              </ResponsiveContainer>
                            </div>
                          )}

                          {vis.type === 'pie' && (
                            <div className="h-52">
                              <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                  <Pie
                                    data={grouped.slice(0, 6)}
                                    dataKey="value"
                                    nameKey="name"
                                    innerRadius={38}
                                    outerRadius={68}
                                    paddingAngle={2}
                                    onClick={(entry) => {
                                      if (!vis.xField || !entry?.name) return;
                                      const val = String(entry.name);
                                      setCrossFilter((prev) =>
                                        prev && prev.field === vis.xField && prev.value === val
                                          ? null
                                          : { field: vis.xField, value: val }
                                      );
                                    }}
                                  >
                                    {grouped.slice(0, 6).map((_, idx) => (
                                      <Cell
                                        key={idx}
                                        fill={PIE_COLORS[idx % PIE_COLORS.length]}
                                        className="cursor-pointer"
                                      />
                                    ))}
                                  </Pie>
                                  <Tooltip contentStyle={tooltipStyle} />
                                </PieChart>
                              </ResponsiveContainer>
                            </div>
                          )}

                          {vis.type === 'scatter' && (
                            <div className="h-52">
                              <ResponsiveContainer width="100%" height="100%">
                                <ScatterChart>
                                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E5EA" />
                                  <XAxis dataKey="count" name="Rows" type="number" tick={{ fontSize: 10 }} />
                                  <YAxis dataKey="value" name={vis.yField} type="number" tick={{ fontSize: 10 }} />
                                  <Tooltip contentStyle={tooltipStyle} />
                                  <Scatter data={grouped} fill="#0071E3" />
                                </ScatterChart>
                              </ResponsiveContainer>
                            </div>
                          )}

                          {vis.type === 'table' && (
                            <div className="max-h-52 overflow-auto text-xs">
                              <table className="w-full text-left">
                                <thead className="border-b border-[#E5E5EA] text-[#6E6E73]">
                                  <tr>
                                    <th className="py-1.5 font-semibold">{vis.xField}</th>
                                    <th className="py-1.5 text-right font-semibold">{vis.yField}</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#ECECF0]">
                                  {grouped.map((g) => (
                                    <tr
                                      key={g.name}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setCrossFilter((prev) =>
                                          prev && prev.field === vis.xField && prev.value === g.name
                                            ? null
                                            : { field: vis.xField, value: g.name }
                                        );
                                      }}
                                      className={`cursor-pointer hover:bg-[#EBF3FC] ${
                                        crossFilter?.field === vis.xField &&
                                        crossFilter.value === g.name
                                          ? 'bg-[#EBF3FC] font-semibold'
                                          : ''
                                      }`}
                                    >
                                      <td className="py-1.5">{g.name}</td>
                                      <td className="py-1.5 text-right font-mono">
                                        {g.value.toLocaleString()}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Bottom Page Tabs (Power BI style) */}
                  <div className="flex items-center gap-1.5 pt-1 overflow-x-auto">
                    {model.pages.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => {
                          setActivePageId(p.id);
                          setSelectedVisualId(null);
                        }}
                        className={`px-3.5 py-1.5 rounded-t-xl text-xs font-semibold border border-b-0 transition cursor-pointer whitespace-nowrap ${
                          p.id === activePage.id
                            ? 'bg-white text-[#1D1D1F] border-[#D2D2D7] shadow-xs'
                            : 'bg-[#E8E8ED] text-[#6E6E73] border-transparent hover:text-[#1D1D1F]'
                        }`}
                      >
                        {p.name}
                      </button>
                    ))}
                    <button
                      onClick={addPage}
                      className="px-2.5 py-1.5 rounded-t-xl bg-[#EBF3FC] text-[#0071E3] text-xs font-bold cursor-pointer hover:bg-[#D8E9FA]"
                      title="Add Report Page"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Right Pane: Visualizations + Fields Inspector */}
                <div className="xl:col-span-3 space-y-3">
                  <div className="surface-card rounded-2xl p-4 space-y-3">
                    <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-[#6E6E73]">
                      Visualizations
                    </h3>
                    {!selectedVisual ? (
                      <p className="text-xs text-[#86868B]">
                        Click any visual on the canvas to change chart type, axes, aggregation, or
                        assign a DAX measure.
                      </p>
                    ) : (
                      <div className="space-y-2.5 text-xs">
                        <div>
                          <label className="text-[10.5px] font-semibold text-[#6E6E73]">Title</label>
                          <input
                            value={selectedVisual.title}
                            onChange={(e) => updateVisual(selectedVisual.id, { title: e.target.value })}
                            className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg bg-[#F5F5F7] border border-[#D2D2D7]"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10.5px] font-semibold text-[#6E6E73]">Type</label>
                            <select
                              value={selectedVisual.type}
                              onChange={(e) =>
                                updateVisual(selectedVisual.id, { type: e.target.value as VisualType })
                              }
                              className="w-full mt-0.5 px-2 py-1.5 rounded-lg bg-[#F5F5F7] border border-[#D2D2D7]"
                            >
                              {VISUAL_TYPES.map((vt) => (
                                <option key={vt.type} value={vt.type}>
                                  {vt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="text-[10.5px] font-semibold text-[#6E6E73]">Width</label>
                            <select
                              value={selectedVisual.span}
                              onChange={(e) =>
                                updateVisual(selectedVisual.id, {
                                  span: Number(e.target.value) as 1 | 2 | 3,
                                })
                              }
                              className="w-full mt-0.5 px-2 py-1.5 rounded-lg bg-[#F5F5F7] border border-[#D2D2D7]"
                            >
                              <option value={1}>1 col</option>
                              <option value={2}>2 cols</option>
                              <option value={3}>Full</option>
                            </select>
                          </div>
                        </div>

                        {selectedVisual.type !== 'kpi' && (
                          <div>
                            <label className="text-[10.5px] font-semibold text-[#6E6E73]">
                              Axis / Group By
                            </label>
                            <select
                              value={selectedVisual.xField}
                              onChange={(e) => updateVisual(selectedVisual.id, { xField: e.target.value })}
                              className="w-full mt-0.5 px-2 py-1.5 rounded-lg bg-[#F5F5F7] border border-[#D2D2D7]"
                            >
                              <option value="">None</option>
                              {(datasetsMap[selectedVisual.tableId]?.columns || []).map((c) => (
                                <option key={c.name} value={c.name}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10.5px] font-semibold text-[#6E6E73]">Value</label>
                            <select
                              value={selectedVisual.yField}
                              onChange={(e) =>
                                updateVisual(selectedVisual.id, {
                                  yField: e.target.value,
                                  measureId: null,
                                })
                              }
                              className="w-full mt-0.5 px-2 py-1.5 rounded-lg bg-[#F5F5F7] border border-[#D2D2D7]"
                            >
                              {(datasetsMap[selectedVisual.tableId]?.columns || []).map((c) => (
                                <option key={c.name} value={c.name}>
                                  {c.name}
                                </option>
                              ))}
                              {model.calculatedColumns
                                .filter((c) => c.tableId === selectedVisual.tableId)
                                .map((c) => (
                                  <option key={c.id} value={c.name}>
                                    fx {c.name}
                                  </option>
                                ))}
                            </select>
                          </div>
                          <div>
                            <label className="text-[10.5px] font-semibold text-[#6E6E73]">Agg</label>
                            <select
                              value={selectedVisual.agg}
                              onChange={(e) =>
                                updateVisual(selectedVisual.id, { agg: e.target.value as AggType })
                              }
                              className="w-full mt-0.5 px-2 py-1.5 rounded-lg bg-[#F5F5F7] border border-[#D2D2D7]"
                            >
                              <option value="sum">SUM</option>
                              <option value="avg">AVG</option>
                              <option value="count">COUNT</option>
                              <option value="distinct">DISTINCT</option>
                              <option value="min">MIN</option>
                              <option value="max">MAX</option>
                            </select>
                          </div>
                        </div>

                        {model.measures.length > 0 && (
                          <div>
                            <label className="text-[10.5px] font-semibold text-[#0071E3]">
                              Or use DAX Measure (Σ)
                            </label>
                            <select
                              value={selectedVisual.measureId || ''}
                              onChange={(e) =>
                                updateVisual(selectedVisual.id, {
                                  measureId: e.target.value || null,
                                })
                              }
                              className="w-full mt-0.5 px-2 py-1.5 rounded-lg bg-[#EBF3FC] border border-[#BBD6F4] text-[#005BB5] font-semibold"
                            >
                              <option value="">Use column aggregation</option>
                              {model.measures.map((m) => (
                                <option key={m.id} value={m.id}>
                                  Σ {m.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Fields / Measures Pane */}
                  <div className="surface-card rounded-2xl p-4 space-y-2.5 max-h-[340px] overflow-y-auto">
                    <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-[#6E6E73]">
                      Data &amp; Measures
                    </h3>
                    {model.measures.map((m) => {
                      const val = evaluateDaxMeasureClient(
                        m.expression,
                        enrichedRowsMap[m.tableId] || []
                      ).value;
                      return (
                        <div
                          key={m.id}
                          className="rounded-lg bg-[#EBF3FC] border border-[#BBD6F4] px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-2"
                        >
                          <span className="font-semibold text-[#005BB5] truncate">Σ {m.name}</span>
                          <span className="font-mono font-bold text-[#1D1D1F] shrink-0">
                            {formatMeasureValue(val, m.format)}
                          </span>
                        </div>
                      );
                    })}
                    {Object.values(datasetsMap).map((ds) => (
                      <div key={ds.id} className="space-y-1 pt-1">
                        <div className="text-[11px] font-bold text-[#1D1D1F]">{ds.name}</div>
                        <div className="pl-2 space-y-0.5 text-[11px] text-[#6E6E73]">
                          {ds.columns.map((c) => (
                            <div key={c.name} className="truncate">
                              {c.inferredType === 'numeric' ? '# ' : ''}
                              {c.name}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
