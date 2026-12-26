export type InferredColumnType = 'numeric' | 'date' | 'boolean' | 'categorical' | 'text';

export interface TopValue {
  value: string;
  count: number;
  percent: number;
}

export interface HistogramBin {
  label: string;
  min: number;
  max: number;
  count: number;
}

export interface ColumnProfile {
  name: string;
  inferredType: InferredColumnType;
  nullCount: number;
  nullPercent: number;
  uniqueCount: number;
  sampleValues: unknown[];
  stats?: {
    min?: number;
    max?: number;
    mean?: number;
    median?: number;
    stdDev?: number;
    q1?: number;
    q3?: number;
    iqr?: number;
    outlierCount?: number;
    topValues?: TopValue[];
    histogram?: HistogramBin[];
  };
}

export interface QualityIssue {
  severity: 'high' | 'medium' | 'low';
  column: string | null;
  message: string;
  recommendation: string;
}

export interface DatasetQuality {
  score: number;
  completeness: number;
  uniqueness: number;
  validity: number;
  duplicateRows: number;
  totalNullCells: number;
  totalOutliers: number;
  issues: QualityIssue[];
}

export interface CorrelationPair {
  colA: string;
  colB: string;
  value: number;
}

export interface CleaningLogEntry {
  action: string;
  column: string | null;
  value: unknown;
  affectedRows: number;
  note: string;
  timestamp: string;
}

export interface DatasetDetail {
  id: string;
  name: string;
  originalFilename: string;
  fileType: 'csv' | 'xlsx' | 'json';
  fileSizeBytes: number;
  gridFsFileId?: string;
  rowCount: number;
  columnCount: number;
  truncated: boolean;
  columns: ColumnProfile[];
  quality: DatasetQuality;
  correlations: {
    labels: string[];
    matrix: number[][];
    topPairs: CorrelationPair[];
  };
  version: number;
  cleaningLog: CleaningLogEntry[];
  status: 'ready' | 'failed';
  createdAt: string;
  updatedAt: string;
}

export interface DatasetSummary {
  id: string;
  name: string;
  originalFilename: string;
  fileType: 'csv' | 'xlsx' | 'json';
  fileSizeBytes: number;
  rowCount: number;
  columnCount: number;
  truncated: boolean;
  qualityScore: number;
  duplicateRows: number;
  totalNullCells: number;
  totalOutliers: number;
  version: number;
  status: 'ready' | 'failed';
  createdAt: string;
  updatedAt: string;
}

export interface DatasetRowsResponse {
  columns: string[];
  rows: Array<Record<string, unknown> & { __rowIndex: number }>;
  pagination: {
    page: number;
    limit: number;
    totalRows: number;
    totalPages: number;
  };
}
