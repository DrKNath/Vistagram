import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { getNotifications, patchMarkAsRead } from './notifications.controller.js';

export const notificationsRouter = Router();

notificationsRouter.get('/', requireAuth, getNotifications);
notificationsRouter.patch('/:id/read', requireAuth, patchMarkAsRead);
