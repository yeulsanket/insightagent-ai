import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpRight,
  Eye,
  FileBarChart2,
  Globe,
  Loader2,
  Lock,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { api, extractApiError } from '../lib/api';
import type { ApiResponse } from '../types/auth';
import type { DatasetSummary } from '../types/dataset';
import type { SessionSummary } from '../types/agent';
import type { ReportDetail, ReportSummary } from '../types/report';

export function ReportsPage() {
  const navigate = useNavigate();

  const [reports, setReports] = useState<ReportSummary[]>([]);
  const [datasets, setDatasets] = useState<DatasetSummary[]>([]);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [title, setTitle] = useState('');

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [repRes, dsRes] = await Promise.all([
        api.get<ApiResponse<{ reports: ReportSummary[] }>>('/reports'),
        api.get<ApiResponse<{ datasets: DatasetSummary[] }>>('/datasets'),
      ]);
      setReports(repRes.data.data.reports);
      const dsList = dsRes.data.data.datasets;
      setDatasets(dsList);
      if (dsList.length > 0) setSelectedDatasetId((prev) => prev || dsList[0].id);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!selectedDatasetId) {
      setSessions([]);
      return;
    }
    (async () => {
      try {
        const { data } = await api.get<ApiResponse<{ sessions: SessionSummary[] }>>(
          '/agents/sessions',
          { params: { datasetId: selectedDatasetId } }
        );
        setSessions(data.data.sessions);
        setSelectedSessionId('');
      } catch {
        setSessions([]);
      }
    })();
  }, [selectedDatasetId]);

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedDatasetId) return;
    setGenerating(true);
    setError(null);
    try {
      const { data } = await api.post<ApiResponse<{ report: ReportDetail }>>('/reports/generate', {
        datasetId: selectedDatasetId,
        ...(selectedSessionId ? { sessionId: selectedSessionId } : {}),
        ...(title.trim() ? { title: title.trim() } : {}),
      });
      navigate(`/reports/${data.data.report.id}`);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async (id: string, repTitle: string) => {
    if (!window.confirm(`Delete report "${repTitle}"?`)) return;
    setDeletingId(id);
    try {
      await api.delete(`/reports/${id}`);
      setReports((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#1D1D1F] flex items-center gap-2">
            <FileBarChart2 className="h-6 w-6 text-[#0071E3]" />
            Executive Reports
          </h2>
          <p className="text-sm text-[#6E6E73] mt-1">
            Generate crisp reports from datasets &amp; AI chats — export Markdown, HTML/PDF, or
            share with a read-only link.
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleGenerate} className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-lg bg-[#1D1D1F] flex items-center justify-center">
              <Sparkles className="h-4 w-4 text-white" />
            </div>
            <h3 className="font-display text-sm font-extrabold text-[#1D1D1F]">
              Generate New Report
            </h3>
          </div>

          {datasets.length === 0 ? (
            <p className="text-xs text-[#6E6E73]">
              No datasets found yet.{' '}
              <Link to="/datasets" className="text-[#0071E3] font-bold hover:underline">
                Upload a dataset first →
              </Link>
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#515154] mb-1">Dataset</label>
                <select
                  value={selectedDatasetId}
                  onChange={(e) => setSelectedDatasetId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F2F2F5] border border-[#D2D2D7] text-sm font-medium text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                >
                  {datasets.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} (v{d.version})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#515154] mb-1">
                  Include Agent Chat (optional)
                </label>
                <select
                  value={selectedSessionId}
                  onChange={(e) => setSelectedSessionId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F2F2F5] border border-[#D2D2D7] text-sm font-medium text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                >
                  <option value="">Dataset EDA profile only</option>
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({s.messageCount} msgs)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#515154] mb-1">
                  Custom Title (optional)
                </label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Q1 Sales Executive Review"
                  className="w-full px-3 py-2 rounded-xl bg-[#F2F2F5] border border-[#D2D2D7] text-sm text-[#1D1D1F] placeholder-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#0071E3] focus:bg-white"
                />
              </div>
            </div>
          )}

          {datasets.length > 0 && (
            <button
              type="submit"
              disabled={generating}
              className="btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl disabled:opacity-60 text-sm font-bold cursor-pointer"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating report...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Generate Executive Report
                </>
              )}
            </button>
          )}
        </form>

        <section className="space-y-3">
          <h3 className="text-xs font-bold text-[#6E6E73] uppercase tracking-wider">
            Saved Reports ({reports.length})
          </h3>

          {loading ? (
            <div className="surface-card rounded-2xl p-12 flex items-center justify-center gap-2 text-[#6E6E73] text-sm">
              <Loader2 className="h-5 w-5 animate-spin text-[#0071E3]" />
              Loading reports...
            </div>
          ) : reports.length === 0 ? (
            <div className="surface-card rounded-2xl p-12 text-center">
              <FileBarChart2 className="h-10 w-10 text-[#AEAEB2] mx-auto mb-3" />
              <p className="text-sm font-bold text-[#2C2C2E]">No reports generated yet</p>
              <p className="text-xs text-[#6E6E73] mt-1">
                Pick a dataset above to compile insights, quality metrics, and interactive charts.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="surface-card surface-card-hover rounded-2xl p-5 flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      to={`/reports/${rep.id}`}
                      className="font-display text-base font-extrabold text-[#1D1D1F] hover:text-[#0071E3] transition line-clamp-2"
                    >
                      {rep.title}
                    </Link>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                        rep.isPublic
                          ? 'bg-[#EBF3FC] text-[#0071E3] border-[#BBD6F4]'
                          : 'bg-[#F2F2F5] text-[#6E6E73] border-[#D2D2D7]'
                      }`}
                    >
                      {rep.isPublic ? <Globe className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                      {rep.isPublic ? 'Public' : 'Private'}
                    </span>
                  </div>

                  <p className="text-xs text-[#6E6E73] font-mono">
                    {rep.datasetSnapshot?.name} · {(rep.datasetSnapshot?.rowCount ?? 0).toLocaleString()} records ·{' '}
                    {rep.datasetSnapshot?.qualityScore ?? 0}% confidence
                  </p>

                  <div className="flex items-center justify-between pt-2 border-t border-[#E5E5EA] text-xs text-[#6E6E73]">
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold">
                      <Eye className="h-3.5 w-3.5" />
                      {rep.viewCount} views
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleDelete(rep.id, rep.title)}
                        disabled={deletingId === rep.id}
                        className="p-1.5 rounded-lg text-[#86868B] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Delete report"
                      >
                        {deletingId === rep.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </button>
                      <Link
                        to={`/reports/${rep.id}`}
                        className="btn-primary inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold"
                      >
                        Open
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
