import { CheckCircle2, Cpu, Database, GitBranch, ShieldCheck } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { QualityRing } from './QualityRing';

const bars = [34, 58, 46, 82, 68, 96, 74];

const tracePreview = [
  { agent: 'Planner', detail: 'Selected group_by_aggregate(region, revenue)', ms: '12ms' },
  { agent: 'Analyst', detail: 'Verified math across 123 Atlas records', ms: '19ms' },
  { agent: 'Verifier', detail: 'All numeric claims grounded (100% match)', ms: '4ms' },
];

export function AuthShowcase() {
  return (
    <div
      className="hidden lg:flex flex-col justify-between relative overflow-hidden p-12 xl:p-16 border-r border-[#D2D2D7]/80"
      style={{
        background: 'linear-gradient(155deg, #FFFFFF 0%, #F1F2F6 45%, #E3E5EB 100%)',
      }}
    >
      {/* Subtle Apple studio light reflection */}
      <div
        className="pointer-events-none absolute -top-32 -left-24 h-96 w-96 rounded-full opacity-70 blur-3xl"
        style={{ background: 'radial-gradient(circle, #FFFFFF 0%, transparent 70%)' }}
      />
      <div
        className="pointer-events-none absolute -bottom-32 right-0 h-96 w-96 rounded-full opacity-50 blur-3xl"
        style={{ background: 'radial-gradient(circle, #D2D5DF 0%, transparent 70%)' }}
      />

      <div className="relative z-10">
        <BrandLogo />
      </div>

      <div className="relative z-10 max-w-lg space-y-8 my-auto py-8">
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold text-[#1D1D1F] bg-white/85 border border-[#D2D2D7]/80 px-3 py-1 rounded-full shadow-xs backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-[#0071E3]" />
            InsightAgent Pro · Silver Edition
          </div>
          <h2 className="font-display text-4xl xl:text-[46px] font-semibold tracking-tight leading-[1.08] text-[#1D1D1F]">
            Clarity for every number.
          </h2>
          <p className="text-[15.5px] text-[#6E6E73] leading-relaxed font-normal">
            Six precision AI agents turn raw spreadsheets into executive strategy, interactive 3D
            models, and mathematically verified reports.
          </p>
        </div>

        {/* Floating Frosted Titanium Card */}
        <div className="surface-card rounded-3xl p-6 space-y-5 animate-fade-in-up">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[10.5px] font-mono uppercase tracking-wider text-[#86868B] font-medium">
                sample_sales_analytics.xlsx
              </div>
              <div className="font-display text-[15px] font-semibold text-[#1D1D1F] mt-0.5">
                Regional Revenue · Verified
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <QualityRing score={98} size={44} strokeWidth={4} />
              <div className="text-[10.5px] leading-tight text-[#6E6E73]">
                <div className="text-[#1D1D1F] font-semibold">Trust</div>
                <div>Score</div>
              </div>
            </div>
          </div>

          {/* Brushed Titanium + Apple Blue Mini Bars */}
          <div className="surface-inset rounded-2xl px-4 pt-5 pb-3 flex items-end gap-2.5 h-24">
            {bars.map((h, i) => (
              <div
                key={i}
                className="flex-1 rounded-t-md transition-all duration-700"
                style={{
                  height: `${h}%`,
                  background:
                    i === 5
                      ? 'linear-gradient(180deg, #0077ED 0%, #0071E3 100%)'
                      : 'linear-gradient(180deg, #AEAEB2 0%, #D1D1D6 100%)',
                }}
              />
            ))}
          </div>

          <div className="space-y-2">
            {tracePreview.map((t) => (
              <div
                key={t.agent}
                className="flex items-center justify-between gap-2 text-[11.5px] px-3 py-2 rounded-xl bg-[#F5F5F7]/90 border border-[#E5E5EA]"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#0071E3] shrink-0" />
                  <span className="font-semibold text-[#1D1D1F]">{t.agent}</span>
                  <span className="text-[#6E6E73] truncate">{t.detail}</span>
                </span>
                <span className="font-mono text-[10px] font-medium text-[#6E6E73] shrink-0">
                  {t.ms}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Minimal Engineering Pillars */}
      <div className="relative z-10 flex flex-wrap gap-x-6 gap-y-2 text-xs font-medium text-[#6E6E73]">
        <span className="inline-flex items-center gap-1.5">
          <Database className="h-3.5 w-3.5 text-[#1D1D1F]" />
          MongoDB Atlas + GridFS
        </span>
        <span className="inline-flex items-center gap-1.5">
          <GitBranch className="h-3.5 w-3.5 text-[#1D1D1F]" />
          Live SSE Streaming
        </span>
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-[#1D1D1F]" />
          Grounded Verifier
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Cpu className="h-3.5 w-3.5 text-[#1D1D1F]" />
          Zero LLM Math
        </span>
      </div>
    </div>
  );
}
