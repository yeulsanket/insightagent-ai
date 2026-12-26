import { Router } from 'express';
import {
  applyCleaning,
  exportCsv,
  getDataset,
  getDatasets,
  getRows,
  removeDataset,
  uploadDataset,
} from '../controllers/dataset.controller.js';
import { protect, requireDB } from '../middleware/auth.js';
import { uploadSingleDataset } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import { cleanDatasetSchema, rowsQuerySchema } from '../validators/dataset.validators.js';
import { AppError } from '../middleware/errorHandler.js';

const router = Router();

// Express 5 req.query is read-only getter — store parsed query safely on req.validatedQuery
function validateQuery(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'query',
        message: issue.message,
      }));
      return next(new AppError('Invalid query parameters', 400, 'VALIDATION_ERROR', details));
    }
    req.validatedQuery = result.data;
    next();
  };
}

router.use(requireDB, protect);

router.post('/upload', uploadSingleDataset, uploadDataset);
router.get('/', getDatasets);
router.get('/:id', getDataset);
router.get('/:id/rows', validateQuery(rowsQuerySchema), getRows);
router.post('/:id/clean', validate(cleanDatasetSchema), applyCleaning);
router.get('/:id/export', exportCsv);
router.delete('/:id', removeDataset);

export default router;
