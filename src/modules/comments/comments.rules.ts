/** Fonction pure : vérifie qu'un commentaire peut être supprimé par `userId`. */
export function checkCommentDeletion(
    comment: { userId: number; postId: number } | null,
    postId: number,
    userId: number,
): { ok: true } | { ok: false; status: number; message: string } {
    if (!comment || comment.postId !== postId) return { ok: false, status: 404, message: 'Commentaire introuvable.' };
    if (comment.userId !== userId) return { ok: false, status: 403, message: 'Tu ne peux supprimer que tes propres commentaires.' };
    return { ok: true };
}

/**
 * Fonction pure : notification à envoyer à l'auteur d'une publication commentée,
 * ou `null` si l'auteur commente sa propre publication.
 */
export function commentNotification(actorId: number, actorName: string | undefined, ownerId: number, postId: number) {
    if (actorId === ownerId) return null;
    return {
        userId: ownerId,
        content: `${actorName ?? 'Un utilisateur'} a commenté ta publication.`,
        target: { targetType: 'POST', targetId: postId, link: `/feed.html?post=${postId}` },
    };
}
