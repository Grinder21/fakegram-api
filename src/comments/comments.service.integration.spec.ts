import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createAlbum,
  createComment,
  createPhoto,
  createUser,
} from '../../test/factories';
import { cleanupDatabase } from '../../test/utils/cleanup';
import { createIntegrationModule } from '../../test/utils/integration-module';
import { PrismaService } from '../prisma/prisma.service';
import { CommentsModule } from './comments.module';
import { CommentsService } from './comments.service';

describe('CommentsService with PostgreSQL', () => {
  let prisma: PrismaService;
  let service: CommentsService;

  beforeAll(async () => {
    const module = await createIntegrationModule(CommentsModule);
    prisma = module.get(PrismaService);
    service = module.get(CommentsService);
    return () => module.close();
  });

  beforeEach(() => cleanupDatabase(prisma));

  it('saves the body, author and photo of a comment', async () => {
    const album = await createAlbum(prisma);
    const photo = await createPhoto(prisma, album.id);
    const dto = { photoId: photo.id, body: 'Hello' };

    const comment = await service.create(album.userId, dto);
    expect(comment).toMatchObject({ ...dto, userId: album.userId });
    expect(
      await prisma.comment.findUnique({ where: { id: comment.id } }),
    ).toEqual(comment);
  });

  it('rejects a comment on a missing photo', async () => {
    const user = await createUser(prisma);

    await expect(
      service.create(user.id, { photoId: randomUUID(), body: 'Hello' }),
    ).rejects.toThrow(NotFoundException);
    expect(await prisma.comment.count()).toBe(0);
  });

  it.each(['author', 'photo owner'] as const)(
    'allows deletion by the %s',
    async (role) => {
      const album = await createAlbum(prisma);
      const photo = await createPhoto(prisma, album.id);
      const author = await createUser(prisma);
      const comment = await createComment(prisma, photo.id, author.id);
      const other = await createComment(prisma, photo.id, album.userId);

      const actor = role === 'author' ? author.id : album.userId;
      await service.remove(comment.id, actor);

      expect(await prisma.comment.findMany()).toEqual([other]);
      expect(await prisma.photo.count()).toBe(1);
    },
  );

  it('keeps the comment if the caller is neither the author nor the photo owner', async () => {
    const album = await createAlbum(prisma);
    const photo = await createPhoto(prisma, album.id);
    const comment = await createComment(prisma, photo.id, album.userId);
    const stranger = await createUser(prisma);

    await expect(service.remove(comment.id, stranger.id)).rejects.toThrow(
      ForbiddenException,
    );
    expect(await prisma.comment.findMany()).toEqual([comment]);
  });

  it('reports a missing comment', async () => {
    const user = await createUser(prisma);
    await expect(service.remove(randomUUID(), user.id)).rejects.toThrow(
      NotFoundException,
    );
  });
});
