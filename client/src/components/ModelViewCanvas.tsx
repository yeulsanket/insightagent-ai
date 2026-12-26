import { useRef, useState } from 'react';
import {
  Calendar,
  Hash,
  KeyRound,
  Link2,
  Plus,
  Sigma,
  Sparkles,
  Trash2,
  Type,
} from 'lucide-react';
import type { DatasetDetail } from '../types/dataset';
import type { Cardinality, DataModel, Relationship } from '../types/powerbi';

interface ModelViewCanvasProps {
  model: DataModel;
  datasetsMap: Record<string, DatasetDetail>;
  onUpdateModel: (next: DataModel) => void;
  onAutoDetect: () => void;
  autoDetecting: boolean;
}

const CARD_W = 246;
const HEADER_H = 44;

function colIcon(type: string) {
  if (type === 'numeric') return <Hash className="h-3 w-3 text-[#0071E3] shrink-0" />;
  if (type === 'date') return <Calendar className="h-3 w-3 text-[#6E6E73] shrink-0" />;
  return <Type className="h-3 w-3 text-[#86868B] shrink-0" />;
}

export function ModelViewCanvas({
  model,
  datasetsMap,
  onUpdateModel,
  onAutoDetect,
  autoDetecting,
}: ModelViewCanvasProps) {
  const dragRef = useRef<{
    tableId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const [showRelForm, setShowRelForm] = useState(false);
  const [selectedRelId, setSelectedRelId] = useState<string | null>(null);
  const [fromTableId, setFromTableId] = useState(model.tables[0]?.datasetId || '');
  const [fromColumn, setFromColumn] = useState('');
  const [toTableId, setToTableId] = useState(model.tables[1]?.datasetId || model.tables[0]?.datasetId || '');
  const [toColumn, setToColumn] = useState('');
  const [cardinality, setCardinality] = useState<Cardinality>('*:1');
  const [crossFilter, setCrossFilter] = useState<'single' | 'both'>('single');

  const fromDs = datasetsMap[fromTableId];
  const toDs = datasetsMap[toTableId];

  const handlePointerDown = (e: React.PointerEvent, tableId: string, posX: number, posY: number) => {
    e.stopPropagation();
    dragRef.current = {
      tableId,
      startX: e.clientX,
      startY: e.clientY,
      origX: posX,
      origY: posY,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const { tableId, startX, startY, origX, origY } = dragRef.current;
    const nextX = Math.max(16, Math.round(origX + (e.clientX - startX)));
    const nextY = Math.max(16, Math.round(origY + (e.clientY - startY)));
    onUpdateModel({
      ...model,
      tables: model.tables.map((t) =>
        t.datasetId === tableId ? { ...t, posX: nextX, posY: nextY } : t
      ),
    });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleCreateRelationship = () => {
    if (!fromTableId || !toTableId || !fromColumn || !toColumn) return;
    if (fromTableId === toTableId && fromColumn === toColumn) return;
    const newRel: Relationship = {
      id: crypto.randomUUID(),
      fromTableId,
      fromColumn,
      toTableId,
      toColumn,
      cardinality,
      crossFilter,
      isActive: true,
    };
    onUpdateModel({ ...model, relationships: [...model.relationships, newRel] });
    setShowRelForm(false);
    setFromColumn('');
    setToColumn('');
  };

  const toggleRelActive = (id: string) => {
    onUpdateModel({
      ...model,
      relationships: model.relationships.map((r) =>
        r.id === id ? { ...r, isActive: !r.isActive } : r
      ),
    });
  };

  const deleteRel = (id: string) => {
    onUpdateModel({
      ...model,
      relationships: model.relationships.filter((r) => r.id !== id),
    });
    if (selectedRelId === id) setSelectedRelId(null);
  };

  // Compute curved SVG Bézier connectors between table cards
  const getAnchor = (tableId: string, colName: string, side: 'left' | 'right') => {
    const node = model.tables.find((t) => t.datasetId === tableId);
    const ds = datasetsMap[tableId];
    if (!node || !ds) return { x: 0, y: 0 };
    const colIdx = Math.max(
      0,
      ds.columns.findIndex((c) => c.name === colName)
    );
    const y = node.posY + HEADER_H + 18 + Math.min(colIdx, 7) * 26;
    const x = side === 'right' ? node.posX + CARD_W : node.posX;
    return { x, y };
  };

  return (
    <div className="space-y-3">
      {/* Model View Toolbar */}
      <div className="surface-card rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onAutoDetect}
            disabled={autoDetecting || model.tables.length < 2}
            className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {autoDetecting ? 'Detecting...' : 'Auto-Detect Relationships'}
          </button>
          <button
            onClick={() => setShowRelForm((s) => !s)}
            disabled={model.tables.length === 0}
            className="btn-yellow inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Manage / New Relationship
          </button>
        </div>

        <div className="text-xs text-[#6E6E73] font-mono">
          {model.tables.length} table(s) · {model.relationships.length} relationship(s) · Drag cards
          to arrange star schema
        </div>
      </div>

      {/* Create Relationship Form */}
      {showRelForm && (
        <div className="surface-card rounded-2xl p-4 grid grid-cols-1 md:grid-cols-6 gap-2.5 items-end">
          <div>
            <label className="block text-[10.5px] font-semibold text-[#6E6E73] mb-1">
              From Table
            </label>
            <select
              value={fromTableId}
              onChange={(e) => {
                setFromTableId(e.target.value);
                setFromColumn('');
              }}
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#F5F5F7] border border-[#D2D2D7] text-xs"
            >
              {model.tables.map((t) => (
                <option key={t.datasetId} value={t.datasetId}>
                  {t.alias}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10.5px] font-semibold text-[#6E6E73] mb-1">Column</label>
            <select
              value={fromColumn}
              onChange={(e) => setFromColumn(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#F5F5F7] border border-[#D2D2D7] text-xs"
            >
              <option value="">Select column</option>
              {(fromDs?.columns || []).map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10.5px] font-semibold text-[#6E6E73] mb-1">
              To Table
            </label>
            <select
              value={toTableId}
              onChange={(e) => {
                setToTableId(e.target.value);
                setToColumn('');
              }}
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#F5F5F7] border border-[#D2D2D7] text-xs"
            >
              {model.tables.map((t) => (
                <option key={t.datasetId} value={t.datasetId}>
                  {t.alias}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10.5px] font-semibold text-[#6E6E73] mb-1">Column</label>
            <select
              value={toColumn}
              onChange={(e) => setToColumn(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#F5F5F7] border border-[#D2D2D7] text-xs"
            >
              <option value="">Select column</option>
              {(toDs?.columns || []).map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-1.5">
            <select
              value={cardinality}
              onChange={(e) => setCardinality(e.target.value as Cardinality)}
              className="w-1/2 px-2 py-1.5 rounded-lg bg-[#F5F5F7] border border-[#D2D2D7] text-xs font-mono"
            >
              <option value="*:1">*:1</option>
              <option value="1:*">1:*</option>
              <option value="1:1">1:1</option>
              <option value="*:*">*:*</option>
            </select>
            <select
              value={crossFilter}
              onChange={(e) => setCrossFilter(e.target.value as 'single' | 'both')}
              className="w-1/2 px-2 py-1.5 rounded-lg bg-[#F5F5F7] border border-[#D2D2D7] text-xs"
            >
              <option value="single">Single</option>
              <option value="both">Both</option>
            </select>
          </div>
          <button
            onClick={handleCreateRelationship}
            className="btn-primary py-1.5 px-3 rounded-lg text-xs font-semibold cursor-pointer"
          >
            Create Link
          </button>
        </div>
      )}

      {/* Draggable Star-Schema ER Canvas */}
      <div
        className="relative w-full h-[540px] rounded-2xl border border-[#D2D2D7] overflow-auto"
        style={{
          backgroundColor: '#F2F3F6',
          backgroundImage: 'radial-gradient(#C7C7CC 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      >
        <div className="relative min-w-[980px] min-h-[540px]">
          {/* SVG Curved Relationship Connectors */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ minWidth: 1100, minHeight: 620 }}>
            {model.relationships.map((rel) => {
              const nodeA = model.tables.find((t) => t.datasetId === rel.fromTableId);
              const nodeB = model.tables.find((t) => t.datasetId === rel.toTableId);
              if (!nodeA || !nodeB) return null;
              const aLeft = nodeA.posX <= nodeB.posX;
              const p1 = getAnchor(rel.fromTableId, rel.fromColumn, aLeft ? 'right' : 'left');
              const p2 = getAnchor(rel.toTableId, rel.toColumn, aLeft ? 'left' : 'right');
              const dx = Math.max(50, Math.abs(p2.x - p1.x) * 0.45);
              const c1x = aLeft ? p1.x + dx : p1.x - dx;
              const c2x = aLeft ? p2.x - dx : p2.x + dx;
              const mx = (p1.x + p2.x) / 2;
              const my = (p1.y + p2.y) / 2;
              const selected = selectedRelId === rel.id;
              return (
                <g
                  key={rel.id}
                  className="pointer-events-auto cursor-pointer"
                  onClick={() => setSelectedRelId(selected ? null : rel.id)}
                >
                  <path
                    d={`M ${p1.x} ${p1.y} C ${c1x} ${p1.y}, ${c2x} ${p2.y}, ${p2.x} ${p2.y}`}
                    fill="none"
                    stroke={selected ? '#0071E3' : rel.isActive ? '#1D1D1F' : '#AEAEB2'}
                    strokeWidth={selected ? 3 : 2}
                    strokeDasharray={rel.isActive ? undefined : '6 4'}
                  />
                  <circle cx={p1.x} cy={p1.y} r={4} fill="#0071E3" />
                  <circle cx={p2.x} cy={p2.y} r={4} fill="#1D1D1F" />
                  <rect
                    x={mx - 22}
                    y={my - 11}
                    width={44}
                    height={22}
                    rx={11}
                    fill={selected ? '#0071E3' : '#FFFFFF'}
                    stroke={selected ? '#0071E3' : '#D2D2D7'}
                  />
                  <text
                    x={mx}
                    y={my + 4}
                    textAnchor="middle"
                    fontSize={10}
                    fontFamily="monospace"
                    fontWeight="bold"
                    fill={selected ? '#FFFFFF' : '#1D1D1F'}
                  >
                    {rel.cardinality}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Draggable Table Cards */}
          {model.tables.map((node) => {
            const ds = datasetsMap[node.datasetId];
            if (!ds) return null;
            const tableMeasures = model.measures.filter((m) => m.tableId === node.datasetId);
            const tableCalcs = model.calculatedColumns.filter((c) => c.tableId === node.datasetId);
            const keyCols = new Set(
              model.relationships.flatMap((r) => [
                r.fromTableId === node.datasetId ? r.fromColumn : '',
                r.toTableId === node.datasetId ? r.toColumn : '',
              ])
            );

            return (
              <div
                key={node.datasetId}
                style={{ left: node.posX, top: node.posY, width: CARD_W }}
                className="absolute rounded-xl bg-white border border-[#D2D2D7] shadow-md overflow-hidden select-none"
              >
                <div
                  onPointerDown={(e) => handlePointerDown(e, node.datasetId, node.posX, node.posY)}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  className="px-3 py-2.5 bg-[#1D1D1F] text-white cursor-grab active:cursor-grabbing flex items-center justify-between gap-2"
                >
                  <span className="text-xs font-semibold truncate">{node.alias}</span>
                  <span className="text-[10px] font-mono text-[#AEAEB2] shrink-0">
                    {ds.rowCount}r
                  </span>
                </div>

                <div className="max-h-[240px] overflow-y-auto divide-y divide-[#F0F1F4]">
                  {ds.columns.slice(0, 12).map((col) => (
                    <div
                      key={col.name}
                      className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11.5px] hover:bg-[#F5F5F7]"
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        {keyCols.has(col.name) ? (
                          <KeyRound className="h-3 w-3 text-[#0071E3] shrink-0" />
                        ) : (
                          colIcon(col.inferredType)
                        )}
                        <span className="truncate text-[#1D1D1F]">{col.name}</span>
                      </span>
                      <span className="text-[9.5px] font-mono text-[#86868B] uppercase shrink-0">
                        {col.inferredType.slice(0, 3)}
                      </span>
                    </div>
                  ))}
                  {tableCalcs.map((c) => (
                    <div
                      key={c.id}
                      className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11.5px] bg-[#F5F5F7]"
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[10px] font-mono font-bold text-[#6E6E73]">fx</span>
                        <span className="truncate text-[#1D1D1F] font-medium">{c.name}</span>
                      </span>
                      <span className="text-[9.5px] font-mono text-[#6E6E73]">calc</span>
                    </div>
                  ))}
                  {tableMeasures.map((m) => (
                    <div
                      key={m.id}
                      className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11.5px] bg-[#EBF3FC]"
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <Sigma className="h-3 w-3 text-[#0071E3] shrink-0" />
                        <span className="truncate text-[#005BB5] font-semibold">{m.name}</span>
                      </span>
                      <span className="text-[9.5px] font-mono text-[#0071E3]">DAX</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          {model.tables.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-[#6E6E73]">
              Upload at least one dataset to start building your Star Schema model.
            </div>
          )}
        </div>
      </div>

      {/* Relationships List Bar */}
      {model.relationships.length > 0 && (
        <div className="surface-card rounded-2xl p-3 flex flex-wrap gap-2">
          {model.relationships.map((rel) => {
            const nameA = datasetsMap[rel.fromTableId]?.name || 'Table A';
            const nameB = datasetsMap[rel.toTableId]?.name || 'Table B';
            return (
              <div
                key={rel.id}
                className={`inline-flex items-center gap-2 text-[11.5px] px-3 py-1.5 rounded-full border ${
                  rel.isActive
                    ? 'bg-white border-[#D2D2D7] text-[#1D1D1F]'
                    : 'bg-[#F5F5F7] border-[#E5E5EA] text-[#86868B]'
                }`}
              >
                <Link2 className="h-3 w-3 text-[#0071E3]" />
                <span className="font-mono text-[11px]">
                  {nameA}.{rel.fromColumn} <strong>{rel.cardinality}</strong> {nameB}.{rel.toColumn}
                </span>
                <button
                  onClick={() => toggleRelActive(rel.id)}
                  className="text-[10px] font-semibold text-[#0071E3] cursor-pointer hover:underline"
                >
                  {rel.isActive ? 'Active' : 'Inactive'}
                </button>
                <button
                  onClick={() => deleteRel(rel.id)}
                  className="text-[#86868B] hover:text-[#D93025] cursor-pointer"
                  title="Delete relationship"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
