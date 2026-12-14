import { createHash } from 'node:crypto';
import request from 'supertest';
import { afterEach, expect, test, vi } from 'vitest';
import { app } from '../../src/app.js';
import { prisma } from '../../src/config/db.js';

const email = 'password-reset@example.test';
const oldPassword = 'previous-password';
const newPassword = 'replacement-password';
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

afterEach(async () => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    await prisma.user.deleteMany({ where: { email } });
});

test('envoie un lien et renouvelle le mot de passe une seule fois', async () => {
    vi.stubEnv('RESEND_API_KEY', 'test-key');
    vi.stubEnv('PASSWORD_RESET_FROM', 'Vistagram <contact@example.test>');
    vi.stubEnv('SITE_ORIGIN', 'https://vistagram.example.test');
    const send = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 200 }));

    const agent = request.agent(app);
    await agent.post('/api/auth/register')
        .send({ username: 'reset-tester', email, password: oldPassword }).expect(201);

    const response = await request(app).post('/api/auth/forgot-password').send({ email }).expect(200);
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    const unknown = await request(app).post('/api/auth/forgot-password')
        .send({ email: 'unknown@example.test' }).expect(200);
    expect(response.body).toEqual(unknown.body);
    expect(response.body).toEqual({ status: 'OK', message: expect.any(String) });

    const mail = JSON.parse(String(send.mock.calls[0][1]?.body));
    expect(mail.to).toEqual([email]);
    const link = new URL(mail.text.split(' : ')[1]);
    expect(link.origin).toBe('https://vistagram.example.test');
    const token = new URLSearchParams(link.hash.slice(1)).get('reset');
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    const stored = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(stored.passwordResetTokenHash).toBe(hashToken(token!));

    const me = await agent.get('/api/auth/me').expect(200);
    expect(me.body.user).not.toHaveProperty('passwordResetTokenHash');
    expect(me.body.user).not.toHaveProperty('passwordResetExpiresAt');

    await request(app).post('/api/auth/reset-password').send({ token, password: newPassword }).expect(200);
    await request(app).post('/api/auth/reset-password').send({ token, password: oldPassword }).expect(400);
    await agent.get('/api/auth/me').expect(401);
    await request(app).post('/api/auth/login').send({ email, password: oldPassword }).expect(401);
    await request(app).post('/api/auth/login').send({ email, password: newPassword }).expect(200);
});

test('refuse un lien expiré', async () => {
    await request(app).post('/api/auth/register')
        .send({ username: 'expired-reset-tester', email, password: oldPassword }).expect(201);
    const token = 'a'.repeat(64);
    await prisma.user.update({
        where: { email },
        data: { passwordResetTokenHash: hashToken(token), passwordResetExpiresAt: new Date(0) },
    });
    await request(app).post('/api/auth/reset-password').send({ token, password: newPassword }).expect(400);
});
