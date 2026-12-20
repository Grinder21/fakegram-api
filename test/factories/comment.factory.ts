import type { Comment } from '../../src/generated/prisma/client';
import type { PrismaService } from '../../src/prisma/prisma.service';

export function createComment(
  prisma: PrismaService,
  photoId: string,
  userId: string,
  overrides: Partial<Pick<Comment, 'body' | 'createdAt'>> = {},
) {
  return prisma.comment.create({
    data: { photoId, userId, body: 'Test comment', ...overrides },
  });
}
