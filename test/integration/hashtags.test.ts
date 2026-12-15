import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app';
import { prisma } from '../../src/config/db';
import { registerUser, signToken } from '../../src/modules/auth/auth';
import { syncPostHashtags } from '../../src/modules/hashtags/hashtags';

const alice = { email: 'test.hashtags.alice@vistagram.local', username: 'test_hashtags_alice', password: 'motdepasse123' };
const bob = { email: 'test.hashtags.bob@vistagram.local', username: 'test_hashtags_bob', password: 'motdepasse123' };
const carol = { email: 'test.hashtags.carol@vistagram.local', username: 'test_hashtags_carol', password: 'motdepasse123' };
const EMAILS = [alice.email, bob.email, carol.email];

// Préfixe propre à ce fichier pour ne jamais compter les hashtags d'autres tests.
const P = 'vtest';

let aliceId: number;
let bobId: number;
let carolId: number;

async function cleanup() {
    await prisma.post.deleteMany({ where: { user: { email: { in: EMAILS } } } });
    await prisma.hashtag.deleteMany({ where: { name: { startsWith: P } } });
    await prisma.friendship.deleteMany({
        where: { OR: [{ user: { email: { in: EMAILS } } }, { friend: { email: { in: EMAILS } } }] },
    });
}

/** Requête GET authentifiée en tant que `userId`. */
function getAs(userId: number, url: string) {
    return request(app).get(url).set('Cookie', `token=${signToken(userId)}`);
}

/** Crée une publication et enregistre ses hashtags. */
async function post(userId: number, content: string, extra: { visibility?: string; isHidden?: boolean; createdAt?: Date } = {}) {
    const created = await prisma.post.create({ data: { userId, content, ...extra } });
    await syncPostHashtags(created.id, content);
    if (extra.createdAt) {
        await prisma.postHashtag.updateMany({ where: { postId: created.id }, data: { createdAt: extra.createdAt } });
    }
    return created.id;
}

beforeAll(async () => {
    await cleanup();
    await prisma.user.deleteMany({ where: { email: { in: EMAILS } } });
    aliceId = (await registerUser(alice.email, alice.username, alice.password)).id;
    bobId = (await registerUser(bob.email, bob.username, bob.password)).id;
    carolId = (await registerUser(carol.email, carol.username, carol.password)).id;
});

beforeEach(cleanup);

afterAll(async () => {
    await cleanup();
    await prisma.user.deleteMany({ where: { email: { in: EMAILS } } });
    await prisma.$disconnect();
});

describe('authentification', () => {
    it('refuse les trois routes sans session', async () => {
        for (const url of ['/api/hashtags/trending', `/api/hashtags/search?q=${P}`, `/api/hashtags/${P}a/posts`]) {
            expect((await request(app).get(url)).status).toBe(401);
        }
    });
});

describe('POST /api/posts : extraction des hashtags', () => {
    /** Publie par la vraie route, comme le fait le site. */
    function publishAs(userId: number, content: string, visibility: 'public' | 'friends' = 'public') {
        return request(app)
            .post('/api/posts')
            .set('Cookie', `token=${signToken(userId)}`)
            .send({ content, visibility });
    }

    async function tagsOf(postId: number) {
        const links = await prisma.postHashtag.findMany({ where: { postId }, include: { hashtag: true } });
        return links.map((l) => l.hashtag.name).sort();
    }

    it('enregistre les hashtags du texte, normalisés et sans doublon', async () => {
        const response = await publishAs(aliceId, `Sortie #${P}Neige #${P}neige et #${P}été`);

        expect(response.status).toBe(201);
        expect(await tagsOf(response.body.post.id)).toEqual([`${P}neige`, `${P}été`]);
    });

    it('réutilise un hashtag déjà existant', async () => {
        const first = await publishAs(aliceId, `#${P}commun`);
        const second = await publishAs(bobId, `#${P}Commun`);

        expect(first.status).toBe(201);
        expect(second.status).toBe(201);
        expect(await prisma.hashtag.count({ where: { name: `${P}commun` } })).toBe(1);
    });

    it('crée normalement une publication sans hashtag', async () => {
        const response = await publishAs(aliceId, 'Aucun mot-clé ici');

        expect(response.status).toBe(201);
        expect(await tagsOf(response.body.post.id)).toEqual([]);
    });

    it('rend la publication visible dans les tendances et la page du hashtag', async () => {
        const created = await publishAs(aliceId, `#${P}direct`);

        const trending = await getAs(bobId, '/api/hashtags/trending?limit=50');
        expect(trending.body.hashtags).toContainEqual(
            expect.objectContaining({ name: `${P}direct`, postCount: 1 }),
        );
        const posts = await getAs(bobId, `/api/hashtags/${P}direct/posts`);
        expect(posts.body.posts.map((p: { id: number }) => p.id)).toEqual([created.body.post.id]);
    });

    it('garde une publication « amis » hors des tendances et cachée aux inconnus', async () => {
        await publishAs(aliceId, `#${P}entreamis`, 'friends');

        const trending = await getAs(carolId, '/api/hashtags/trending?limit=50');
        expect(trending.body.hashtags.map((h: { name: string }) => h.name)).not.toContain(`${P}entreamis`);
        const posts = await getAs(carolId, `/api/hashtags/${P}entreamis/posts`);
        expect(posts.body.posts).toEqual([]);
    });
});

