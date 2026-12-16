import { prisma } from '../../config/db.js';

export class UsersService {
    static async getById(id: number) {
        return prisma.user.findUnique({
            where: { id },
            select: {
                id: true,
                username: true,
                email: true,
                createdAt: true,
            },
        });
    }

    static async search(query: string, excludeId: number) {
        return prisma.user.findMany({
            where: {
                username: { contains: query },
                id: { not: excludeId },
            },
            select: { id: true, username: true, avatar: true },
            orderBy: { username: 'asc' },
            take: 10,
        });
    }

    static async updateProfile(id: number, data: { username?: string; bio?: string; avatar?: string }) {
        return prisma.user.update({
            where: { id },
            // Never pass req.body directly: role/isBanned/authVersion are privileged fields.
            data: {
                ...(typeof data.username === 'string' ? { username: data.username.trim() } : {}),
                ...(typeof data.bio === 'string' ? { bio: data.bio } : {}),
                ...(typeof data.avatar === 'string' ? { avatar: data.avatar } : {}),
            },
            select: {
                id: true,
                username: true,
                bio: true,
                avatar: true,
            },
        });
    }

    static async deleteAccount(id: number) {
        return prisma.$transaction(async tx => {
            const memberships = await tx.conversationParticipant.findMany({
                where: { userId: id },
                select: { conversationId: true, conversation: { select: { isGroup: true } } },
            });
            const deleted = await tx.user.deleteMany({ where: { id } });
            if (!deleted.count) return false;

            // Les notifications ne sont pas reliées à User par une clé étrangère.
            await tx.notification.deleteMany({ where: { userId: id } });

            for (const { conversationId, conversation } of memberships) {
                const remaining = await tx.conversationParticipant.findMany({
                    where: { conversationId },
                    orderBy: [{ joinedAt: 'asc' }, { id: 'asc' }],
                    select: { id: true, role: true },
                });
                if (!remaining.length) {
                    await tx.conversation.delete({ where: { id: conversationId } });
                } else if (conversation.isGroup && !remaining.some(member => member.role === 'ADMIN')) {
                    await tx.conversationParticipant.update({
                        where: { id: remaining[0].id },
                        data: { role: 'ADMIN' },
                    });
                }
            }

            return true;
        });
    }
}
