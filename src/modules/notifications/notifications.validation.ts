/** Bornes du paramètre `?limit=` de `GET /api/notifications`. */
export const LIST_LIMIT = { fallback: 20, max: 50 } as const;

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
