import { randomUUID } from 'node:crypto';
import type { Album } from '../../src/generated/prisma/client';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { createUser } from './user.factory';

export async function createAlbum(
  prisma: PrismaService,
  overrides: Partial<Pick<Album, 'userId' | 'title' | 'createdAt'>> = {},
) {
  const userId = overrides.userId ?? (await createUser(prisma)).id;
  return prisma.album.create({
    data: {
      userId,
      title: overrides.title ?? `Album ${randomUUID()}`,
      createdAt: overrides.createdAt,
    },
  });
}
