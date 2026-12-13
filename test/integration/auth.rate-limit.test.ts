import request from 'supertest';
import { expect, test } from 'vitest';
import { app } from '../../src/app.js';

test.each(['login', 'register'])('POST /api/auth/%s refuse la 11e tentative', async (route) => {
    const path = `/api/auth/${route}`;

    for (let attempt = 0; attempt < 10; attempt += 1) {
        await request(app).post(path).send({}).expect(400);
    }

    const response = await request(app).post(path).send({}).expect(429);

    expect(response.body).toEqual({
        status: 'ERROR',
        errors: ['Trop de tentatives. Réessaie plus tard.'],
    });
    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
});
