import type { Request, Response } from 'express';
import { NotificationsError, listNotifications, markAsRead } from './notifications.js';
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

/** `PATCH /api/notifications/:id/read` — marque une notification du compte connecté comme lue. */
export async function patchMarkAsRead(req: Request, res: Response) {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ status: 'ERROR', errors: ['Identifiant de notification invalide.'] });
    }

    try {
        const notification = await markAsRead(req.userId as number, id);
        return res.json({ status: 'OK', notification });
    } catch (err) {
        if (err instanceof NotificationsError) {
            return res.status(err.status).json({ status: 'ERROR', errors: [err.message] });
        }
        console.error(err);
        return res.status(500).json({ status: 'ERROR', errors: ['Erreur serveur.'] });
    }
}
