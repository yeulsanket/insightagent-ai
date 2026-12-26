import { useEffect, useRef, useState } from 'react';
import { Move3d, Pause, Play, RotateCcw } from 'lucide-react';

export interface Bar3DItem {
  label: string;
  group?: string;
  value: number;
  secondary?: number;
  color?: string;
}

interface Interactive3DBarChartProps {
  title: string;
  subtitle?: string;
  data: Bar3DItem[];
  valuePrefix?: string;
  valueSuffix?: string;
  height?: number;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, Math.round(((num >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((num >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((num & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

function formatCompact(n: number, prefix = '', suffix = ''): string {
  const abs = Math.abs(n);
  let numStr: string;
  if (abs >= 1_000_000) numStr = `${(n / 1_000_000).toFixed(2)}M`;
  else if (abs >= 1_000) numStr = `${(n / 1_000).toFixed(1)}K`;
  else numStr = Number.isInteger(n) ? String(n) : n.toFixed(1);
  return `${prefix}${numStr}${suffix}`;
}

export function Interactive3DBarChart({
  title,
  subtitle,
  data,
  valuePrefix = '',
  valueSuffix = '',
  height = 360,
}: Interactive3DBarChartProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [yaw, setYaw] = useState(-0.62);
  const [pitch, setPitch] = useState(0.5);
  const [zoom, setZoom] = useState(1.0);
  const [autoRotate, setAutoRotate] = useState(false);
  const [hovered, setHovered] = useState<{
    item: Bar3DItem;
    x: number;
    y: number;
    rank: number;
  } | null>(null);

  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });
  const hitZonesRef = useRef<
    Array<{ item: Bar3DItem; cx: number; cy: number; r: number; rank: number }>
  >([]);

  const safeData = data.slice(0, 12);
  const maxVal = Math.max(1, ...safeData.map((d) => d.value));

  // Optional gentle auto-orbit
  useEffect(() => {
    if (!autoRotate) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (!dragRef.current.active) {
        setYaw((y) => y + dt * 0.45);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoRotate]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || safeData.length === 0) return;

    const width = container.clientWidth || 640;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // Subtle crisp studio background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#FFFFFF');
    bgGrad.addColorStop(1, '#ECEEF2');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    const fov = 560 * zoom;
    const camDist = 660;
    const centerX = width / 2;
    const centerY = height * 0.62;

    const project = (v: Vec3) => {
      // Rotate around Y (yaw)
      const x1 = v.x * cosY - v.z * sinY;
      const z1 = v.x * sinY + v.z * cosY;
      // Rotate around X (pitch)
      const y2 = v.y * cosP - z1 * sinP;
      const z2 = v.y * sinP + z1 * cosP;
      const scale = fov / Math.max(120, camDist + z2);
      return {
        x: centerX + x1 * scale,
        y: centerY - y2 * scale,
        depth: z2,
        scale,
      };
    };

    // Arrange bars on a neat 2D grid (or single sleek row for <= 6 bars)
    const cols = safeData.length <= 6 ? safeData.length : Math.ceil(safeData.length / 2);
    const rowsCount = Math.ceil(safeData.length / cols);
    const spacingX = Math.min(82, 360 / Math.max(1, cols));
    const spacingZ = rowsCount > 1 ? 92 : 70;
    const barHalf = Math.min(22, spacingX * 0.34);
    const maxHeight = 170;

    // Floor grid
    const floorHalfX = (cols * spacingX) / 2 + 28;
    const floorHalfZ = (rowsCount * spacingZ) / 2 + 28;
    ctx.strokeStyle = 'rgba(28, 28, 28, 0.08)';
    ctx.lineWidth = 1;
    const gridSteps = 6;
    for (let i = 0; i <= gridSteps; i += 1) {
      const t = i / gridSteps;
      const gx = -floorHalfX + t * floorHalfX * 2;
      const p1 = project({ x: gx, y: 0, z: -floorHalfZ });
      const p2 = project({ x: gx, y: 0, z: floorHalfZ });
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      const gz = -floorHalfZ + t * floorHalfZ * 2;
      const q1 = project({ x: -floorHalfX, y: 0, z: gz });
      const q2 = project({ x: floorHalfX, y: 0, z: gz });
      ctx.beginPath();
      ctx.moveTo(q1.x, q1.y);
      ctx.lineTo(q2.x, q2.y);
      ctx.stroke();
    }

    // Floor slab border
    const fc = [
      project({ x: -floorHalfX, y: 0, z: -floorHalfZ }),
      project({ x: floorHalfX, y: 0, z: -floorHalfZ }),
      project({ x: floorHalfX, y: 0, z: floorHalfZ }),
      project({ x: -floorHalfX, y: 0, z: floorHalfZ }),
    ];
    ctx.beginPath();
    ctx.moveTo(fc[0].x, fc[0].y);
    fc.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.closePath();
    ctx.fillStyle = 'rgba(209, 209, 214, 0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(28, 28, 28, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Rank bars so top performer shines Blinkit Yellow!
    const sortedValues = [...safeData].sort((a, b) => b.value - a.value);
    const rankMap = new Map<string, number>();
    sortedValues.forEach((it, idx) => rankMap.set(`${it.label}-${it.value}`, idx + 1));

    // Build 3D prism records & Painter's sort back-to-front
    const prisms = safeData.map((item, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const x = (c - (cols - 1) / 2) * spacingX;
      const z = (r - (rowsCount - 1) / 2) * spacingZ;
      const h = Math.max(8, (item.value / maxVal) * maxHeight);
      const centerProj = project({ x, y: h / 2, z });
      const rank = rankMap.get(`${item.label}-${item.value}`) || idx + 1;
      const baseColor = item.color || (rank === 1 ? '#0071E3' : rank === 2 ? '#3A3A3C' : '#9E9EA6');
      return { item, x, z, h, depth: centerProj.depth, baseColor, rank };
    });

    prisms.sort((a, b) => b.depth - a.depth);
    const newHitZones: typeof hitZonesRef.current = [];

    for (const p of prisms) {
      const { x, z, h, baseColor, item, rank } = p;
      const isHovered = hovered?.item.label === item.label;

      const corners: Vec3[] = [
        { x: x - barHalf, y: 0, z: z - barHalf },
        { x: x + barHalf, y: 0, z: z - barHalf },
        { x: x + barHalf, y: 0, z: z + barHalf },
        { x: x - barHalf, y: 0, z: z + barHalf },
        { x: x - barHalf, y: h, z: z - barHalf },
        { x: x + barHalf, y: h, z: z - barHalf },
        { x: x + barHalf, y: h, z: z + barHalf },
        { x: x - barHalf, y: h, z: z + barHalf },
      ];
      const pts = corners.map(project);

      // Soft ground shadow
      ctx.beginPath();
      ctx.moveTo(pts[0].x + 3, pts[0].y + 3);
      ctx.lineTo(pts[1].x + 3, pts[1].y + 3);
      ctx.lineTo(pts[2].x + 3, pts[2].y + 3);
      ctx.lineTo(pts[3].x + 3, pts[3].y + 3);
      ctx.closePath();
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.fill();

      const faces = [
        { idx: [0, 1, 5, 4], shade: isHovered ? 1.08 : 0.88 }, // back
        { idx: [2, 3, 7, 6], shade: isHovered ? 1.1 : 0.96 }, // front
        { idx: [0, 3, 7, 4], shade: isHovered ? 1.05 : 0.82 }, // left
        { idx: [1, 2, 6, 5], shade: isHovered ? 1.12 : 0.9 }, // right
        { idx: [4, 5, 6, 7], shade: isHovered ? 1.18 : 1.08 }, // top
      ].map((f) => ({
        ...f,
        avgDepth: f.idx.reduce((acc, k) => acc + pts[k].depth, 0) / 4,
      }));

      faces.sort((a, b) => b.avgDepth - a.avgDepth);

      for (const f of faces) {
        ctx.beginPath();
        ctx.moveTo(pts[f.idx[0]].x, pts[f.idx[0]].y);
        for (let k = 1; k < 4; k += 1) ctx.lineTo(pts[f.idx[k]].x, pts[f.idx[k]].y);
        ctx.closePath();
        ctx.fillStyle = shadeHex(baseColor, f.shade);
        ctx.fill();
        ctx.strokeStyle = isHovered ? '#1D1D1F' : 'rgba(255,255,255,0.45)';
        ctx.lineWidth = isHovered ? 1.5 : 0.7;
        ctx.stroke();
      }

      // Top value pill & base label
      const topCenter = project({ x, y: h + 16, z });
      const baseLabel = project({ x, y: -12, z: z + barHalf + 6 });

      ctx.font = 'bold 10.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = rank === 1 ? '#1D1D1F' : '#0071E3';
      ctx.fillText(formatCompact(item.value, valuePrefix, valueSuffix), topCenter.x, topCenter.y);

      ctx.font = '600 10.5px Inter, sans-serif';
      ctx.fillStyle = '#2C2C2E';
      const shortLabel = item.label.length > 10 ? `${item.label.slice(0, 9)}…` : item.label;
      ctx.fillText(shortLabel, baseLabel.x, baseLabel.y);

      const hitTop = project({ x, y: h * 0.65, z });
      newHitZones.push({
        item,
        cx: hitTop.x,
        cy: hitTop.y,
        r: Math.max(22, barHalf * 1.45 * hitTop.scale),
        rank,
      });
    }

    hitZonesRef.current = newHitZones;
  }, [safeData, maxVal, yaw, pitch, zoom, height, hovered, valuePrefix, valueSuffix]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.lastX;
      const dy = e.clientY - dragRef.current.lastY;
      dragRef.current.lastX = e.clientX;
      dragRef.current.lastY = e.clientY;
      setYaw((y) => y + dx * 0.008);
      setPitch((p) => Math.max(0.18, Math.min(1.25, p + dy * 0.007)));
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    let match: (typeof hitZonesRef.current)[number] | null = null;
    for (const hz of [...hitZonesRef.current].reverse()) {
      if (Math.hypot(mx - hz.cx, my - hz.cy) <= hz.r) {
        match = hz;
        break;
      }
    }
    if (match) {
      setHovered({ item: match.item, x: mx, y: my, rank: match.rank });
    } else {
      setHovered(null);
    }
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    setZoom((z) => Math.max(0.7, Math.min(1.45, z - e.deltaY * 0.0008)));
  };

  return (
    <div className="surface-card rounded-2xl overflow-hidden flex flex-col">
      <div className="px-5 py-4 border-b border-[#E5E5EA] flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-[#1D1D1F] text-white">
              <Move3d className="h-3 w-3" />
              3D Interactive
            </span>
            <h3 className="font-display text-sm sm:text-base font-extrabold text-[#1D1D1F]">
              {title}
            </h3>
          </div>
          {subtitle && <p className="text-xs text-[#6E6E73] mt-0.5">{subtitle}</p>}
        </div>

        <div className="flex items-center gap-1.5">
          {[
            { label: 'Iso', y: -0.62, p: 0.5 },
            { label: 'Front', y: 0, p: 0.25 },
            { label: 'Top', y: -0.25, p: 1.08 },
          ].map((preset) => (
            <button
              key={preset.label}
              onClick={() => {
                setAutoRotate(false);
                setYaw(preset.y);
                setPitch(preset.p);
              }}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#F2F2F5] hover:bg-[#F0F1F5] border border-[#D2D2D7] text-[#2C2C2E] cursor-pointer transition"
            >
              {preset.label}
            </button>
          ))}
          <button
            onClick={() => setAutoRotate((a) => !a)}
            className={`p-1.5 rounded-lg border cursor-pointer transition ${
              autoRotate
                ? 'bg-[#0071E3] text-white border-[#0071E3]'
                : 'bg-[#F2F2F5] text-[#2C2C2E] border-[#D2D2D7] hover:bg-[#F0F1F5]'
            }`}
            title={autoRotate ? 'Pause rotation' : 'Auto-orbit 3D'}
          >
            {autoRotate ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
          <button
            onClick={() => {
              setAutoRotate(false);
              setYaw(-0.62);
              setPitch(0.5);
              setZoom(1);
            }}
            className="p-1.5 rounded-lg bg-[#F2F2F5] hover:bg-[#F0F1F5] border border-[#D2D2D7] text-[#2C2C2E] cursor-pointer"
            title="Reset camera"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div ref={containerRef} className="relative select-none" style={{ height }}>
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            dragRef.current.active = false;
            setHovered(null);
          }}
          onWheel={handleWheel}
          className="block w-full h-full cursor-grab active:cursor-grabbing touch-none"
        />

        {/* Drag hint */}
        <div className="pointer-events-none absolute bottom-3 left-4 inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-[#6E6E73] bg-white/90 border border-[#E5E5EA] px-2.5 py-1 rounded-full shadow-xs">
          <Move3d className="h-3 w-3 text-[#0071E3]" />
          Drag to rotate · Scroll to zoom · Blue = #1 leader
        </div>

        {hovered && (
          <div
            className="pointer-events-none absolute z-20 rounded-xl bg-white border border-[#D2D2D7] shadow-lg px-3 py-2 text-xs min-w-[140px]"
            style={{
              left: Math.min((containerRef.current?.clientWidth || 500) - 160, Math.max(12, hovered.x + 14)),
              top: Math.max(12, hovered.y - 54),
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#1D1D1F]">{hovered.item.label}</span>
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#F0F1F5] text-[#1D1D1F]">
                #{hovered.rank}
              </span>
            </div>
            <div className="font-mono font-bold text-[#0071E3] mt-1">
              {formatCompact(hovered.item.value, valuePrefix, valueSuffix)}
            </div>
            {hovered.item.secondary !== undefined && (
              <div className="text-[10.5px] text-[#6E6E73] mt-0.5 font-mono">
                share: {hovered.item.secondary.toFixed(1)}%
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export interface Bubble3DPoint {
  label: string;
  x: number;
  y: number;
  z: number;
  group?: string;
}

interface Interactive3DBubbleProps {
  title: string;
  subtitle?: string;
  xLabel: string;
  yLabel: string;
  zLabel: string;
  points: Bubble3DPoint[];
  height?: number;
}

export function Interactive3DBubbleChart({
  title,
  subtitle,
  xLabel,
  yLabel,
  zLabel,
  points,
  height = 360,
}: Interactive3DBubbleProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [yaw, setYaw] = useState(0.55);
  const [pitch, setPitch] = useState(0.38);
  const [autoRotate, setAutoRotate] = useState(true);
  const [hovered, setHovered] = useState<{ pt: Bubble3DPoint; mx: number; my: number } | null>(null);
  const dragRef = useRef({ active: false, lastX: 0, lastY: 0 });
  const hitsRef = useRef<Array<{ pt: Bubble3DPoint; cx: number; cy: number; r: number }>>([]);

  useEffect(() => {
    if (!autoRotate) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (!dragRef.current.active) setYaw((y) => y + dt * 0.32);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoRotate]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || points.length === 0) return;

    const width = container.clientWidth || 600;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#FFFFFF');
    bg.addColorStop(1, '#ECEEF2');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const zs = points.map((p) => p.z);
    const minX = Math.min(...xs), maxX = Math.max(...xs) || 1;
    const minY = Math.min(...ys), maxY = Math.max(...ys) || 1;
    const minZ = Math.min(...zs), maxZ = Math.max(...zs) || 1;
    const spanX = Math.max(0.0001, maxX - minX);
    const spanY = Math.max(0.0001, maxY - minY);
    const spanZ = Math.max(0.0001, maxZ - minZ);

    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
    const half = 115;

    const proj = (v: Vec3) => {
      const x1 = v.x * cosY - v.z * sinY;
      const z1 = v.x * sinY + v.z * cosY;
      const y2 = v.y * cosP - z1 * sinP;
      const z2 = v.y * sinP + z1 * cosP;
      const scale = 520 / Math.max(140, 560 + z2);
      return { x: width / 2 + x1 * scale, y: height * 0.56 - y2 * scale, depth: z2, scale };
    };

    // Draw subtle 3D bounding cube wireframe
    const boxVerts: Vec3[] = [
      { x: -half, y: -half * 0.65, z: -half },
      { x: half, y: -half * 0.65, z: -half },
      { x: half, y: -half * 0.65, z: half },
      { x: -half, y: -half * 0.65, z: half },
      { x: -half, y: half * 0.85, z: -half },
      { x: half, y: half * 0.85, z: -half },
      { x: half, y: half * 0.85, z: half },
      { x: -half, y: half * 0.85, z: half },
    ].map((v) => ({ ...v }));
    const bp = boxVerts.map(proj);
    const edges = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    ctx.strokeStyle = 'rgba(28, 28, 28, 0.13)';
    ctx.lineWidth = 1;
    for (const [a, b] of edges) {
      ctx.beginPath();
      ctx.moveTo(bp[a].x, bp[a].y);
      ctx.lineTo(bp[b].x, bp[b].y);
      ctx.stroke();
    }

    // Highlight axis labels
    ctx.font = 'bold 10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#515154';
    ctx.textAlign = 'center';
    ctx.fillText(xLabel, (bp[1].x + bp[2].x) / 2, (bp[1].y + bp[2].y) / 2 + 14);
    ctx.fillText(yLabel, bp[4].x, bp[4].y - 8);
    ctx.fillText(zLabel, bp[3].x - 6, bp[3].y + 14);

    // Group color map (Blinkit green / yellow / complementary accents)
    const palette = ['#0071E3', '#0071E3', '#636366', '#5AC8FA', '#AEAEB2'];
    const groupColors = new Map<string, string>();
    let colorIdx = 0;

    const projected = points.slice(0, 80).map((pt) => {
      const nx = ((pt.x - minX) / spanX) * 2 - 1;
      const ny = ((pt.y - minY) / spanY) * 2 - 1;
      const nz = ((pt.z - minZ) / spanZ) * 2 - 1;
      const grp = pt.group || 'default';
      if (!groupColors.has(grp)) {
        groupColors.set(grp, palette[colorIdx % palette.length]);
        colorIdx += 1;
      }
      const p3 = proj({ x: nx * half * 0.9, y: ny * half * 0.65, z: nz * half * 0.9 });
      const floorP = proj({ x: nx * half * 0.9, y: -half * 0.65, z: nz * half * 0.9 });
      const r = (5.5 + ((pt.z - minZ) / spanZ) * 8) * p3.scale;
      return { pt, p3, floorP, r, color: groupColors.get(grp)! };
    });

    projected.sort((a, b) => b.p3.depth - a.p3.depth);
    const hits: typeof hitsRef.current = [];

    for (const item of projected) {
      const isHov = hovered?.pt === item.pt;
      // Drop line to floor for real 3D spatial perception
      ctx.strokeStyle = 'rgba(28,28,28,0.09)';
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(item.floorP.x, item.floorP.y);
      ctx.lineTo(item.p3.x, item.p3.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Glossy 3D sphere shading
      const grad = ctx.createRadialGradient(
        item.p3.x - item.r * 0.32,
        item.p3.y - item.r * 0.32,
        item.r * 0.12,
        item.p3.x,
        item.p3.y,
        item.r
      );
      grad.addColorStop(0, shadeHex(item.color, 1.45));
      grad.addColorStop(0.7, item.color);
      grad.addColorStop(1, shadeHex(item.color, 0.72));

      ctx.beginPath();
      ctx.arc(item.p3.x, item.p3.y, isHov ? item.r + 3 : item.r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = isHov ? '#1D1D1F' : 'rgba(255,255,255,0.75)';
      ctx.lineWidth = isHov ? 2 : 1;
      ctx.stroke();

      hits.push({ pt: item.pt, cx: item.p3.x, cy: item.p3.y, r: Math.max(10, item.r + 3) });
    }
    hitsRef.current = hits;
  }, [points, yaw, pitch, height, xLabel, yLabel, zLabel, hovered]);

  return (
    <div className="surface-card rounded-2xl overflow-hidden flex flex-col">
      <div className="px-5 py-4 border-b border-[#E5E5EA] flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#EBF3FC] text-[#0071E3] border border-[#BBD6F4]">
              <Move3d className="h-3 w-3" />
              3D Matrix
            </span>
            <h3 className="font-display text-sm sm:text-base font-extrabold text-[#1D1D1F]">
              {title}
            </h3>
          </div>
          {subtitle && <p className="text-xs text-[#6E6E73] mt-0.5">{subtitle}</p>}
        </div>

        <button
          onClick={() => setAutoRotate((a) => !a)}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
            autoRotate
              ? 'bg-[#0071E3] text-white border-[#0071E3]'
              : 'bg-[#F2F2F5] text-[#2C2C2E] border-[#D2D2D7]'
          }`}
        >
          {autoRotate ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          {autoRotate ? 'Pause' : 'Orbit'}
        </button>
      </div>

      <div ref={containerRef} className="relative select-none" style={{ height }}>
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (dragRef.current.active) {
              setYaw((y) => y + (e.clientX - dragRef.current.lastX) * 0.008);
              setPitch((p) =>
                Math.max(0.08, Math.min(1.15, p + (e.clientY - dragRef.current.lastY) * 0.007))
              );
              dragRef.current.lastX = e.clientX;
              dragRef.current.lastY = e.clientY;
              return;
            }
            const rect = e.currentTarget.getBoundingClientRect();
            const mx = e.clientX - rect.left;
            const my = e.clientY - rect.top;
            const match = [...hitsRef.current]
              .reverse()
              .find((h) => Math.hypot(mx - h.cx, my - h.cy) <= h.r);
            setHovered(match ? { pt: match.pt, mx, my } : null);
          }}
          onPointerUp={() => {
            dragRef.current.active = false;
          }}
          onPointerLeave={() => {
            dragRef.current.active = false;
            setHovered(null);
          }}
          className="block w-full h-full cursor-grab active:cursor-grabbing touch-none"
        />

        <div className="pointer-events-none absolute bottom-3 left-4 text-[10.5px] font-semibold text-[#6E6E73] bg-white/90 border border-[#E5E5EA] px-2.5 py-1 rounded-full">
          {xLabel} × {yLabel} × {zLabel}
        </div>

        {hovered && (
          <div
            className="pointer-events-none absolute z-20 rounded-xl bg-white border border-[#D2D2D7] shadow-lg px-3 py-2 text-xs min-w-[155px]"
            style={{
              left: Math.min((containerRef.current?.clientWidth || 500) - 175, Math.max(12, hovered.mx + 14)),
              top: Math.max(12, hovered.my - 64),
            }}
          >
            <div className="font-bold text-[#1D1D1F] truncate">{hovered.pt.label}</div>
            {hovered.pt.group && (
              <div className="text-[10px] font-semibold text-[#0071E3]">{hovered.pt.group}</div>
            )}
            <div className="mt-1 space-y-0.5 font-mono text-[10.5px] text-[#515154]">
              <div>{xLabel}: <strong className="text-[#1D1D1F]">{hovered.pt.x}</strong></div>
              <div>{yLabel}: <strong className="text-[#1D1D1F]">{hovered.pt.y}</strong></div>
              <div>{zLabel}: <strong className="text-[#0071E3]">{hovered.pt.z}</strong></div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
