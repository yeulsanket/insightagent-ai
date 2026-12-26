interface QualityRingProps {
  score: number;
  size?: number;
  strokeWidth?: number;
  showLabel?: boolean;
}

export function QualityRing({
  score,
  size = 56,
  strokeWidth = 5,
  showLabel = true,
}: QualityRingProps) {
  const clamped = Math.max(0, Math.min(100, score));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  const color =
    clamped >= 90 ? '#0071E3' : clamped >= 70 ? '#BF6A00' : '#D93025';
  const textColor =
    clamped >= 90 ? 'text-[#1D1D1F]' : clamped >= 70 ? 'text-[#9A5600]' : 'text-[#B3261E]';

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#E5E5EA"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{
            transition: 'stroke-dashoffset 700ms cubic-bezier(0.25, 0.1, 0.25, 1)',
          }}
        />
      </svg>
      {showLabel && (
        <span
          className={`absolute font-mono font-semibold tabular-nums ${textColor}`}
          style={{ fontSize: size >= 64 ? 14 : 11 }}
        >
          {Math.round(clamped)}
        </span>
      )}
    </div>
  );
}
