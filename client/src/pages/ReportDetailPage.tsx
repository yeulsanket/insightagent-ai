import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Globe,
  Lightbulb,
  Loader2,
  Lock,
  Printer,
  Sparkles,
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { DynamicChart } from '../components/DynamicChart';
import { QualityRing } from '../components/QualityRing';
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
          Loading executive brief...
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
  const score = snap?.qualityScore ?? 0;

  return (
    <DashboardLayout>
      <div className="space-y-5 max-w-6xl mx-auto">
        {/* Top Action Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 print:hidden">
          <Link
            to="/reports"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E6E73] hover:text-[#0071E3]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Reports
          </Link>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleToggleShare}
              disabled={toggling}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                report.isPublic
                  ? 'bg-[#EBF3FC] text-[#0071E3] border-[#BBD6F4]'
                  : 'bg-white text-[#1D1D1F] border-[#D2D2D7] hover:border-[#0071E3]'
              }`}
            >
              {report.isPublic ? <Globe className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              {report.isPublic ? 'Sharing On' : 'Share Link'}
            </button>
            <button
              onClick={() => handleExport('md')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F2F2F5] border border-[#D2D2D7] text-xs font-semibold text-[#1D1D1F] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Markdown
            </button>
            <button
              onClick={() => handleExport('html')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F2F2F5] border border-[#D2D2D7] text-xs font-semibold text-[#1D1D1F] cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5" />
              Visual HTML
            </button>
            <button
              onClick={() => window.print()}
              className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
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
                Read-only link active · {report.viewCount} views
              </div>
              <div className="text-xs font-mono text-[#1D1D1F] truncate mt-0.5">{shareUrl}</div>
            </div>
            <button
              onClick={copyShareUrl}
              className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer shrink-0"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy Link'}
            </button>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}

        {/* Executive Brief Document */}
        <article className="surface-card rounded-3xl p-5 sm:p-8 lg:p-10 space-y-8 report-paper">
          {/* Brushed Silver Cover Header */}
          <header className="blinkit-hero rounded-2xl p-6 sm:p-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white bg-[#1D1D1F] px-3 py-1 rounded-full">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#5AC8FA]" />
                {score >= 90 ? 'Boardroom Ready' : 'Executive Brief'}
              </span>
              <span className="text-xs font-medium text-[#6E6E73]">
                {new Date(report.createdAt).toLocaleDateString(undefined, {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
            </div>

            <div className="space-y-1.5">
              <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-[#1D1D1F] tracking-tight leading-tight">
                {report.title}
              </h1>
              <p className="text-xs sm:text-sm text-[#6E6E73] font-medium">
                Source: <span className="text-[#1D1D1F] font-semibold">{snap?.name}</span>
              </p>
            </div>

            {/* Quick Section Jump Pills */}
            <div className="flex flex-wrap gap-1.5 pt-1 print:hidden">
              {[
                { label: 'Summary', href: '#summary' },
                ...(report.charts?.length ? [{ label: `Visuals (${report.charts.length})`, href: '#visuals' }] : []),
                { label: 'Key Findings', href: '#findings' },
                { label: 'Actions', href: '#actions' },
                ...(report.sections?.length ? [{ label: 'Details', href: '#details' }] : []),
              ].map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="text-[11.5px] font-semibold px-3 py-1 rounded-full bg-white/90 hover:bg-white border border-[#D2D2D7]/80 text-[#1D1D1F] transition"
                >
                  {item.label}
                </a>
              ))}
            </div>
          </header>

          {/* Executive Summary Callout */}
          <section
            id="summary"
            className="rounded-2xl bg-[#EBF3FC]/75 border border-[#BBD6F4] p-5 flex gap-3.5 scroll-mt-24"
          >
            <div className="h-9 w-9 rounded-xl bg-[#0071E3] flex items-center justify-center shrink-0">
              <Sparkles className="h-4.5 w-4.5 text-white" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#0071E3]">
                Executive Summary
              </h2>
              <p className="text-sm sm:text-[15px] text-[#1D1D1F] leading-relaxed">
                {report.executiveSummary}
              </p>
            </div>
          </section>

          {/* 4-KPI Strip */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-2xl bg-[#F5F5F7] border border-[#E5E5EA] p-4 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-semibold text-[#6E6E73]">Confidence</div>
                <div className="font-display text-2xl font-bold text-[#1D1D1F] mt-1 tabular-nums">
                  {score}%
                </div>
              </div>
              <QualityRing score={score} size={46} strokeWidth={4} />
            </div>
            <div className="rounded-2xl bg-[#F5F5F7] border border-[#E5E5EA] p-4">
              <div className="text-[11px] font-semibold text-[#6E6E73]">Records Analyzed</div>
              <div className="font-display text-2xl font-bold text-[#1D1D1F] mt-1 tabular-nums">
                {(snap?.rowCount ?? 0).toLocaleString()}
              </div>
            </div>
            <div className="rounded-2xl bg-[#F5F5F7] border border-[#E5E5EA] p-4">
              <div className="text-[11px] font-semibold text-[#6E6E73]">Metrics Tracked</div>
              <div className="font-display text-2xl font-bold text-[#1D1D1F] mt-1 tabular-nums">
                {snap?.columnCount ?? 0}
              </div>
            </div>
            <div className="rounded-2xl bg-[#F5F5F7] border border-[#E5E5EA] p-4">
              <div className="text-[11px] font-semibold text-[#6E6E73]">Key Findings</div>
              <div className="font-display text-2xl font-bold text-[#0071E3] mt-1 tabular-nums">
                {report.keyInsights.length}
              </div>
            </div>
          </section>

          {/* Diverse Interactive Visual Gallery */}
          {report.charts?.length > 0 && (
            <section id="visuals" className="space-y-4 scroll-mt-24">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#1D1D1F] flex items-center gap-2">
                    <BarChart3 className="h-5 w-5 text-[#0071E3]" />
                    Visual Story
                  </h2>
                  <p className="text-xs text-[#6E6E73] mt-0.5">
                    Multiple perspectives — switch any chart view with one click.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {report.charts.map((chart, idx) => (
                  <div
                    key={idx}
                    className={
                      idx === 0 && report.charts.length >= 3 ? 'lg:col-span-2' : ''
                    }
                  >
                    <DynamicChart
                      chart={chart}
                      allowSwitch
                      tall={idx === 0 && report.charts.length >= 3}
                    />
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Numbered Key Findings + Action Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section id="findings" className="space-y-3 scroll-mt-24">
              <h2 className="font-display text-base font-bold text-[#1D1D1F]">
                Key Findings
              </h2>
              <div className="space-y-2.5">
                {report.keyInsights.map((ins, i) => (
                  <div
                    key={i}
                    className="rounded-2xl bg-[#F5F5F7] border border-[#E5E5EA] p-4 flex items-start gap-3"
                  >
                    <span className="h-6 w-6 rounded-lg bg-[#1D1D1F] text-white font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <p className="text-[13px] text-[#1D1D1F] leading-relaxed">{ins}</p>
                  </div>
                ))}
              </div>
            </section>

            <section id="actions" className="space-y-3 scroll-mt-24">
              <h2 className="font-display text-base font-bold text-[#1D1D1F] flex items-center gap-1.5">
                <Lightbulb className="h-4.5 w-4.5 text-[#0071E3]" />
                Recommended Next Steps
              </h2>
              <div className="space-y-2.5">
                {report.recommendations.map((rec, i) => (
                  <div
                    key={i}
                    className="rounded-2xl bg-[#EBF3FC]/70 border border-[#BBD6F4] p-4 flex items-start gap-3"
                  >
                    <span className="h-6 w-6 rounded-lg bg-[#0071E3] text-white font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <p className="text-[13px] text-[#1D1D1F] leading-relaxed">{rec}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Clean Supporting Details */}
          {report.sections?.length > 0 && (
            <section id="details" className="space-y-4 border-t border-[#E5E5EA] pt-6 scroll-mt-24">
              <h2 className="font-display text-base font-bold text-[#1D1D1F]">
                Supporting Highlights
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {report.sections.map((sec, i) => (
                  <div
                    key={i}
                    className="rounded-2xl bg-[#FAFAFC] border border-[#E5E5EA] p-4 space-y-2 break-inside-avoid"
                  >
                    <h3 className="font-display text-sm font-bold text-[#1D1D1F]">{sec.heading}</h3>
                    <p className="text-xs text-[#6E6E73]">{sec.body}</p>
                    {sec.bullets?.length > 0 && (
                      <ul className="space-y-1.5 text-xs text-[#2C2C2E] pt-1">
                        {sec.bullets.map((b, j) => (
                          <li key={j} className="flex items-start gap-2">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#0071E3] shrink-0 mt-1.5" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </article>
      </div>
    </DashboardLayout>
  );
}
