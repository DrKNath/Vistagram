import { prisma } from '../../config/db.js';
import { extractHashtags } from '../hashtags/hashtags.rules.js';
import type { CreatePostInput, PostResponse } from './posts.types.js';

export class PostsError extends Error {
    status: number;

    constructor(message: string, status = 400) {
        super(message);
        this.status = status;
    }
}

const AUTHOR_SELECT = {
    id: true,
    username: true,
    avatar: true,
} as const;

type PostWithAuthor = {
    id: number;
    content: string | null;
    mediaUrl: string | null;
    visibility: string;
    createdAt: Date;
    userId: number;
    user: { id: number; username: string; avatar: string | null };
};

// Publication du fil enrichie des compteurs d'interactions (lecture du fil uniquement)
export type FeedPostResponse = PostResponse & {
    likesCount: number;
    likedByMe: boolean;
    commentsCount: number;
};

/** Fonction pure : ajoute les likes, « déjà liké » et le nombre de commentaires à une publication du fil. */
export function toFeedPostResponse(
    post: PostWithAuthor & { _count: { likes: number; comments: number }; likes: { id: number }[] },
): FeedPostResponse {
    return {
        ...toPostResponse(post),
        likesCount: post._count.likes,
        likedByMe: post.likes.length > 0,
        commentsCount: post._count.comments,
    };
}

function toPostResponse(post: PostWithAuthor): PostResponse {
    return {
        id: post.id,
        content: post.content ?? '',
        mediaUrl: post.mediaUrl,
        visibility: post.visibility,
        createdAt: post.createdAt,
        author: post.user,
    };
}

export class PostsService {
    // Crée un post pour l'utilisateur authentifié
    static async create(userId: number, input: CreatePostInput): Promise<PostResponse> {
        const post = await prisma.post.create({
            data: {
                content: input.content.trim(),
                mediaUrl: input.mediaUrl ?? null,
                visibility: input.visibility.toUpperCase(),
                userId,
                // Même opération que le post : jamais de post enregistré sans ses hashtags.
                hashtags: {
                    create: extractHashtags(input.content).map((name) => ({
                        hashtag: { connectOrCreate: { where: { name }, create: { name } } },
                    })),
                },
            },
            include: { user: { select: AUTHOR_SELECT } },
        });

        return toPostResponse(post);
    }

    // Renvoie les IDs des amis "acceptés" d'un utilisateur (relation symétrique :
    // une amitié peut avoir été initiée dans un sens ou dans l'autre)
    static async getFriendIds(userId: number): Promise<number[]> {
        const friendships = await prisma.friendship.findMany({
            where: {
                status: 'ACCEPTED',
                OR: [{ userId }, { friendId: userId }],
            },
            select: { userId: true, friendId: true },
        });

        return friendships.map((f) => (f.userId === userId ? f.friendId : f.userId));
    }

    // Fil d'actualité : posts publics + posts "amis" des amis du viewer + ses propres posts
    static async getFeed(viewerId: number): Promise<FeedPostResponse[]> {
        const friendIds = await PostsService.getFriendIds(viewerId);

        const posts = await prisma.post.findMany({
            where: {
                isHidden: false,
                OR: [
                    { visibility: 'PUBLIC' },
                    { userId: viewerId },
                    { visibility: 'FRIENDS', userId: { in: friendIds } },
                ],
            },
            orderBy: { createdAt: 'desc' },
            include: {
                user: { select: AUTHOR_SELECT },
                _count: { select: { likes: true, comments: true } },
                likes: { where: { userId: viewerId }, select: { id: true } },
            },
        });

        return posts.map(toFeedPostResponse);
    }

    // Lecture d'un post précis, avec vérification de la visibilité
    static async getById(postId: number, viewerId: number): Promise<PostResponse> {
        const post = await prisma.post.findUnique({
            where: { id: postId },
            include: { user: { select: AUTHOR_SELECT } },
        });

        if (!post || post.isHidden) {
            throw new PostsError('Post introuvable.', 404);
        }

        if (post.visibility === 'FRIENDS' && post.userId !== viewerId) {
            const friendIds = await PostsService.getFriendIds(viewerId);

            if (!friendIds.includes(post.userId)) {
                throw new PostsError("Ce post est réservé aux amis de l'auteur.", 403);
            }
        }

        return toPostResponse(post);
    }

    // Suppression : uniquement par l'auteur du post
    static async remove(postId: number, userId: number): Promise<void> {
        const post = await prisma.post.findUnique({ where: { id: postId } });

        if (!post) {
            throw new PostsError('Post introuvable.', 404);
        }

        if (post.userId !== userId) {
            throw new PostsError('Vous ne pouvez supprimer que vos propres posts.', 403);
        }

        await prisma.post.delete({ where: { id: postId } });
    }

    // Modification : uniquement par l'auteur du post
    static async update(postId: number, userId: number, input: CreatePostInput): Promise<PostResponse> {
        const existing = await prisma.post.findUnique({ where: { id: postId } });

        if (!existing) {
            throw new PostsError('Post introuvable.', 404);
        }

        if (existing.userId !== userId) {
            throw new PostsError('Vous ne pouvez modifier que vos propres posts.', 403);
        }

        const post = await prisma.post.update({
            where: { id: postId },
            data: {
                content: input.content.trim(),
                mediaUrl: input.mediaUrl, // undefined : le média existant est conservé
                visibility: input.visibility.toUpperCase(),
            },
            include: { user: { select: AUTHOR_SELECT } },
        });

        return toPostResponse(post);
    }
}
