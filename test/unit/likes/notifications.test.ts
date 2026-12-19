import { describe, it, expect } from 'vitest';
import { likeNotification } from '../../../src/modules/likes/likes';
import { commentNotification } from '../../../src/modules/comments/comments.rules';

describe('likeNotification / commentNotification', () => {
    it('ne notifie pas une action sur sa propre publication', () => {
        expect(likeNotification(1, 'moi', 1, 5)).toBeNull();
        expect(commentNotification(1, 'moi', 1, 5)).toBeNull();
    });

    it('construit le message et la cible pour l\'auteur', () => {
        expect(likeNotification(2, 'lea', 1, 5)).toEqual({
            userId: 1,
            content: 'lea a aimé ta publication.',
            target: { targetType: 'POST', targetId: 5, link: '/feed.html?post=5' },
        });
        expect(commentNotification(2, undefined, 1, 5)?.content).toBe('Un utilisateur a commenté ta publication.');
    });
});
