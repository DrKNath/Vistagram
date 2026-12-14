import { describe, it, expect } from 'vitest';
import { checkCommentDeletion } from '../../../src/modules/comments/comments.rules';

describe('checkCommentDeletion', () => {
    it('autorise l\'auteur du commentaire', () => {
        expect(checkCommentDeletion({ userId: 1, postId: 5 }, 5, 1)).toEqual({ ok: true });
    });
    it('refuse un autre utilisateur (403)', () => {
        expect(checkCommentDeletion({ userId: 1, postId: 5 }, 5, 2)).toMatchObject({ ok: false, status: 403 });
    });
    it('renvoie 404 si le commentaire est absent ou sur une autre publication', () => {
        expect(checkCommentDeletion(null, 5, 1)).toMatchObject({ ok: false, status: 404 });
        expect(checkCommentDeletion({ userId: 1, postId: 6 }, 5, 1)).toMatchObject({ ok: false, status: 404 });
    });
});
