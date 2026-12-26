import { Router } from 'express';
import { register, login, refresh, logout, getMe } from '../controllers/auth.controller.js';
import { protect, requireDB } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { authRateLimiter } from '../middleware/rateLimiter.js';
import { registerSchema, loginSchema } from '../validators/auth.validators.js';

const router = Router();

router.post('/register', authRateLimiter, requireDB, validate(registerSchema), register);
router.post('/login', authRateLimiter, requireDB, validate(loginSchema), login);
router.post('/refresh', authRateLimiter, requireDB, refresh);
router.post('/logout', logout);
router.get('/me', requireDB, protect, getMe);

export default router;
