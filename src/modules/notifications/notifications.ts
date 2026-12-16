import { prisma } from '../../config/db.js';
import { getIO } from '../../sockets/io.js';
import type { NotificationResponse, NotificationTarget, NotificationType } from './notifications.types.js';

export class NotificationsError extends Error {
    status: number;

    constructor(message: string, status = 400) {
        super(message);
        this.status = status;
    }
}

interface NotificationRow {
    id: number;
    userId: number;
    type: string;
    content: string;
    targetType: string | null;
    targetId: number | null;
    link: string | null;
    isRead: boolean;
    createdAt: Date;
}

/** Convertit une ligne Prisma en notification exposée au front. */
function toNotificationResponse(row: NotificationRow): NotificationResponse {
    return {
        id: row.id,
        type: row.type,
        content: row.content,
        targetType: row.targetType,
        targetId: row.targetId,
        link: row.link,
        isRead: row.isRead,
        createdAt: row.createdAt,
    };
}

/**
 * Crée une notification pour un utilisateur et la diffuse en temps réel sur
 * sa room personnelle (`user:<id>`, rejointe à la connexion Socket.io — voir
 * `chat.socket.ts`). La diffusion est ignorée si le serveur temps réel n'est
 * pas démarré (tests, voir `getIO()`).
 *
 * Point d'entrée pour les autres modules (friends, chat, ...) : aucun n'écrit
 * directement dans `prisma.notification`, sinon la diffusion temps réel
 * serait oubliée à chaque nouvel appelant.
 *
 * @param userId Destinataire.
 * @param type Catégorie de la notification.
 * @param content Texte affiché.
 * @param target Cible optionnelle (post, conversation, ...) et lien cliquable.
 * @return La notification créée.
 */
export async function createNotification(
    userId: number,
    type: NotificationType,
    content: string,
    target: NotificationTarget = {},
): Promise<NotificationResponse> {
    const row = await prisma.notification.create({
        data: {
            userId,
            type,
            content,
            targetType: target.targetType ?? null,
            targetId: target.targetId ?? null,
            link: target.link ?? null,
        },
    });

    const notification = toNotificationResponse(row as NotificationRow);

    const io = getIO();
    if (io) {
        io.to(`user:${userId}`).emit('new_notification', notification);
    }

    return notification;
}

/**
 * Liste les notifications d'un utilisateur, les plus récentes d'abord.
 *
 * @param userId Compte concerné.
 * @param limit Nombre maximal de notifications.
 * @return Les notifications.
 */
export async function listNotifications(userId: number, limit: number): Promise<NotificationResponse[]> {
    const rows = await prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: limit,
    });
    return rows.map(row => toNotificationResponse(row as NotificationRow));
}

/**
 * Marque une notification comme lue.
 *
 * Le filtre sur `userId` est appliqué en base : sans lui, énumérer les
 * identifiants permettrait de lire ou de marquer les notifications d'autrui
 * (même principe que `findOwnRelation` dans le module friends).
 *
 * @param userId Destinataire de la notification.
 * @param notificationId Notification concernée.
 * @return La notification mise à jour.
 * @throws {NotificationsError} 404 si elle n'existe pas ou n'appartient pas à `userId`.
 */
export async function markAsRead(userId: number, notificationId: number): Promise<NotificationResponse> {
    const existing = await prisma.notification.findFirst({
        where: { id: notificationId, userId },
        select: { id: true },
    });

    if (!existing) {
        throw new NotificationsError('Notification introuvable.', 404);
    }

    const row = await prisma.notification.update({
        where: { id: notificationId },
        data: { isRead: true },
    });

    return toNotificationResponse(row as NotificationRow);
}
