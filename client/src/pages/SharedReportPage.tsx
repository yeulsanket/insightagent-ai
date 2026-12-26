import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, Lightbulb, Loader2, Printer, Zap } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { DynamicChart } from '../components/DynamicChart';
import { api, extractApiError } from '../lib/api';
import type { ApiResponse } from '../types/auth';
import type { ReportDetail } from '../types/report';

export function SharedReportPage() {
  const { token } = useParams<{ token: string }>();
  const [report, setReport] = useState<ReportDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    (async () => {
      try {
        const { data } = await api.get<ApiResponse<{ report: ReportDetail }>>(
          `/reports/shared/${token}`
        );
        setReport(data.data.report);
      } catch (err) {
        setError(extractApiError(err).message);
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F5F7] flex items-center justify-center gap-3 text-[#6E6E73]">
        <Loader2 className="h-6 w-6 animate-spin text-[#0071E3]" />
        Loading shared report...
      </div>
    );
  }

  if (!report) {
    return (
      <div className="min-h-screen bg-[#F5F5F7] flex items-center justify-center p-6">
        <div className="max-w-md w-full surface-card rounded-2xl p-8 text-center space-y-4">
          <AlertCircle className="h-9 w-9 text-red-500 mx-auto" />
          <h1 className="font-display text-lg font-extrabold text-[#1D1D1F]">
            Shared report unavailable
          </h1>
          <p className="text-sm text-[#6E6E73]">
            {error || 'This share link may have been disabled or expired.'}
          </p>
          <Link to="/login" className="inline-block text-sm font-bold text-[#0071E3]">
            Go to InsightAgent →
          </Link>
        </div>
      </div>
    );
  }

  const snap = report.datasetSnapshot;

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F]">
      <header className="border-b border-[#E5E5EA] bg-white sticky top-0 z-10 print:hidden">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <BrandLogo />
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-full bg-[#EBF3FC] text-[#0071E3] border border-[#BBD6F4]">
              Read-Only Share
            </span>
            <button
              onClick={() => window.print()}
              className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / PDF
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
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
      </main>
    </div>
  );
}
