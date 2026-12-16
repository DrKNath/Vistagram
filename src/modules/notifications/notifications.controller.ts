import type { Request, Response } from 'express';
import { listNotifications } from './notifications.js';
import { LIST_LIMIT, parsePositiveInt } from './notifications.validation.js';

/** `GET /api/notifications?limit=20` — notifications du compte connecté, les plus récentes d'abord. */
export async function getNotifications(req: Request, res: Response) {
    const limit = parsePositiveInt(req.query.limit, LIST_LIMIT.fallback, LIST_LIMIT.max);

    try {
        const notifications = await listNotifications(req.userId as number, limit);
        return res.json({ status: 'OK', notifications });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ status: 'ERROR', errors: ['Erreur serveur.'] });
    }
}
