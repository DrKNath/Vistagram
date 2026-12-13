import type { Request, Response } from 'express';
import { HashtagsError, listPostsByHashtag, listTrending, searchHashtags } from './hashtags.js';
import {
    POSTS_LIMIT,
    SEARCH_LIMIT,
    TRENDING_DAYS,
    TRENDING_LIMIT,
    parseHashtagParam,
    parsePositiveInt,
    parseSearchQuery,
} from './hashtags.validation.js';

/** Traduit une exception en réponse d'erreur. */
function fail(res: Response, err: unknown): Response {
    if (err instanceof HashtagsError) {
        return res.status(err.status).json({ status: 'ERROR', errors: [err.message] });
    }
    console.error(err);
    return res.status(500).json({ status: 'ERROR', errors: ['Erreur serveur.'] });
}

/** `GET /api/hashtags/trending?days=7&limit=10` — hashtags tendance. */
export async function getTrending(req: Request, res: Response) {
    const days = parsePositiveInt(req.query.days, TRENDING_DAYS.fallback, TRENDING_DAYS.max);
    const limit = parsePositiveInt(req.query.limit, TRENDING_LIMIT.fallback, TRENDING_LIMIT.max);

    try {
        const hashtags = await listTrending(days, limit);
        return res.json({ status: 'OK', days, hashtags });
    } catch (err) {
        return fail(res, err);
    }
}

/** `GET /api/hashtags/search?q=voy` — hashtags commençant par `q`. */
export async function getSearch(req: Request, res: Response) {
    const prefix = parseSearchQuery(req.query.q);

    if (prefix === null) {
        return res.status(400).json({
            status: 'ERROR',
            errors: ['q doit contenir des lettres, chiffres ou « _ » (50 caractères maximum).'],
        });
    }

    const limit = parsePositiveInt(req.query.limit, SEARCH_LIMIT.fallback, SEARCH_LIMIT.max);

    try {
        const hashtags = await searchHashtags(prefix, limit);
        return res.json({ status: 'OK', hashtags });
    } catch (err) {
        return fail(res, err);
    }
}

/** `GET /api/hashtags/:name/posts` — publications visibles portant ce hashtag. */
export async function getHashtagPosts(req: Request, res: Response) {
    const name = parseHashtagParam(req.params.name);

    if (name === null) {
        return res.status(400).json({ status: 'ERROR', errors: ['Nom de hashtag invalide.'] });
    }

    const limit = parsePositiveInt(req.query.limit, POSTS_LIMIT.fallback, POSTS_LIMIT.max);

    try {
        const posts = await listPostsByHashtag(name, req.userId as number, limit);
        return res.json({ status: 'OK', hashtag: name, posts });
    } catch (err) {
        return fail(res, err);
    }
}
