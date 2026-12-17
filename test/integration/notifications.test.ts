import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app';
import { prisma } from '../../src/config/db';
import { registerUser, signToken } from '../../src/modules/auth/auth';
import { createNotification } from '../../src/modules/notifications/notifications';

const alice = { email: 'test.notifications.alice@vistagram.local', username: 'test_notif_alice', password: 'motdepasse123' };
const bob = { email: 'test.notifications.bob@vistagram.local', username: 'test_notif_bob', password: 'motdepasse123' };
const EMAILS = [alice.email, bob.email];

let aliceId: number;
let bobId: number;

/** Requête GET authentifiée en tant que `userId`. */
function getAs(userId: number, url: string) {
    return request(app).get(url).set('Cookie', `token=${signToken(userId)}`);
}

async function cleanup() {
    await prisma.notification.deleteMany({ where: { userId: { in: [aliceId, bobId] } } });
}

beforeAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: EMAILS } } });
    aliceId = (await registerUser(alice.email, alice.username, alice.password)).id;
    bobId = (await registerUser(bob.email, bob.username, bob.password)).id;
});

beforeEach(cleanup);

afterAll(async () => {
    await cleanup();
    await prisma.user.deleteMany({ where: { email: { in: EMAILS } } });
    await prisma.$disconnect();
});

describe('authentification', () => {
    it('refuse la liste sans session', async () => {
        const response = await request(app).get('/api/notifications');
        expect(response.status).toBe(401);
    });
});

describe('createNotification', () => {
    it('crée la notification avec sa cible et son lien', async () => {
        const notification = await createNotification(aliceId, 'FRIEND_REQUEST', 'Bob veut devenir ami avec toi.', {
            targetType: 'USER',
            targetId: bobId,
            link: '/friends.html',
        });

        expect(notification.type).toBe('FRIEND_REQUEST');
        expect(notification.content).toBe('Bob veut devenir ami avec toi.');
        expect(notification.targetType).toBe('USER');
        expect(notification.targetId).toBe(bobId);
        expect(notification.link).toBe('/friends.html');
        expect(notification.isRead).toBe(false);
    });

    it('n\'échoue pas sans cible (serveur temps réel absent en test)', async () => {
        const notification = await createNotification(aliceId, 'MESSAGE', 'Nouveau message.');
        expect(notification.targetType).toBeNull();
        expect(notification.targetId).toBeNull();
        expect(notification.link).toBeNull();
    });
});

describe('PATCH /api/notifications/:id/read', () => {
    it('refuse sans session', async () => {
        const notification = await createNotification(aliceId, 'MESSAGE', 'Test.');
        const response = await request(app).patch(`/api/notifications/${notification.id}/read`);
        expect(response.status).toBe(401);
    });

    it('marque la notification comme lue', async () => {
        const notification = await createNotification(aliceId, 'MESSAGE', 'Test.');
        expect(notification.isRead).toBe(false);

        const response = await request(app)
            .patch(`/api/notifications/${notification.id}/read`)
            .set('Cookie', `token=${signToken(aliceId)}`);

        expect(response.status).toBe(200);
        expect(response.body.status).toBe('OK');
        expect(response.body.notification.isRead).toBe(true);
    });

    it('refuse un identifiant invalide', async () => {
        const response = await request(app)
            .patch('/api/notifications/abc/read')
            .set('Cookie', `token=${signToken(aliceId)}`);
        expect(response.status).toBe(400);
    });

    it('renvoie 404 pour une notification inexistante', async () => {
        const response = await request(app)
            .patch('/api/notifications/999999/read')
            .set('Cookie', `token=${signToken(aliceId)}`);
        expect(response.status).toBe(404);
    });

    it('ne permet jamais de marquer la notification d\'un autre compte', async () => {
        const notification = await createNotification(bobId, 'MESSAGE', 'Pour Bob uniquement.');
        const response = await request(app)
            .patch(`/api/notifications/${notification.id}/read`)
            .set('Cookie', `token=${signToken(aliceId)}`);

        expect(response.status).toBe(404);
        const stillUnread = await prisma.notification.findUnique({ where: { id: notification.id } });
        expect(stillUnread?.isRead).toBe(false);
    });
});

describe('GET /api/notifications', () => {
    it('renvoie une liste vide au départ', async () => {
        const response = await getAs(aliceId, '/api/notifications');
        expect(response.status).toBe(200);
        expect(response.body.status).toBe('OK');
        expect(response.body.notifications).toEqual([]);
    });

    it('renvoie les notifications du compte connecté, les plus récentes d\'abord', async () => {
        await createNotification(aliceId, 'FRIEND_REQUEST', 'Première.');
        await createNotification(aliceId, 'MESSAGE', 'Seconde.');

        const response = await getAs(aliceId, '/api/notifications');
        expect(response.status).toBe(200);
        expect(response.body.notifications.map((n: { content: string }) => n.content)).toEqual([
            'Seconde.',
            'Première.',
        ]);
    });

    it('ne renvoie jamais les notifications d\'un autre compte', async () => {
        await createNotification(bobId, 'MESSAGE', 'Pour Bob uniquement.');

        const response = await getAs(aliceId, '/api/notifications');
        expect(response.status).toBe(200);
        expect(response.body.notifications).toEqual([]);
    });

    it('respecte le paramètre limit', async () => {
        await createNotification(aliceId, 'MESSAGE', 'Un.');
        await createNotification(aliceId, 'MESSAGE', 'Deux.');
        await createNotification(aliceId, 'MESSAGE', 'Trois.');

        const response = await getAs(aliceId, '/api/notifications?limit=2');
        expect(response.status).toBe(200);
        expect(response.body.notifications).toHaveLength(2);
    });
});
