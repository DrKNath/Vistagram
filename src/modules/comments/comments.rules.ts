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
