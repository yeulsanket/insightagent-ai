import { Router } from 'express';
import { getMetrics } from '../controllers/metrics.controller.js';
import { protect, requireDB } from '../middleware/auth.js';

const router = Router();

router.get('/', requireDB, protect, getMetrics);

export default router;
