import { Prisma } from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { LikeState } from './likes.types.js';
import { createNotification } from '../notifications/notifications.js';
import type { NotificationType } from '../notifications/notifications.types.js';

export class LikesError extends Error {
    status: number;

    constructor(message: string, status = 400) {
        super(message);
        this.status = status;
    }
}

/** Fonction pure : état renvoyé au client après une action de like. */
export function toLikeState(postId: number, liked: boolean, likesCount: number): LikeState {
    return { postId, liked, likesCount };
}

/** Vrai si l'erreur Prisma correspond à la contrainte unique (userId, postId). */
export function isDuplicateLike(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

async function countLikes(postId: number): Promise<number> {
    return prisma.like.count({ where: { postId } });
}

// 'LIKE' n'est pas encore dans NotificationType (module de Sacha, non modifiable ici) :
// conversion explicite à retirer quand le type sera ajouté côté notifications.
const LIKE_NOTIFICATION = 'LIKE' as unknown as NotificationType;

/**
 * Fonction pure : notification à envoyer à l'auteur d'une publication likée,
 * ou `null` si l'auteur like sa propre publication.
 */
export function likeNotification(actorId: number, actorName: string | undefined, ownerId: number, postId: number) {
    if (actorId === ownerId) return null;
    return {
        userId: ownerId,
        content: `${actorName ?? 'Un utilisateur'} a aimé ta publication.`,
        target: { targetType: 'POST', targetId: postId, link: `/feed.html?post=${postId}` },
    };
}

/** Prévient l'auteur de la publication ; un échec ne doit pas annuler le like. */
async function notifyLike(userId: number, postId: number): Promise<void> {
    const [post, actor] = await Promise.all([
        prisma.post.findUnique({ where: { id: postId }, select: { userId: true } }),
        prisma.user.findUnique({ where: { id: userId }, select: { username: true } }),
    ]);
    if (!post) return;
    const notification = likeNotification(userId, actor?.username, post.userId, postId);
    if (notification) await createNotification(notification.userId, LIKE_NOTIFICATION, notification.content, notification.target);
}

/** Ajoute le like de `userId` sur `postId`. Un seul like par personne et par publication. */
export async function addLike(userId: number, postId: number): Promise<LikeState> {
    try {
        await prisma.like.create({ data: { userId, postId } });
    } catch (error) {
        if (isDuplicateLike(error)) throw new LikesError('Tu as déjà liké cette publication.', 409);
        throw error;
    }
    await notifyLike(userId, postId).catch(() => undefined);
    return toLikeState(postId, true, await countLikes(postId));
}

/** Retire le like de `userId` sur `postId`. */
export async function removeLike(userId: number, postId: number): Promise<LikeState> {
    const { count } = await prisma.like.deleteMany({ where: { userId, postId } });
    if (count === 0) throw new LikesError("Tu n'as pas liké cette publication.", 404);
    return toLikeState(postId, false, await countLikes(postId));
}
