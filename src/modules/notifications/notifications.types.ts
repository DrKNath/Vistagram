/**
 * Catégories de notification reconnues par le serveur.
 *
 * D'autres valeurs pourront s'ajouter aux vagues suivantes ; le champ Prisma
 * reste une simple chaîne (comme Report.status) pour ne pas bloquer leur
 * ajout avec une migration.
 */
export type NotificationType = 'FRIEND_REQUEST' | 'MESSAGE';

/** Cible optionnelle d'une notification (même principe que Report/ModerationLog). */
export type NotificationTarget = {
    targetType?: string;
    targetId?: number;
    link?: string;
};

/** Une notification telle que renvoyée par l'API. */
export type NotificationResponse = {
    id: number;
    type: string;
    content: string;
    targetType: string | null;
    targetId: number | null;
    link: string | null;
    isRead: boolean;
    createdAt: Date;
};
