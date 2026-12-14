import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app';
import { prisma } from '../../src/config/db';

const author = { email: 'comment.author@vistagram.local', username: 'comment_author', password: 'motdepasse123' };
const other = { email: 'comment.other@vistagram.local', username: 'comment_other', password: 'motdepasse123' };
const emails = [author.email, other.email];

let authorAgent: ReturnType<typeof request.agent>;
let otherAgent: ReturnType<typeof request.agent>;
let postId: number;
let otherPostId: number;
let commentId: number;

async function cleanup() {
    const users = await prisma.user.findMany({ where: { email: { in: emails } } });
    const userIds = users.map((u) => u.id);
    await prisma.post.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
}

beforeAll(async () => {
    await cleanup();
    authorAgent = request.agent(app);
    otherAgent = request.agent(app);
    await authorAgent.post('/api/auth/register').send(author);
    await otherAgent.post('/api/auth/register').send(other);

    postId = (await otherAgent.post('/api/posts').send({ content: 'Post', visibility: 'public' })).body.post.id;
    otherPostId = (await otherAgent.post('/api/posts').send({ content: 'Autre', visibility: 'public' })).body.post.id;
    commentId = (await authorAgent.post(`/api/posts/${postId}/comments`).send({ content: 'Mon commentaire' })).body.comment.id;
});

afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
});

describe('DELETE /api/posts/:postId/comments/:commentId', () => {
    it('refuse sans authentification', async () => {
        const res = await request(app).delete(`/api/posts/${postId}/comments/${commentId}`);
        expect(res.status).toBe(401);
    });

    it('refuse un identifiant invalide', async () => {
        const res = await authorAgent.delete(`/api/posts/${postId}/comments/abc`);
        expect(res.status).toBe(400);
        expect(res.body.status).toBe('ERROR');
    });

    it('renvoie 404 si le commentaire n\'appartient pas à cette publication', async () => {
        const res = await authorAgent.delete(`/api/posts/${otherPostId}/comments/${commentId}`);
        expect(res.status).toBe(404);
    });

    it('refuse la suppression du commentaire de quelqu\'un d\'autre, même l\'auteur du post', async () => {
        const res = await otherAgent.delete(`/api/posts/${postId}/comments/${commentId}`);
        expect(res.status).toBe(403);
        expect(await prisma.comment.count({ where: { id: commentId } })).toBe(1);
    });

    it('supprime son propre commentaire', async () => {
        const res = await authorAgent.delete(`/api/posts/${postId}/comments/${commentId}`);
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ status: 'OK', commentId });
        expect(await prisma.comment.count({ where: { id: commentId } })).toBe(0);
    });

    it('renvoie 404 si le commentaire est déjà supprimé', async () => {
        const res = await authorAgent.delete(`/api/posts/${postId}/comments/${commentId}`);
        expect(res.status).toBe(404);
    });
});
