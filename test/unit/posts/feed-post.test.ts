import { describe, it, expect } from 'vitest';
import { toFeedPostResponse } from '../../../src/modules/posts/posts.service';

const base = {
    id: 1,
    content: 'Bonjour',
    mediaUrl: null,
    visibility: 'PUBLIC',
    createdAt: new Date('2026-12-15T10:00:00Z'),
    userId: 7,
    user: { id: 7, username: 'auteur', avatar: null },
};

describe('toFeedPostResponse', () => {
    it('ajoute les compteurs et « déjà liké »', () => {
        const post = toFeedPostResponse({ ...base, _count: { likes: 3, comments: 2 }, likes: [{ id: 9 }] });
        expect(post).toMatchObject({ id: 1, likesCount: 3, likedByMe: true, commentsCount: 2, author: base.user });
    });

    it('indique « pas liké » quand le lecteur n\'a pas de like', () => {
        const post = toFeedPostResponse({ ...base, _count: { likes: 0, comments: 0 }, likes: [] });
        expect(post).toMatchObject({ likesCount: 0, likedByMe: false, commentsCount: 0 });
    });
});
