import { randomUUID } from 'node:crypto';
import type { Photo } from '../../src/generated/prisma/client';
import type { PrismaService } from '../../src/prisma/prisma.service';

export function createPhoto(
  prisma: PrismaService,
  albumId: string,
  overrides: Partial<Pick<Photo, 'url' | 'caption' | 'createdAt'>> = {},
) {
  return prisma.photo.create({
    data: {
      albumId,
      url: `https://example.com/${randomUUID()}.jpg`,
      ...overrides,
    },
  });
}
