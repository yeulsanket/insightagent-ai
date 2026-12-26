import { Router } from 'express';
import {
  analyzeStream,
  deleteSession,
  getRun,
  getSession,
  listRuns,
  listSessions,
} from '../controllers/agent.controller.js';
import { protect, requireDB } from '../middleware/auth.js';
import { aiRateLimiter } from '../middleware/rateLimiter.js';

const router = Router();

router.use(requireDB, protect);

router.post('/analyze', aiRateLimiter, analyzeStream);
router.get('/sessions', listSessions);
router.get('/sessions/:id', getSession);
router.delete('/sessions/:id', deleteSession);
router.get('/runs', listRuns);
router.get('/runs/:id', getRun);

export default router;
