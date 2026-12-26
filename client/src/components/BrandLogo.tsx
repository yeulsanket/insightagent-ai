export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className="h-9 w-9 rounded-[11px] flex items-center justify-center shrink-0"
        style={{
          background: 'linear-gradient(145deg, #2C2C2E 0%, #1D1D1F 100%)',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.22), 0 4px 12px -4px rgba(0,0,0,0.35)',
        }}
      >
        <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none">
          <path
            d="M12 3.5L19.5 7.8V16.2L12 20.5L4.5 16.2V7.8L12 3.5Z"
            stroke="url(#silverMark)"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="2.6" fill="#F5F5F7" />
          <defs>
            <linearGradient id="silverMark" x1="4" y1="3" x2="20" y2="21">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#A1A1A6" />
            </linearGradient>
          </defs>
        </svg>
      </div>
      {!compact && (
        <div className="leading-none">
          <div className="font-display font-semibold text-[16px] tracking-tight text-[#1D1D1F]">
            Insight<span className="font-normal text-[#6E6E73]">Agent</span>
          </div>
          <div className="text-[10px] text-[#86868B] font-medium tracking-wide mt-0.5">
            Intelligence, refined.
          </div>
        </div>
      )}
    </div>
  );
}
