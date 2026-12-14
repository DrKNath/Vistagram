import { Prisma } from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { LikeState } from './likes.types.js';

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

/** Ajoute le like de `userId` sur `postId`. Un seul like par personne et par publication. */
export async function addLike(userId: number, postId: number): Promise<LikeState> {
    try {
        await prisma.like.create({ data: { userId, postId } });
    } catch (error) {
        if (isDuplicateLike(error)) throw new LikesError('Tu as déjà liké cette publication.', 409);
        throw error;
    }
    return toLikeState(postId, true, await countLikes(postId));
}

/** Retire le like de `userId` sur `postId`. */
export async function removeLike(userId: number, postId: number): Promise<LikeState> {
    const { count } = await prisma.like.deleteMany({ where: { userId, postId } });
    if (count === 0) throw new LikesError("Tu n'as pas liké cette publication.", 404);
    return toLikeState(postId, false, await countLikes(postId));
}
