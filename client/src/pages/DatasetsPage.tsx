import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpRight,
  Download,
  FileSpreadsheet,
  Loader2,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { QualityRing } from '../components/QualityRing';
import { api, extractApiError } from '../lib/api';
import type { ApiResponse } from '../types/auth';
import type { DatasetDetail, DatasetSummary } from '../types/dataset';

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function downloadSampleCsv() {
  const sample = [
    'order_date,region,category,product,units_sold,unit_price,revenue,customer_rating,discount_pct',
    '2026-01-05,West,Electronics,Wireless Mouse,12,25,300,4.5,5',
    '2026-01-06,East,Electronics,Mechanical Keyboard,8,85,680,4.8,10',
    '2026-01-07,North,Home,Air Purifier,4,190,760,4.6,0',
    '2026-01-08,South,Office,Ergonomic Chair,3,260,780,4.7,5',
    '2026-01-08,South,Office,Ergonomic Chair,3,260,780,4.7,5',
    '2026-01-10,West,Electronics,USB-C Hub,18,40,720,4.2,10',
    '2026-01-11,East,Home,Smart Lamp,10,48,480,,5',
    '2026-01-12,North,Office,Standing Desk,2,450,900,4.9,15',
    '2026-01-13,West,Electronics,4K Monitor,5,320,1600,4.8,5',
    '2026-01-14,South,Home,Coffee Maker,7,95,665,4.1,10',
    '2026-01-15,East,Electronics,Noise Cancel Headset,6,180,1080,4.7,5',
    '2026-01-16,North,Electronics,Laptop Stand,22,35,770,4.4,0',
    '2026-01-18,West,Office,Whiteboard,,120,480,3.9,5',
    '2026-01-19,South,Electronics,Enterprise Server,1,4200,4200,5.0,0',
    '2026-01-20,East,Office,Desk Organizer,30,18,540,4.3,10',
    '2026-01-21,North,Home,Water Filter,9,65,585,4.5,5',
    '2026-01-22,West,Electronics,Webcam HD,14,55,770,4.0,10',
    '2026-01-23,South,Office,File Cabinet,3,175,525,4.2,0',
    '2026-01-24,East,Home,Blender Pro,8,70,560,4.4,5',
    '2026-01-25,North,Electronics,Tablet 10in,5,290,1450,4.6,10',
  ].join('\n');

  const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'sample_sales_data.csv';
  a.click();
  URL.revokeObjectURL(url);
}

