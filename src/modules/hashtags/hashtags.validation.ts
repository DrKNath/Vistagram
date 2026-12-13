import { normalizeHashtag } from './hashtags.rules.js';

/**
 * Lit un entier positif dans la query string, borné à `max`.
 *
 * Une valeur absente ou invalide retombe sur la valeur par défaut : c'est un
 * réglage d'affichage, pas une donnée qui doit bloquer la requête.
 *
 * @param raw Valeur brute du paramètre.
 * @param fallback Valeur par défaut.
 * @param max Valeur maximale acceptée.
 * @return L'entier validé.
 */
export function parsePositiveInt(raw: unknown, fallback: number, max: number): number {
    if (typeof raw !== 'string') {
        return fallback;
    }
    const value = Number(raw);
    if (!Number.isInteger(value) || value <= 0) {
        return fallback;
    }
    return Math.min(value, max);
}

/** Bornes des paramètres de `GET /api/hashtags/trending`. */
export const TRENDING_LIMIT = { fallback: 10, max: 50 } as const;
export const TRENDING_DAYS = { fallback: 7, max: 30 } as const;

/** Bornes des paramètres des autres listes. */
export const SEARCH_LIMIT = { fallback: 10, max: 20 } as const;
export const POSTS_LIMIT = { fallback: 20, max: 50 } as const;

/**
 * Valide le terme d'une recherche de hashtag (`?q=`).
 *
 * @param raw Valeur brute du paramètre.
 * @return Le préfixe normalisé, ou `null` s'il est invalide.
 */
export function parseSearchQuery(raw: unknown): string | null {
    return typeof raw === 'string' ? normalizeHashtag(raw) : null;
}

/**
 * Valide un nom de hashtag reçu dans l'URL.
 *
 * @param raw Valeur brute du paramètre.
 * @return Le nom normalisé, ou `null` s'il est invalide.
 */
export function parseHashtagParam(raw: unknown): string | null {
    return typeof raw === 'string' ? normalizeHashtag(raw) : null;
}
