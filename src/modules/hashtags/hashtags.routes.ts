import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { getHashtagPosts, getSearch, getTrending } from './hashtags.controller.js';

export const hashtagsRouter = Router();

// Les chemins littéraux précèdent `/:name/posts`.
hashtagsRouter.get('/trending', requireAuth, getTrending);
hashtagsRouter.get('/search', requireAuth, getSearch);
hashtagsRouter.get('/:name/posts', requireAuth, getHashtagPosts);
