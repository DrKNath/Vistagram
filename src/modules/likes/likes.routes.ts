import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { likePost, unlikePost } from './likes.controller.js';

// Monté sur `/api/posts/:id/like` : mergeParams pour lire `:id`.
export const likesRouter = Router({ mergeParams: true });

likesRouter.post('/', requireAuth, likePost);
likesRouter.delete('/', requireAuth, unlikePost);
