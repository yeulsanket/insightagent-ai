import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Download,
  Globe,
  Lightbulb,
  Loader2,
  Lock,
  Printer,
  Zap,
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { DynamicChart } from '../components/DynamicChart';
import { api, extractApiError } from '../lib/api';
import type { ApiResponse } from '../types/auth';
import type { ReportDetail } from '../types/report';

export function ReportDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [report, setReport] = useState<ReportDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const { data } = await api.get<ApiResponse<{ report: ReportDetail }>>(`/reports/${id}`);
      setReport(data.data.report);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleToggleShare = async () => {
    if (!report) return;
    setToggling(true);
    setError(null);
    try {
      const { data } = await api.post<ApiResponse<{ report: ReportDetail }>>(
        `/reports/${report.id}/share`,
        { isPublic: !report.isPublic }
      );
      setReport(data.data.report);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setToggling(false);
    }
  };

  const shareUrl =
    report?.isPublic && report.shareToken
      ? `${window.location.origin}/shared/${report.shareToken}`
      : '';

  const copyShareUrl = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleExport = (format: 'md' | 'html') => {
    if (!id) return;
    window.open(`/api/reports/${id}/export?format=${format}`, '_blank');
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="py-24 flex items-center justify-center gap-3 text-[#6E6E73]">
          <Loader2 className="h-6 w-6 animate-spin text-[#0071E3]" />
          Loading report...
        </div>
      </DashboardLayout>
    );
  }

  if (!report) {
    return (
      <DashboardLayout>
        <div className="surface-card rounded-2xl p-8 text-center space-y-4">
          <AlertCircle className="h-8 w-8 text-red-500 mx-auto" />
          <p className="text-[#1D1D1F] font-semibold">{error || 'Report not found.'}</p>
          <Link to="/reports" className="text-sm font-bold text-[#0071E3]">
            ← Back to Reports
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  const snap = report.datasetSnapshot;

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-5xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 print:hidden">
          <Link
            to="/reports"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E6E73] hover:text-[#0071E3]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Reports
          </Link>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleToggleShare}
              disabled={toggling}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                report.isPublic
                  ? 'bg-[#EBF3FC] text-[#0071E3] border-[#BBD6F4]'
                  : 'bg-white text-[#1D1D1F] border-[#D2D2D7] hover:border-[#0071E3]'
              }`}
            >
              {report.isPublic ? <Globe className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              {report.isPublic ? 'Public Link On' : 'Share Read-Only'}
            </button>
            <button
              onClick={() => handleExport('md')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F0F1F5] border border-[#D2D2D7] text-xs font-bold text-[#1D1D1F] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Markdown
            </button>
            <button
              onClick={() => handleExport('html')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F0F1F5] border border-[#D2D2D7] text-xs font-bold text-[#1D1D1F] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              HTML
            </button>
            <button
              onClick={() => window.print()}
              className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / PDF
            </button>
          </div>
        </div>

        {report.isPublic && shareUrl && (
          <div className="rounded-2xl bg-[#EBF3FC] border border-[#BBD6F4] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 print:hidden">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#0071E3]">
                Public read-only link active ({report.viewCount} views)
              </div>
              <div className="text-xs font-mono text-[#1D1D1F] truncate mt-0.5">{shareUrl}</div>
            </div>
            <button
              onClick={copyShareUrl}
              className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer shrink-0"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied!' : 'Copy Link'}
            </button>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}

        <article className="surface-card rounded-3xl p-6 sm:p-9 space-y-6 report-paper">
          <header className="border-b border-[#D2D2D7] pb-5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white bg-[#1D1D1F] px-2.5 py-0.5 rounded-full mb-3">
              <Zap className="h-3 w-3 fill-white" />
              InsightAgent Executive Report
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#1D1D1F] tracking-tight">
              {report.title}
            </h1>
            <p className="text-xs text-[#6E6E73] mt-2 font-mono">
              Dataset: {snap?.name} (v{snap?.version}) · Generated{' '}
              {new Date(report.createdAt).toLocaleString()}
            </p>
          </header>

          <section className="rounded-2xl bg-[#F0F1F5] border border-[#D2D2D7] p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#1D1D1F] mb-1.5">
              Executive Summary
            </h2>
            <p className="text-sm text-[#1D1D1F] leading-relaxed">{report.executiveSummary}</p>
          </section>

          <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Quality Score', value: `${snap?.qualityScore ?? 0}/100` },
              { label: 'Rows', value: (snap?.rowCount ?? 0).toLocaleString() },
              { label: 'Columns', value: snap?.columnCount ?? 0 },
              { label: 'Outliers (IQR)', value: snap?.totalOutliers ?? 0 },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-xl bg-[#F5F5F7] border border-[#E5E5EA] p-3.5"
              >
                <div className="text-[11px] font-semibold text-[#6E6E73]">{kpi.label}</div>
                <div className="font-display text-xl font-extrabold text-[#1D1D1F] mt-1 tabular-nums">
                  {kpi.value}
                </div>
              </div>
            ))}
          </section>

          {report.charts?.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-base font-extrabold text-[#1D1D1F]">
                Visual Highlights
              </h2>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {report.charts.map((chart, idx) => (
                  <DynamicChart key={idx} chart={chart} />
                ))}
              </div>
            </section>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="rounded-2xl bg-[#F5F5F7] border border-[#E5E5EA] p-4 space-y-2">
              <h2 className="font-display text-sm font-extrabold text-[#1D1D1F]">Key Insights</h2>
              <ul className="space-y-1.5 text-xs text-[#2C2C2E] list-disc list-inside leading-relaxed">
                {report.keyInsights.map((ins, i) => (
                  <li key={i}>{ins}</li>
                ))}
              </ul>
            </section>

            <section className="rounded-2xl bg-[#EBF3FC] border border-[#BBD6F4] p-4 space-y-2">
              <h2 className="font-display text-sm font-extrabold text-[#0071E3] flex items-center gap-1.5">
                <Lightbulb className="h-4 w-4" />
                Recommendations
              </h2>
              <ul className="space-y-1.5 text-xs text-[#1D1D1F] list-disc list-inside leading-relaxed">
                {report.recommendations.map((rec, i) => (
                  <li key={i}>{rec}</li>
                ))}
              </ul>
            </section>
          </div>

          <div className="space-y-4">
            {report.sections.map((sec, i) => (
              <section key={i} className="border-t border-[#E5E5EA] pt-4 space-y-2">
                <h2 className="font-display text-sm font-extrabold text-[#1D1D1F]">{sec.heading}</h2>
                <p className="text-xs text-[#6E6E73]">{sec.body}</p>
                {sec.bullets?.length > 0 && (
                  <ul className="space-y-1 text-xs text-[#2C2C2E] list-disc list-inside">
                    {sec.bullets.map((b, j) => (
                      <li key={j}>{b}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        </article>
      </div>
    </DashboardLayout>
  );
}
