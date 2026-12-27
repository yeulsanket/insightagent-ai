import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Lightbulb,
  Loader2,
  Printer,
  Sparkles,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { DynamicChart } from '../components/DynamicChart';
import { QualityRing } from '../components/QualityRing';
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
        Loading shared brief...
      </div>
    );
  }

  if (!report) {
    return (
      <div className="min-h-screen bg-[#F5F5F7] flex items-center justify-center p-6">
        <div className="max-w-md w-full surface-card rounded-2xl p-8 text-center space-y-4">
          <AlertCircle className="h-9 w-9 text-red-500 mx-auto" />
          <h1 className="font-display text-lg font-bold text-[#1D1D1F]">
            Shared report unavailable
          </h1>
          <p className="text-sm text-[#6E6E73]">
            {error || 'This link may have been disabled or expired.'}
          </p>
          <Link to="/login" className="inline-block text-sm font-semibold text-[#0071E3]">
            Go to InsightAgent →
          </Link>
        </div>
      </div>
    );
  }

  const snap = report.datasetSnapshot;
  const score = snap?.qualityScore ?? 0;

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F]">
      <header className="border-b border-[#E5E5EA] bg-white/85 backdrop-blur-xl sticky top-0 z-10 print:hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <BrandLogo />
          <div className="flex items-center gap-2.5">
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#EBF3FC] text-[#0071E3] border border-[#BBD6F4]">
              Read-Only Brief
            </span>
            <button
              onClick={() => window.print()}
              className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / PDF
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        <article className="surface-card rounded-3xl p-5 sm:p-8 lg:p-10 space-y-8 report-paper">
          <header className="blinkit-hero rounded-2xl p-6 sm:p-8 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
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
            <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-[#1D1D1F] tracking-tight">
              {report.title}
            </h1>
            <p className="text-xs sm:text-sm text-[#6E6E73] font-medium">
              Source: <span className="text-[#1D1D1F] font-semibold">{snap?.name}</span>
            </p>
          </header>

          <section className="rounded-2xl bg-[#EBF3FC]/75 border border-[#BBD6F4] p-5 flex gap-3.5">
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

          {report.charts?.length > 0 && (
            <section className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#1D1D1F] flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-[#0071E3]" />
                  Visual Story
                </h2>
                <p className="text-xs text-[#6E6E73] mt-0.5">
                  Interactive graphs — switch views with one click.
                </p>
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

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="space-y-3">
              <h2 className="font-display text-base font-bold text-[#1D1D1F]">Key Findings</h2>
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

            <section className="space-y-3">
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

          {report.sections?.length > 0 && (
            <section className="space-y-4 border-t border-[#E5E5EA] pt-6">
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
      </main>
    </div>
  );
}
