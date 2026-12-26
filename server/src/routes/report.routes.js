import { Router } from 'express';
import {
  createReport,
  deleteReport,
  exportReport,
  generateReportSchema,
  getReport,
  getReports,
  getSharedReport,
  shareReportSchema,
  updateSharing,
} from '../controllers/report.controller.js';
import { protect, requireDB } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

// Public read-only share endpoint (no login required, requires explicit isPublic: true)
router.get('/shared/:token', requireDB, getSharedReport);

// Private routes
router.use(requireDB, protect);

router.post('/generate', validate(generateReportSchema), createReport);
router.get('/', getReports);
router.get('/:id', getReport);
router.post('/:id/share', validate(shareReportSchema), updateSharing);
router.get('/:id/export', exportReport);
router.delete('/:id', deleteReport);

export default router;
