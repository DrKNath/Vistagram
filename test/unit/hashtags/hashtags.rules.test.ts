import { describe, it, expect } from 'vitest';
import {
    MAX_HASHTAGS_PER_POST,
    extractHashtags,
    normalizeHashtag,
    rankTrends,
    trendWindowStart,
} from '../../../src/modules/hashtags/hashtags.rules';
import { parsePositiveInt } from '../../../src/modules/hashtags/hashtags.validation';

describe('normalizeHashtag', () => {
    it('retire le # et met en minuscules', () => {
        expect(normalizeHashtag('#Voyage')).toBe('voyage');
    });

    it('garde les accents et les chiffres', () => {
        expect(normalizeHashtag('Été2026')).toBe('été2026');
    });

    it('refuse vide, espaces, ponctuation et noms trop longs', () => {
        expect(normalizeHashtag('#')).toBeNull();
        expect(normalizeHashtag('deux mots')).toBeNull();
        expect(normalizeHashtag('a-b')).toBeNull();
        expect(normalizeHashtag('x'.repeat(51))).toBeNull();
    });
});

describe('extractHashtags', () => {
    it('trouve les hashtags dans le texte', () => {
        expect(extractHashtags('Coucher de soleil #Alpes #montagne!')).toEqual(['alpes', 'montagne']);
    });

    it('retire les doublons sans tenir compte de la casse', () => {
        expect(extractHashtags('#Ski #ski #SKI')).toEqual(['ski']);
    });

    it('ignore un # collé à un mot ou une entité HTML', () => {
        expect(extractHashtags('mail a#b et &#39; ok')).toEqual([]);
    });

    it('accepte un hashtag en début de texte', () => {
        expect(extractHashtags('#debut du texte')).toEqual(['debut']);
    });

    it('renvoie une liste vide sans texte', () => {
        expect(extractHashtags(null)).toEqual([]);
        expect(extractHashtags('')).toEqual([]);
    });

    it('limite le nombre de hashtags par publication', () => {
        const text = Array.from({ length: 40 }, (_, i) => `#tag${i}`).join(' ');
        expect(extractHashtags(text)).toHaveLength(MAX_HASHTAGS_PER_POST);
    });
});

describe('rankTrends', () => {
    const day = (n: number) => new Date(Date.UTC(2026, 11, n));

    it('classe par nombre de publications', () => {
        const trends = rankTrends(
            [
                { name: 'ski', createdAt: day(1) },
                { name: 'mer', createdAt: day(2) },
                { name: 'ski', createdAt: day(3) },
            ],
            10,
        );
        expect(trends).toEqual([
            { name: 'ski', postCount: 2, lastUsedAt: day(3) },
            { name: 'mer', postCount: 1, lastUsedAt: day(2) },
        ]);
    });

    it('départage par usage le plus récent puis par nom', () => {
        const trends = rankTrends(
            [
                { name: 'b', createdAt: day(1) },
                { name: 'c', createdAt: day(5) },
                { name: 'a', createdAt: day(1) },
            ],
            10,
        );
        expect(trends.map((t) => t.name)).toEqual(['c', 'a', 'b']);
    });

    it('respecte la limite', () => {
        const usages = ['a', 'b', 'c'].map((name) => ({ name, createdAt: day(1) }));
        expect(rankTrends(usages, 2)).toHaveLength(2);
    });
});

describe('trendWindowStart', () => {
    it('recule du nombre de jours demandé', () => {
        expect(trendWindowStart(new Date('2026-12-14T12:00:00Z'), 7)).toEqual(new Date('2026-12-07T12:00:00Z'));
    });
});

describe('parsePositiveInt', () => {
    it('retombe sur la valeur par défaut si invalide', () => {
        expect(parsePositiveInt(undefined, 10, 50)).toBe(10);
        expect(parsePositiveInt('abc', 10, 50)).toBe(10);
        expect(parsePositiveInt('-3', 10, 50)).toBe(10);
        expect(parsePositiveInt('2.5', 10, 50)).toBe(10);
    });

    it('borne au maximum', () => {
        expect(parsePositiveInt('500', 10, 50)).toBe(50);
        expect(parsePositiveInt('5', 10, 50)).toBe(5);
    });
});
