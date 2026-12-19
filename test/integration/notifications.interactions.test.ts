import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app';
import { prisma } from '../../src/config/db';

const owner = { email: 'notif.owner@vistagram.local', username: 'notif_owner', password: 'motdepasse123' };
const fan = { email: 'notif.fan@vistagram.local', username: 'notif_fan', password: 'motdepasse123' };
const emails = [owner.email, fan.email];

let ownerAgent: ReturnType<typeof request.agent>;
let fanAgent: ReturnType<typeof request.agent>;
let ownerId: number;
let postId: number;

async function cleanup() {
    const users = await prisma.user.findMany({ where: { email: { in: emails } } });
    const userIds = users.map((u) => u.id);
    await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.post.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
}

const notificationsOf = (userId: number, type: string) =>
    prisma.notification.findMany({ where: { userId, type }, orderBy: { id: 'asc' } });

beforeAll(async () => {
    await cleanup();
    ownerAgent = request.agent(app);
    fanAgent = request.agent(app);
    ownerId = (await ownerAgent.post('/api/auth/register').send(owner)).body.user.id;
    await fanAgent.post('/api/auth/register').send(fan);
    postId = (await ownerAgent.post('/api/posts').send({ content: 'Ma publication', visibility: 'public' })).body.post.id;
});

afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
});

describe('Notifications de likes et de commentaires', () => {
    it('ne notifie pas l\'auteur qui like sa propre publication', async () => {
        await ownerAgent.post(`/api/posts/${postId}/like`).expect(201);
        expect(await notificationsOf(ownerId, 'LIKE')).toHaveLength(0);
    });

    it('notifie l\'auteur quand quelqu\'un d\'autre like sa publication', async () => {
        await fanAgent.post(`/api/posts/${postId}/like`).expect(201);
        const notifications = await notificationsOf(ownerId, 'LIKE');
        expect(notifications).toHaveLength(1);
        expect(notifications[0]).toMatchObject({
            content: 'notif_fan a aimé ta publication.',
            targetType: 'POST',
            targetId: postId,
            link: `/feed.html?post=${postId}`,
            isRead: false,
        });
    });

    it('ne notifie pas l\'auteur qui commente sa propre publication', async () => {
        await ownerAgent.post(`/api/posts/${postId}/comments`).send({ content: 'Merci !' }).expect(201);
        expect(await notificationsOf(ownerId, 'COMMENT')).toHaveLength(0);
    });

    it('notifie l\'auteur quand quelqu\'un d\'autre commente sa publication', async () => {
        await fanAgent.post(`/api/posts/${postId}/comments`).send({ content: 'Superbe' }).expect(201);
        const notifications = await notificationsOf(ownerId, 'COMMENT');
        expect(notifications).toHaveLength(1);
        expect(notifications[0]).toMatchObject({ content: 'notif_fan a commenté ta publication.', targetId: postId });
    });

    it('les notifications apparaissent dans GET /api/notifications de l\'auteur', async () => {
        const res = await ownerAgent.get('/api/notifications');
        expect(res.status).toBe(200);
        const types = res.body.notifications.map((n: { type: string }) => n.type);
        expect(types).toEqual(expect.arrayContaining(['LIKE', 'COMMENT']));
    });
});
