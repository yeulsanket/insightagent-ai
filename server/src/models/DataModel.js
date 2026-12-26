import mongoose from 'mongoose';

const tableNodeSchema = new mongoose.Schema(
  {
    datasetId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Dataset',
      required: true,
    },
    alias: { type: String, required: true, trim: true },
    posX: { type: Number, default: 60 },
    posY: { type: Number, default: 60 },
  },
  { _id: false }
);

const relationshipSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    fromTableId: { type: String, required: true },
    fromColumn: { type: String, required: true },
    toTableId: { type: String, required: true },
    toColumn: { type: String, required: true },
    cardinality: {
      type: String,
      enum: ['1:1', '1:*', '*:1', '*:*'],
      default: '*:1',
    },
    crossFilter: {
      type: String,
      enum: ['single', 'both'],
      default: 'single',
    },
    isActive: { type: Boolean, default: true },
  },
  { _id: false }
);

const measureSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    tableId: { type: String, required: true },
    expression: { type: String, required: true, trim: true },
    format: {
      type: String,
      enum: ['number', 'currency', 'percent'],
      default: 'number',
    },
  },
  { _id: false }
);

const calculatedColumnSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    tableId: { type: String, required: true },
    expression: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const visualSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    type: {
      type: String,
      enum: ['kpi', 'bar', 'column', 'line', 'area', 'pie', 'scatter', 'table', 'bar3d'],
      required: true,
    },
    title: { type: String, required: true },
    tableId: { type: String, required: true },
    xField: { type: String, default: '' },
    yField: { type: String, default: '' },
    agg: {
      type: String,
      enum: ['sum', 'avg', 'count', 'min', 'max', 'distinct'],
      default: 'sum',
    },
    measureId: { type: String, default: null },
    span: { type: Number, enum: [1, 2, 3], default: 1 },
  },
  { _id: false }
);

const pageSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    slicers: { type: [String], default: [] },
    visuals: { type: [visualSchema], default: [] },
  },
  { _id: false }
);

const dataModelSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
      default: 'Main BI Workspace',
    },
    tables: { type: [tableNodeSchema], default: [] },
    relationships: { type: [relationshipSchema], default: [] },
    measures: { type: [measureSchema], default: [] },
    calculatedColumns: { type: [calculatedColumnSchema], default: [] },
    pages: { type: [pageSchema], default: [] },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        ret.ownerId = ret.ownerId?.toString?.() || ret.ownerId;
        if (Array.isArray(ret.tables)) {
          ret.tables = ret.tables.map((t) => ({
            ...t,
            datasetId: t.datasetId?.toString?.() || t.datasetId,
          }));
        }
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

dataModelSchema.index({ ownerId: 1, updatedAt: -1 });

export const DataModel = mongoose.model('DataModel', dataModelSchema, 'data_models');
