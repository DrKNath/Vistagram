import type { HashtagUsage, TrendingHashtag } from './hashtags.types.js';

/** Longueur maximale d'un hashtag, sans le « # ». */
export const MAX_HASHTAG_LENGTH = 50;

/** Nombre maximal de hashtags retenus par publication. */
export const MAX_HASHTAGS_PER_POST = 30;

/** Un hashtag valide : lettres (accents compris), chiffres et « _ ». */
const HASHTAG_BODY = /^[\p{L}\p{N}_]+$/u;

/**
 * Un « # » n'ouvre un hashtag qu'en début de texte ou après un caractère qui
 * n'est pas une lettre, un chiffre, « _ » ou « & » : « a#b » ou « &#39; » ne
 * sont pas des hashtags.
 */
const HASHTAG_IN_TEXT = /(?:^|[^\p{L}\p{N}_&])#([\p{L}\p{N}_]+)/gu;

/**
 * Normalise un nom de hashtag : retire un éventuel « # » initial, met en
 * minuscules (forme Unicode NFC pour que « é » s'écrive toujours pareil).
 *
 * @param raw Nom saisi par l'utilisateur.
 * @return Le nom normalisé, ou `null` s'il est vide, trop long ou contient
 *         des caractères interdits.
 */
export function normalizeHashtag(raw: string): string | null {
    const name = raw.trim().replace(/^#/, '').normalize('NFC').toLowerCase();

    if (name.length === 0 || name.length > MAX_HASHTAG_LENGTH || !HASHTAG_BODY.test(name)) {
        return null;
    }
    return name;
}

/**
 * Extrait les hashtags d'un texte de publication.
 *
 * Les doublons (même après normalisation) sont retirés, l'ordre d'apparition
 * est conservé, et le résultat est borné à {@link MAX_HASHTAGS_PER_POST}.
 *
 * @param text Texte de la publication.
 * @return Les noms normalisés, sans « # ».
 */
export function extractHashtags(text: string | null | undefined): string[] {
    if (!text) {
        return [];
    }

    const names: string[] = [];

    for (const match of text.matchAll(HASHTAG_IN_TEXT)) {
        const name = normalizeHashtag(match[1]);

        if (name !== null && !names.includes(name)) {
            names.push(name);
            if (names.length === MAX_HASHTAGS_PER_POST) {
                break;
            }
        }
    }
    return names;
}

/**
 * Classe les hashtags à partir de leurs utilisations.
 *
 * Ordre : nombre de publications décroissant, puis utilisation la plus
 * récente, puis ordre alphabétique pour un résultat stable.
 *
 * @param usages Une entrée par couple (publication, hashtag).
 * @param limit Nombre maximal de hashtags renvoyés.
 * @return Les hashtags tendance.
 */
export function rankTrends(usages: HashtagUsage[], limit: number): TrendingHashtag[] {
    const byName = new Map<string, TrendingHashtag>();

    for (const usage of usages) {
        const current = byName.get(usage.name);

        if (!current) {
            byName.set(usage.name, { name: usage.name, postCount: 1, lastUsedAt: usage.createdAt });
        } else {
            current.postCount += 1;
            if (usage.createdAt > current.lastUsedAt) {
                current.lastUsedAt = usage.createdAt;
            }
        }
    }

    return [...byName.values()]
        .sort(
            (a, b) =>
                b.postCount - a.postCount ||
                b.lastUsedAt.getTime() - a.lastUsedAt.getTime() ||
                a.name.localeCompare(b.name),
        )
        .slice(0, limit);
}

/**
 * Calcule la date de début de la fenêtre des tendances.
 *
 * @param now Date de référence.
 * @param days Taille de la fenêtre, en jours.
 * @return `now` moins `days` jours.
 */
export function trendWindowStart(now: Date, days: number): Date {
    return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}
