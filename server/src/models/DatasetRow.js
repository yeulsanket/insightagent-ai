import mongoose from 'mongoose';

const datasetRowSchema = new mongoose.Schema(
  {
    datasetId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Dataset',
      required: true,
      index: true,
    },
    rowIndex: {
      type: Number,
      required: true,
    },
    data: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
  },
  {
    versionKey: false,
    timestamps: false,
  }
);

// Compound index for fast paginated row queries
datasetRowSchema.index({ datasetId: 1, rowIndex: 1 });

export const DatasetRow = mongoose.model('DatasetRow', datasetRowSchema, 'dataset_rows');
