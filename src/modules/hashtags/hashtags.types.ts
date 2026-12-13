/** Une utilisation d'un hashtag par une publication, brute (avant agrégation). */
export type HashtagUsage = {
    name: string;
    createdAt: Date;
};

/** Un hashtag tendance, tel que renvoyé par l'API. */
export type TrendingHashtag = {
    name: string;
    postCount: number;
    lastUsedAt: Date;
};

/** Résultat d'une recherche de hashtag. */
export type HashtagSearchResult = {
    name: string;
    postCount: number;
};

/** Publication renvoyée par `GET /api/hashtags/:name/posts`. */
export type HashtagPostResponse = {
    id: number;
    content: string;
    mediaUrl: string | null;
    visibility: string;
    createdAt: Date;
    author: { id: number; username: string; avatar: string | null };
};
