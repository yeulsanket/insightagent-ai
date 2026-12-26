import type { ChartSpec } from './agent';

export interface ReportSection {
  heading: string;
  body: string;
  bullets: string[];
}

export interface DatasetSnapshot {
  name: string;
  rowCount: number;
  columnCount: number;
  version: number;
  fileType: string;
  qualityScore: number;
  completeness: number;
  uniqueness: number;
  validity: number;
  duplicateRows: number;
  totalNullCells: number;
  totalOutliers: number;
}

export interface ReportSummary {
  id: string;
  datasetId: string;
  title: string;
  datasetSnapshot: DatasetSnapshot;
  isPublic: boolean;
  shareToken: string | null;
  viewCount: number;
  mode: 'gemini' | 'deterministic-fallback';
  createdAt: string;
  updatedAt: string;
}

export interface ReportDetail extends ReportSummary {
  sessionId?: string | null;
  executiveSummary: string;
  sections: ReportSection[];
  keyInsights: string[];
  recommendations: string[];
  charts: ChartSpec[];
}
