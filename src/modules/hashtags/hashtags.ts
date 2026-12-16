import { prisma } from '../../config/db.js';
import { extractHashtags, rankTrends, trendWindowStart } from './hashtags.rules.js';
import type { HashtagPostResponse, HashtagSearchResult, TrendingHashtag } from './hashtags.types.js';

export class HashtagsError extends Error {
    status: number;

    constructor(message: string, status = 400) {
        super(message);
        this.status = status;
    }
}

/**
 * Publications comptées dans les tendances et la recherche : publiques et non
 * masquées. Les publications « amis » n'y entrent jamais, sinon le compteur
 * révélerait du contenu privé à tout le monde.
 */
const PUBLIC_POST = { isHidden: false, visibility: 'PUBLIC' } as const;

const AUTHOR_SELECT = { id: true, username: true, avatar: true } as const;

/** Identifiants des amis confirmés (la relation peut être stockée dans les deux sens). */
async function friendIdsOf(userId: number): Promise<number[]> {
    const rows = await prisma.friendship.findMany({
        where: { status: 'ACCEPTED', OR: [{ userId }, { friendId: userId }] },
        select: { userId: true, friendId: true },
    });
    return rows.map((row) => (row.userId === userId ? row.friendId : row.userId));
}

/**
 * Hashtags les plus utilisés sur la période.
 *
 * @param days Taille de la fenêtre, en jours.
 * @param limit Nombre maximal de hashtags.
 * @param now Date de référence (injectable pour les tests).
 */
export async function listTrending(days: number, limit: number, now = new Date()): Promise<TrendingHashtag[]> {
    const usages = await prisma.postHashtag.findMany({
        where: { createdAt: { gte: trendWindowStart(now, days) }, post: PUBLIC_POST },
        select: { createdAt: true, hashtag: { select: { name: true } } },
    });

    return rankTrends(
        usages.map((usage) => ({ name: usage.hashtag.name, createdAt: usage.createdAt })),
        limit,
    );
}

/**
 * Recherche les hashtags qui commencent par `prefix`.
 *
 * @param prefix Préfixe déjà normalisé.
 * @param limit Nombre maximal de résultats.
 * @return Les hashtags, les plus utilisés d'abord.
 */
export async function searchHashtags(prefix: string, limit: number): Promise<HashtagSearchResult[]> {
    const rows = await prisma.hashtag.findMany({
        where: { name: { startsWith: prefix } },
        select: {
            name: true,
            _count: { select: { posts: { where: { post: PUBLIC_POST } } } },
        },
        orderBy: { name: 'asc' },
        take: 100,
    });

    return rows
        .map((row) => ({ name: row.name, postCount: row._count.posts }))
        .filter((row) => row.postCount > 0)
        .sort((a, b) => b.postCount - a.postCount || a.name.localeCompare(b.name))
        .slice(0, limit);
}

/**
 * Publications portant un hashtag, visibles par `viewerId` : publiques, les
 * siennes, et celles « amis » de ses amis. Même règle que le fil d'actualité.
 *
 * @param name Nom normalisé du hashtag.
 * @param viewerId Utilisateur connecté.
 * @param limit Nombre maximal de publications.
 * @throws HashtagsError 404 si le hashtag n'existe pas.
 */
export async function listPostsByHashtag(
    name: string,
    viewerId: number,
    limit: number,
): Promise<HashtagPostResponse[]> {
    const hashtag = await prisma.hashtag.findUnique({ where: { name }, select: { id: true } });

    if (!hashtag) {
        throw new HashtagsError('Hashtag introuvable.', 404);
    }

    const friendIds = await friendIdsOf(viewerId);
    const posts = await prisma.post.findMany({
        where: {
            isHidden: false,
            hashtags: { some: { hashtagId: hashtag.id } },
            OR: [
                { visibility: 'PUBLIC' },
                { userId: viewerId },
                { visibility: 'FRIENDS', userId: { in: friendIds } },
            ],
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        include: { user: { select: AUTHOR_SELECT } },
    });

    return posts.map((post) => ({
        id: post.id,
        content: post.content ?? '',
        mediaUrl: post.mediaUrl,
        visibility: post.visibility,
        createdAt: post.createdAt,
        author: post.user,
    }));
}

/**
 * Remplace les hashtags d'une publication par ceux trouvés dans son texte.
 *
 * La création d'une publication enregistre déjà ses hashtags (posts.service.ts).
 * Cette fonction sert à les recalculer quand le texte change ; la modification
 * d'une publication ne l'appelle pas encore.
 *
 * @param postId Publication concernée.
 * @param content Texte de la publication.
 * @return Les noms de hashtags enregistrés.
 */
export async function syncPostHashtags(postId: number, content: string | null): Promise<string[]> {
    const names = extractHashtags(content);

    await prisma.$transaction(async (tx) => {
        await tx.postHashtag.deleteMany({ where: { postId } });

        for (const name of names) {
            const hashtag = await tx.hashtag.upsert({
                where: { name },
                create: { name },
                update: {},
                select: { id: true },
            });
            await tx.postHashtag.create({ data: { postId, hashtagId: hashtag.id } });
        }
    });

    return names;
}
