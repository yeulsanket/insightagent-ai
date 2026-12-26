import { Router } from 'express';
import {
  detectRelationships,
  evaluateMeasure,
  getModel,
  getModels,
  updateModel,
} from '../controllers/powerbi.controller.js';
import { protect, requireDB } from '../middleware/auth.js';

const router = Router();

router.use(requireDB, protect);

router.get('/', getModels);
router.get('/:id', getModel);
router.put('/:id', updateModel);
router.post('/:id/auto-relationships', detectRelationships);
router.post('/:id/evaluate', evaluateMeasure);

export default router;
