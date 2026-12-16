import { afterEach, expect, test } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app.js';
import { prisma } from '../../src/config/db.js';

const email = 'delete-account@example.test';
const otherEmail = 'keep-account@example.test';
const password = 'test-password';

afterEach(async () => {
    await prisma.notification.deleteMany({ where: { content: 'Test suppression de compte' } });
    await prisma.conversation.deleteMany({ where: { title: 'Test suppression de compte' } });
    await prisma.user.deleteMany({ where: { email: { in: [email, otherEmail] } } });
});

test('refuse la suppression du compte sans session', async () => {
    const response = await request(app).delete('/api/users/me').expect(401);
    expect(response.body.status).toBe('ERROR');
});

test('supprime uniquement le compte connecté et transfère son groupe', async () => {
    const agent = request.agent(app);
    const created = await agent.post('/api/auth/register')
        .send({ username: 'delete-account', email, password }).expect(201);
    const userId = created.body.user.id;
    const sessionCookie = created.headers['set-cookie'][0].split(';')[0];
    const other = await prisma.user.create({
        data: { username: 'keep-account', email: otherEmail, password: 'unused' },
    });
    const conversation = await prisma.conversation.create({
        data: {
            title: 'Test suppression de compte',
            isGroup: true,
            participants: { create: [{ userId, role: 'ADMIN' }, { userId: other.id }] },
        },
    });
    await prisma.notification.create({
        data: { userId, type: 'TEST', content: 'Test suppression de compte' },
    });

    const response = await agent.delete('/api/users/me').send({ userId: other.id }).expect(200);
    expect(response.body.status).toBe('OK');
    expect(response.headers['set-cookie'][0]).toMatch(/^token=;/);
    expect(await prisma.user.findUnique({ where: { id: userId } })).toBeNull();
    expect(await prisma.user.findUnique({ where: { id: other.id } })).not.toBeNull();
    expect(await prisma.notification.count({ where: { userId } })).toBe(0);
    const remaining = await prisma.conversationParticipant.findMany({
        where: { conversationId: conversation.id },
    });
    expect(remaining).toMatchObject([{ userId: other.id, role: 'ADMIN' }]);
    expect(remaining).toHaveLength(1);
    await request(app).get('/api/users/me').set('Cookie', sessionCookie).expect(401);
});
