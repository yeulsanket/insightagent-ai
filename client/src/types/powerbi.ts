export interface TableNode {
  datasetId: string;
  alias: string;
  posX: number;
  posY: number;
}

export type Cardinality = '1:1' | '1:*' | '*:1' | '*:*';

export interface Relationship {
  id: string;
  fromTableId: string;
  fromColumn: string;
  toTableId: string;
  toColumn: string;
  cardinality: Cardinality;
  crossFilter: 'single' | 'both';
  isActive: boolean;
}

export interface DaxMeasure {
  id: string;
  name: string;
  tableId: string;
  expression: string;
  format: 'number' | 'currency' | 'percent';
}

export interface CalculatedColumn {
  id: string;
  name: string;
  tableId: string;
  expression: string;
}

export type VisualType =
  | 'kpi'
  | 'bar'
  | 'column'
  | 'line'
  | 'area'
  | 'pie'
  | 'scatter'
  | 'table'
  | 'bar3d';

export type AggType = 'sum' | 'avg' | 'count' | 'min' | 'max' | 'distinct';

export interface VisualConfig {
  id: string;
  type: VisualType;
  title: string;
  tableId: string;
  xField: string;
  yField: string;
  agg: AggType;
  measureId?: string | null;
  span: 1 | 2 | 3;
}

export interface ReportPageConfig {
  id: string;
  name: string;
  slicers: string[];
  visuals: VisualConfig[];
}

export interface DataModel {
  id: string;
  name: string;
  tables: TableNode[];
  relationships: Relationship[];
  measures: DaxMeasure[];
  calculatedColumns: CalculatedColumn[];
  pages: ReportPageConfig[];
  updatedAt?: string;
}