describe('syncPostHashtags', () => {
    it('remplace les hashtags quand le texte change', async () => {
        const id = await post(aliceId, `#${P}Un #${P}deux`);
        await syncPostHashtags(id, `#${P}deux #${P}trois`);

        const links = await prisma.postHashtag.findMany({ where: { postId: id }, include: { hashtag: true } });
        expect(links.map((l) => l.hashtag.name).sort()).toEqual([`${P}deux`, `${P}trois`]);
    });

    it('supprime les liens quand la publication est supprimée', async () => {
        const id = await post(aliceId, `#${P}cascade`);
        await prisma.post.delete({ where: { id } });
        expect(await prisma.postHashtag.count({ where: { postId: id } })).toBe(0);
    });
});

describe('GET /api/hashtags/trending', () => {
    /** Ne garde que les hashtags créés par ce fichier. */
    async function trendingNames(query = '') {
        const response = await getAs(aliceId, `/api/hashtags/trending?limit=50${query}`);
        expect(response.status).toBe(200);
        expect(response.body.status).toBe('OK');
        return (response.body.hashtags as { name: string; postCount: number }[]).filter((h) => h.name.startsWith(P));
    }

    it('classe les hashtags par nombre de publications', async () => {
        await post(aliceId, `#${P}ski #${P}mer`);
        await post(bobId, `#${P}ski`);

        expect(await trendingNames()).toEqual([
            expect.objectContaining({ name: `${P}ski`, postCount: 2 }),
            expect.objectContaining({ name: `${P}mer`, postCount: 1 }),
        ]);
    });

    it('ignore les publications amis et masquées', async () => {
        await post(aliceId, `#${P}prive`, { visibility: 'FRIENDS' });
        await post(aliceId, `#${P}cache`, { isHidden: true });
        expect(await trendingNames()).toEqual([]);
    });

    it('ignore les publications hors de la fenêtre', async () => {
        const old = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
        await post(aliceId, `#${P}ancien`, { createdAt: old });

        expect(await trendingNames()).toEqual([]);
        expect((await trendingNames('&days=30')).map((h) => h.name)).toEqual([`${P}ancien`]);
    });
});

describe('GET /api/hashtags/search', () => {
    it('trouve les hashtags par préfixe, sans tenir compte du #', async () => {
        await post(aliceId, `#${P}voyage #${P}voyageur #${P}autre`);
        await post(bobId, `#${P}voyageur`);

        const response = await getAs(aliceId, `/api/hashtags/search?q=%23${P}Voy`);
        expect(response.status).toBe(200);
        expect(response.body.hashtags).toEqual([
            { name: `${P}voyageur`, postCount: 2 },
            { name: `${P}voyage`, postCount: 1 },
        ]);
    });

    it('refuse un terme invalide', async () => {
        expect((await getAs(aliceId, '/api/hashtags/search')).status).toBe(400);
        expect((await getAs(aliceId, '/api/hashtags/search?q=a%20b')).status).toBe(400);
    });

    it('ne révèle pas un hashtag utilisé seulement en privé', async () => {
        await post(aliceId, `#${P}secret`, { visibility: 'FRIENDS' });
        const response = await getAs(carolId, `/api/hashtags/search?q=${P}secret`);
        expect(response.body.hashtags).toEqual([]);
    });
});

describe('GET /api/hashtags/:name/posts', () => {
    it('renvoie les publications du hashtag, les plus récentes d abord', async () => {
        const first = await post(aliceId, `Premier #${P}alpes`);
        const second = await post(bobId, `Second #${P}Alpes`);
        await post(bobId, `#${P}autre`);

        const response = await getAs(carolId, `/api/hashtags/${P}ALPES/posts`);
        expect(response.status).toBe(200);
        expect(response.body.hashtag).toBe(`${P}alpes`);
        expect(response.body.posts.map((p: { id: number }) => p.id)).toEqual([second, first]);
    });

    it('applique la visibilité amis', async () => {
        await prisma.friendship.create({ data: { userId: aliceId, friendId: bobId, status: 'ACCEPTED' } });
        const privateId = await post(aliceId, `#${P}amis`, { visibility: 'FRIENDS' });

        const asBob = await getAs(bobId, `/api/hashtags/${P}amis/posts`);
        const asAlice = await getAs(aliceId, `/api/hashtags/${P}amis/posts`);
        const asCarol = await getAs(carolId, `/api/hashtags/${P}amis/posts`);

        expect(asBob.body.posts.map((p: { id: number }) => p.id)).toEqual([privateId]);
        expect(asAlice.body.posts.map((p: { id: number }) => p.id)).toEqual([privateId]);
        expect(asCarol.body.posts).toEqual([]);
    });

    it('exclut les publications masquées par la modération', async () => {
        await post(aliceId, `#${P}modere`, { isHidden: true });
        const response = await getAs(bobId, `/api/hashtags/${P}modere/posts`);
        expect(response.body.posts).toEqual([]);
    });

    it('ne renvoie ni mot de passe ni email', async () => {
        await post(aliceId, `#${P}fuite`);
        const body = JSON.stringify((await getAs(bobId, `/api/hashtags/${P}fuite/posts`)).body);
        expect(body).not.toContain('password');
        expect(body).not.toContain('@vistagram.local');
    });

    it('renvoie 404 pour un hashtag inconnu et 400 pour un nom invalide', async () => {
        expect((await getAs(aliceId, `/api/hashtags/${P}inconnu/posts`)).status).toBe(404);
        expect((await getAs(aliceId, '/api/hashtags/a-b/posts')).status).toBe(400);
    });
});
