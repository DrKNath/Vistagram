import { Router } from 'express';
import { prisma } from '../../config/db.js';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { PostsService, PostsError } from '../posts/posts.service.js';
import { positiveId } from '../moderation/moderation.validation.js';
import { handle } from '../moderation/moderation.controller.js';
import { ModerationError } from '../moderation/moderation.js';
import { checkCommentDeletion, commentNotification } from './comments.rules.js';
import { createNotification } from '../notifications/notifications.js';
import type { NotificationType } from '../notifications/notifications.types.js';

// Minimal comments integration for the current branch (interactions was empty).
export const commentsRouter = Router({ mergeParams: true });
commentsRouter.use(requireAuth);
commentsRouter.use(async (req, res, next) => {
    try { await PostsService.getById(positiveId(req.params.postId), req.userId!); next(); }
    catch (error) {
        if (error instanceof PostsError || error instanceof ModerationError) return res.status(error.status).json({ status: 'ERROR', errors: [error.message] });
        next(error);
    }
});
const include = { user: { select: { id: true, username: true } } } as const;
// 'COMMENT' n'est pas encore dans NotificationType (module de Sacha, non modifiable ici) :
// conversion explicite à retirer quand le type sera ajouté côté notifications.
const COMMENT_NOTIFICATION = 'COMMENT' as unknown as NotificationType;
async function notifyComment(actorId: number, postId: number, actorName: string): Promise<void> {
    const post = await prisma.post.findUnique({ where: { id: postId }, select: { userId: true } });
    if (!post) return;
    const notification = commentNotification(actorId, actorName, post.userId, postId);
    if (notification) await createNotification(notification.userId, COMMENT_NOTIFICATION, notification.content, notification.target);
}
commentsRouter.get('/', handle(async (req, res) => {
    const comments = await prisma.comment.findMany({ where: { postId: positiveId(req.params.postId) }, include, orderBy: { id: 'asc' } });
    res.json({ status: 'OK', comments });
}));
commentsRouter.post('/', handle(async (req, res) => {
    const content = req.body?.content;
    if (typeof content !== 'string' || !content.trim() || content.trim().length > 2000) throw new ModerationError('Le commentaire doit contenir entre 1 et 2000 caractères.');
    const comment = await prisma.comment.create({ data: { content: content.trim(), postId: positiveId(req.params.postId), userId: req.userId! }, include });
    // Prévient l'auteur de la publication ; un échec ne doit pas annuler le commentaire.
    await notifyComment(req.userId!, comment.postId, comment.user.username).catch(() => undefined);
    res.status(201).json({ status: 'OK', comment });
}));
commentsRouter.delete('/:commentId', handle(async (req, res) => {
    const postId = positiveId(req.params.postId);
    const commentId = positiveId(req.params.commentId);
    const comment = await prisma.comment.findUnique({ where: { id: commentId }, select: { userId: true, postId: true } });
    const check = checkCommentDeletion(comment, postId, req.userId!);
    if (!check.ok) throw new ModerationError(check.message, check.status);
    await prisma.comment.delete({ where: { id: commentId } });
    res.json({ status: 'OK', commentId });
}));
