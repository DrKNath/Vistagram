import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { register, login, logout, me } from './auth.controller.js';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { forgotPassword, resetPassword } from './password-reset.js';

export const authRouter = Router();

const authRateLimitOptions = {
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { status: 'ERROR', errors: ['Trop de tentatives. Réessaie plus tard.'] },
} as const;

authRouter.post('/register', rateLimit(authRateLimitOptions), register);
authRouter.post('/login', rateLimit({ ...authRateLimitOptions, skipSuccessfulRequests: true }), login);
authRouter.post('/forgot-password', rateLimit(authRateLimitOptions), forgotPassword);
authRouter.post('/reset-password', rateLimit(authRateLimitOptions), resetPassword);
authRouter.post('/logout', logout);
authRouter.get('/me', requireAuth, me);
