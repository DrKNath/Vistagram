import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app';
import { prisma } from '../../src/config/db';

const author = { email: 'like.author@vistagram.local', username: 'like_author', password: 'motdepasse123' };
const fan = { email: 'like.fan@vistagram.local', username: 'like_fan', password: 'motdepasse123' };
const emails = [author.email, fan.email];

let authorAgent: ReturnType<typeof request.agent>;
let fanAgent: ReturnType<typeof request.agent>;
let publicPostId: number;
let friendsPostId: number;

async function cleanup() {
    const users = await prisma.user.findMany({ where: { email: { in: emails } } });
    const userIds = users.map((u) => u.id);
    await prisma.post.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
}

beforeAll(async () => {
    await cleanup();
    authorAgent = request.agent(app);
    fanAgent = request.agent(app);
    await authorAgent.post('/api/auth/register').send(author);
    await fanAgent.post('/api/auth/register').send(fan);

    const pub = await authorAgent.post('/api/posts').send({ content: 'Post public', visibility: 'public' });
    const priv = await authorAgent.post('/api/posts').send({ content: 'Post amis', visibility: 'friends' });
    publicPostId = pub.body.post.id;
    friendsPostId = priv.body.post.id;
});

afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
});

describe('POST /api/posts/:id/like', () => {
    it('refuse sans authentification', async () => {
        const res = await request(app).post(`/api/posts/${publicPostId}/like`);
        expect(res.status).toBe(401);
    });

    it('refuse un identifiant invalide', async () => {
        const res = await fanAgent.post('/api/posts/abc/like');
        expect(res.status).toBe(400);
        expect(res.body.status).toBe('ERROR');
    });

    it('renvoie 404 pour une publication inexistante', async () => {
        const res = await fanAgent.post('/api/posts/999999/like');
        expect(res.status).toBe(404);
    });

    it('refuse de liker une publication réservée aux amis', async () => {
        const res = await fanAgent.post(`/api/posts/${friendsPostId}/like`);
        expect(res.status).toBe(403);
    });

    it('like une publication visible', async () => {
        const res = await fanAgent.post(`/api/posts/${publicPostId}/like`);
        expect(res.status).toBe(201);
        expect(res.body).toEqual({ status: 'OK', like: { postId: publicPostId, liked: true, likesCount: 1 } });
    });

    it('refuse un second like de la même personne', async () => {
        const res = await fanAgent.post(`/api/posts/${publicPostId}/like`);
        expect(res.status).toBe(409);
        expect(await prisma.like.count({ where: { postId: publicPostId } })).toBe(1);
    });

    it('compte les likes de plusieurs personnes', async () => {
        const res = await authorAgent.post(`/api/posts/${publicPostId}/like`);
        expect(res.status).toBe(201);
        expect(res.body.like.likesCount).toBe(2);
    });
});

describe('DELETE /api/posts/:id/like', () => {
    it('refuse sans authentification', async () => {
        const res = await request(app).delete(`/api/posts/${publicPostId}/like`);
        expect(res.status).toBe(401);
    });

    it('retire son propre like uniquement', async () => {
        const res = await fanAgent.delete(`/api/posts/${publicPostId}/like`);
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ status: 'OK', like: { postId: publicPostId, liked: false, likesCount: 1 } });
    });

    it('renvoie 404 si la personne n\'avait pas liké', async () => {
        const res = await fanAgent.delete(`/api/posts/${publicPostId}/like`);
        expect(res.status).toBe(404);
    });
});
