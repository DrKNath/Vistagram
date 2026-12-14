import type { Request, Response } from 'express';
import { PostsError, PostsService } from '../posts/posts.service.js';
import { ModerationError } from '../moderation/moderation.js';
import { positiveId } from '../moderation/moderation.validation.js';
import { LikesError, addLike, removeLike } from './likes.js';

/** Traduit une exception en réponse d'erreur. */
function fail(res: Response, err: unknown): Response {
    if (err instanceof LikesError || err instanceof PostsError || err instanceof ModerationError) {
        return res.status(err.status).json({ status: 'ERROR', errors: [err.message] });
    }
    console.error(err);
    return res.status(500).json({ status: 'ERROR', errors: ['Erreur serveur.'] });
}

/** Valide l'id et vérifie que la publication est visible par l'utilisateur. */
async function visiblePostId(req: Request): Promise<number> {
    const postId = positiveId(req.params.id);
    await PostsService.getById(postId, req.userId as number);
    return postId;
}

/** `POST /api/posts/:id/like` — like une publication. */
export async function likePost(req: Request, res: Response) {
    try {
        const postId = await visiblePostId(req);
        const like = await addLike(req.userId as number, postId);
        return res.status(201).json({ status: 'OK', like });
    } catch (err) {
        return fail(res, err);
    }
}

/** `DELETE /api/posts/:id/like` — retire son like. */
export async function unlikePost(req: Request, res: Response) {
    try {
        const postId = await visiblePostId(req);
        const like = await removeLike(req.userId as number, postId);
        return res.json({ status: 'OK', like });
    } catch (err) {
        return fail(res, err);
    }
}
