import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app';
import { prisma } from '../../src/config/db';

const author = { email: 'feed.author@vistagram.local', username: 'feed_author', password: 'motdepasse123' };
const reader = { email: 'feed.reader@vistagram.local', username: 'feed_reader', password: 'motdepasse123' };
const emails = [author.email, reader.email];

let authorAgent: ReturnType<typeof request.agent>;
let readerAgent: ReturnType<typeof request.agent>;
let postId: number;

async function cleanup() {
    const users = await prisma.user.findMany({ where: { email: { in: emails } } });
    const userIds = users.map((u) => u.id);
    await prisma.post.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
}

beforeAll(async () => {
    await cleanup();
    authorAgent = request.agent(app);
    readerAgent = request.agent(app);
    await authorAgent.post('/api/auth/register').send(author);
    await readerAgent.post('/api/auth/register').send(reader);
    postId = (await authorAgent.post('/api/posts').send({ content: 'Post du fil', visibility: 'public' })).body.post.id;
});

afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
});

const findPost = (body: { posts: { id: number }[] }) => body.posts.find((p) => p.id === postId);

describe('GET /api/posts — compteurs d\'interactions', () => {
    it('renvoie 0 like, pas liké et 0 commentaire pour une nouvelle publication', async () => {
        const res = await readerAgent.get('/api/posts');
        expect(res.status).toBe(200);
        expect(findPost(res.body)).toMatchObject({ likesCount: 0, likedByMe: false, commentsCount: 0 });
    });

    it('compte les likes et indique « déjà liké » seulement pour celui qui a liké', async () => {
        await readerAgent.post(`/api/posts/${postId}/like`);
        const forReader = findPost((await readerAgent.get('/api/posts')).body);
        const forAuthor = findPost((await authorAgent.get('/api/posts')).body);
        expect(forReader).toMatchObject({ likesCount: 1, likedByMe: true });
        expect(forAuthor).toMatchObject({ likesCount: 1, likedByMe: false });
    });

    it('compte les commentaires', async () => {
        await readerAgent.post(`/api/posts/${postId}/comments`).send({ content: 'Joli' });
        await authorAgent.post(`/api/posts/${postId}/comments`).send({ content: 'Merci' });
        const res = await readerAgent.get('/api/posts');
        expect(findPost(res.body)).toMatchObject({ commentsCount: 2 });
    });
});