export function DatasetsPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [datasets, setDatasets] = useState<DatasetSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchDatasets = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get<ApiResponse<{ datasets: DatasetSummary[] }>>('/datasets');
      setDatasets(data.data.datasets);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDatasets();
  }, [fetchDatasets]);

  const handleUpload = async (file: File) => {
    setError(null);
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!ext || !['csv', 'xlsx', 'json'].includes(ext)) {
      setError('Unsupported file format. Please upload a .csv, .xlsx, or .json file.');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const { data } = await api.post<ApiResponse<{ dataset: DatasetDetail }>>(
        '/datasets/upload',
        formData,
        {
          headers: { 'Content-Type': 'multipart/form-data' },
        }
      );

      navigate(`/datasets/${data.data.dataset.id}`);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleUpload(file);
  };

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Delete "${name}" and all its stored rows?`)) return;
    setDeletingId(id);
    setError(null);
    try {
      await api.delete(`/datasets/${id}`);
      setDatasets((prev) => prev.filter((d) => d.id !== id));
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#1D1D1F]">
              Datasets
            </h2>
            <p className="text-sm text-[#6E6E73] mt-1">
              Upload CSV, Excel, or JSON files for instant profiling, outlier detection, and
              cleaning.
            </p>
          </div>
          <button
            onClick={downloadSampleCsv}
            className="btn-yellow inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-bold cursor-pointer shrink-0"
          >
            <Download className="h-4 w-4" />
            Sample Sales CSV
          </button>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Drag & Drop Upload Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => !uploading && fileInputRef.current?.click()}
          className={`rounded-3xl border-2 border-dashed p-9 sm:p-12 text-center transition-all cursor-pointer ${
            isDragging
              ? 'border-[#0071E3] bg-[#EBF3FC] scale-[1.01]'
              : 'border-[#C7C7CC] bg-white hover:border-[#0071E3] hover:bg-[#F7F7FA]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleUpload(file);
            }}
          />

          <div className="mx-auto h-14 w-14 rounded-2xl bg-[#1D1D1F] border border-[#3A3A3C] flex items-center justify-center mb-4 shadow-sm">
            {uploading ? (
              <Loader2 className="h-7 w-7 text-white animate-spin" />
            ) : (
              <UploadCloud className="h-7 w-7 text-white" />
            )}
          </div>

          <h3 className="font-display text-base font-extrabold text-[#1D1D1F]">
            {uploading ? 'Uploading & running Auto EDA...' : 'Drop your dataset here, or browse'}
          </h3>
          <p className="text-xs text-[#6E6E73] mt-1.5">
            Supports <span className="font-mono font-semibold text-[#1D1D1F]">.csv</span>,{' '}
            <span className="font-mono font-semibold text-[#1D1D1F]">.xlsx</span>,{' '}
            <span className="font-mono font-semibold text-[#1D1D1F]">.json</span> — max 25 MB. Raw
            files archived safely in MongoDB GridFS.
          </p>
        </div>

        {/* Datasets Grid */}
        <section className="space-y-3">
          <h3 className="text-xs font-bold text-[#6E6E73] uppercase tracking-wider">
            Your Datasets ({datasets.length})
          </h3>

          {loading ? (
            <div className="surface-card rounded-2xl p-12 flex items-center justify-center gap-2.5 text-[#6E6E73] text-sm">
              <Loader2 className="h-5 w-5 animate-spin text-[#0071E3]" />
              Loading datasets...
            </div>
          ) : datasets.length === 0 ? (
            <div className="surface-card rounded-2xl p-12 text-center">
              <FileSpreadsheet className="h-10 w-10 text-[#AEAEB2] mx-auto mb-3" />
              <p className="text-sm font-bold text-[#2C2C2E]">No datasets uploaded yet</p>
              <p className="text-xs text-[#6E6E73] mt-1">
                Download the Sample Sales CSV above and drop it in to test Auto EDA instantly.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {datasets.map((ds) => (
                <div
                  key={ds.id}
                  className="surface-card surface-card-hover rounded-2xl p-5 flex flex-col gap-4 group"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        to={`/datasets/${ds.id}`}
                        className="font-display text-base font-extrabold text-[#1D1D1F] group-hover:text-[#0071E3] transition truncate block"
                      >
                        {ds.name}
                      </Link>
                      <p className="text-[11px] text-[#6E6E73] truncate mt-1 font-mono">
                        {ds.originalFilename} · {formatBytes(ds.fileSizeBytes)}
                      </p>
                    </div>
                    <QualityRing score={ds.qualityScore} size={46} strokeWidth={4} />
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-[#F5F5F7] border border-[#E5E5EA] p-2">
                      <div className="text-sm font-extrabold text-[#1D1D1F] tabular-nums">
                        {ds.rowCount.toLocaleString()}
                      </div>
                      <div className="text-[10px] text-[#6E6E73] font-semibold uppercase">Rows</div>
                    </div>
                    <div className="rounded-xl bg-[#F5F5F7] border border-[#E5E5EA] p-2">
                      <div className="text-sm font-extrabold text-[#1D1D1F] tabular-nums">
                        {ds.columnCount}
                      </div>
                      <div className="text-[10px] text-[#6E6E73] font-semibold uppercase">Cols</div>
                    </div>
                    <div className="rounded-xl bg-[#F0F1F5] border border-[#D2D2D7] p-2">
                      <div className="text-sm font-extrabold text-[#1D1D1F]">v{ds.version}</div>
                      <div className="text-[10px] text-[#515154] font-semibold uppercase">Ver</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#E5E5EA]">
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="uppercase font-mono font-bold px-1.5 py-0.5 rounded bg-[#F2F2F5] text-[#2C2C2E] border border-[#D2D2D7]">
                        {ds.fileType}
                      </span>
                      {ds.duplicateRows > 0 && (
                        <span className="text-amber-700 font-semibold">{ds.duplicateRows} dups</span>
                      )}
                      {ds.totalNullCells > 0 && (
                        <span className="text-red-600 font-semibold">{ds.totalNullCells} nulls</span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleDelete(ds.id, ds.name)}
                        disabled={deletingId === ds.id}
                        className="p-1.5 rounded-lg text-[#86868B] hover:text-red-600 hover:bg-red-50 transition cursor-pointer disabled:opacity-50"
                        title="Delete dataset"
                      >
                        {deletingId === ds.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </button>
                      <Link
                        to={`/datasets/${ds.id}`}
                        className="btn-primary inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold"
                      >
                        Explore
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
