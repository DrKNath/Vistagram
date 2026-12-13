import type { Server, Socket } from 'socket.io';
import { verifyToken } from '../auth/auth.js';
import { prisma } from '../../config/db.js';
import { markRead, sendMessage } from './chat.js';

/** Lit le cookie `token` depuis l'en-tête brut d'une connexion Socket.io. */
function extractToken(socket: Socket): string | null {
    const cookieHeader = socket.handshake.headers.cookie;
    if (!cookieHeader) {
        return null;
    }

    const raw = cookieHeader
        .split(';')
        .map(part => part.trim())
        .find(part => part.startsWith('token='));

    if (!raw) {
        return null;
    }

    return decodeURIComponent(raw.slice('token='.length));
}

/** Vérifie que l'utilisateur fait partie de la conversation, sans lever d'exception. */
async function isMember(conversationId: number, userId: number): Promise<boolean> {
    const membership = await prisma.conversationParticipant.findUnique({
        where: { conversationId_userId: { conversationId, userId } },
    });
    return membership !== null;
}

/**
 * Branche la messagerie temps réel sur un serveur Socket.io.
 *
 * L'authentification se fait via le même cookie `token` que l'API REST
 * (posé par le module auth au login). La persistance et la diffusion des
 * messages et des lectures passent toujours par `chat.ts` : ce fichier ne
 * fait que relayer les évènements, il ne duplique aucune règle métier.
 *
 * @param io Serveur Socket.io, créé dans `server.ts`.
 */
export function registerChatSocket(io: Server): void {
    // TODO(fusion avec `moderation`) : ce middleware ne vérifie que la
    // validité du JWT. La branche `moderation` ajoute `isBanned` (et un futur
    // `authVersion`) vérifiés par `requireAuth` sur toutes les routes REST,
    // mais pas ici : un compte banni en REST (403) peut toujours se connecter
    // et envoyer des messages via ce socket. À corriger au moment de la
    // fusion, en relisant l'utilisateur en base ici comme le fait
    // `requireAuth`, et idéalement en déconnectant ses sockets ouverts au
    // moment du bannissement (room `user:<id>`).

    // Même contrôle que requireAuth : jeton valide, compte existant,
    // non banni, et session non révoquée (authVersion).
    io.use(async (socket, next) => {
        const token = extractToken(socket);
        if (!token) {
            return next(new Error('Non authentifié.'));
        }

        let payload;
        try {
            payload = verifyToken(token);
        } catch {
            return next(new Error('Session invalide ou expirée.'));
        }

        try {
            const user = await prisma.user.findUnique({ where: { id: payload.userId } });
            if (!user) {
                return next(new Error('Non authentifié.'));
            }
            if (user.isBanned) {
                return next(new Error('Ce compte est banni.'));
            }
            if ((payload.authVersion ?? 0) !== user.authVersion) {
                return next(new Error('Session révoquée. Reconnecte-toi.'));
            }
            socket.data.userId = user.id;
            next();
        } catch {
            next(new Error('Erreur serveur.'));
        }
    });

    io.on('connection', socket => {
        const userId = socket.data.userId as number;

        // Room personnelle : utile pour des notifications hors conversation
        // (ex. futur module notifications) sans devoir connaître ses rooms.
        socket.join(`user:${userId}`);

        socket.on('join_conversation', async (conversationId: unknown, ack?: (ok: boolean) => void) => {
            const id = Number(conversationId);
            const allowed = Number.isInteger(id) && id > 0 && (await isMember(id, userId));

            if (allowed) {
                socket.join(`conversation:${id}`);
            }

            ack?.(allowed);
        });

        socket.on('leave_conversation', (conversationId: unknown) => {
            const id = Number(conversationId);
            if (Number.isInteger(id) && id > 0) {
                socket.leave(`conversation:${id}`);
            }
        });

        socket.on(
            'send_message',
            async (
                payload: { conversationId?: unknown; content?: unknown; mediaUrl?: unknown },
                ack?: (res: { status: 'OK' | 'ERROR'; message?: unknown; error?: string }) => void,
            ) => {
                const conversationId = Number(payload?.conversationId);
                const content = typeof payload?.content === 'string' ? payload.content : undefined;
                const mediaUrl = typeof payload?.mediaUrl === 'string' ? payload.mediaUrl : undefined;
                const hasContent = typeof content === 'string' && content.trim().length > 0;
                const hasMedia = typeof mediaUrl === 'string' && mediaUrl.trim().length > 0;

                if (!Number.isInteger(conversationId) || conversationId <= 0 || (!hasContent && !hasMedia)) {
                    ack?.({ status: 'ERROR', error: 'Message invalide.' });
                    return;
                }

                try {
                    const message = await sendMessage(userId, conversationId, content, mediaUrl);
                    ack?.({ status: 'OK', message });
                } catch (err) {
                    ack?.({ status: 'ERROR', error: err instanceof Error ? err.message : 'Erreur serveur.' });
                }
            },
        );

        socket.on(
            'mark_read',
            async (payload: { conversationId?: unknown; messageId?: unknown }, ack?: (ok: boolean) => void) => {
                const conversationId = Number(payload?.conversationId);
                const messageId = payload?.messageId !== undefined ? Number(payload.messageId) : undefined;

                if (!Number.isInteger(conversationId) || conversationId <= 0) {
                    ack?.(false);
                    return;
                }

                try {
                    await markRead(userId, conversationId, messageId);
                    ack?.(true);
                } catch {
                    ack?.(false);
                }
            },
        );
    });
}
