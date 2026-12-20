import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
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
import { AlbumsModule } from './albums.module';
import { AlbumsService } from './albums.service';

describe('AlbumsService with PostgreSQL', () => {
  let prisma: PrismaService;
  let service: AlbumsService;

  beforeAll(async () => {
    const module = await createIntegrationModule(AlbumsModule);
    prisma = module.get(PrismaService);
    service = module.get(AlbumsService);
    return () => module.close();
  });

  beforeEach(() => cleanupDatabase(prisma));

  it('saves an album for its owner', async () => {
    const owner = await createUser(prisma);

    const album = await service.create(owner.id, { title: 'Summer' });

    expect(album).toMatchObject({ title: 'Summer', userId: owner.id });
    expect(await service.findOne(album.id, owner.id)).toEqual(album);
  });

  it('reports a missing album', async () => {
    const owner = await createUser(prisma);
    await expect(service.findOne(randomUUID(), owner.id)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('persists a new title without changing the owner', async () => {
    const album = await createAlbum(prisma, { title: 'Old' });
    await service.update(album.id, album.userId, { title: 'New' });

    expect(await service.findOne(album.id, album.userId)).toMatchObject({
      title: 'New',
      userId: album.userId,
    });
  });

  it('rejects a title change by another user', async () => {
    const album = await createAlbum(prisma);
    const stranger = await createUser(prisma);

    await expect(
      service.update(album.id, stranger.id, { title: 'Changed' }),
    ).rejects.toThrow(ForbiddenException);
    expect(await service.findOne(album.id, album.userId)).toEqual(album);
  });

  it('keeps the album when another user tries to delete it', async () => {
    const album = await createAlbum(prisma);
    const stranger = await createUser(prisma);

    await expect(service.remove(album.id, stranger.id)).rejects.toThrow(
      ForbiddenException,
    );
    expect(await service.findOne(album.id, album.userId)).toEqual(album);
  });

  it('deletes photos and their comments together with the album', async () => {
    const album = await createAlbum(prisma);
    const photo = await createPhoto(prisma, album.id);
    const comment = await createComment(prisma, photo.id, album.userId);

    await service.remove(album.id, album.userId);

    expect(
      await prisma.album.findUnique({ where: { id: album.id } }),
    ).toBeNull();
    expect(
      await prisma.photo.findUnique({ where: { id: photo.id } }),
    ).toBeNull();
    expect(
      await prisma.comment.findUnique({ where: { id: comment.id } }),
    ).toBeNull();
    expect(await prisma.user.count({ where: { id: album.userId } })).toBe(1);
  });

  it('paginates photos with equal timestamps without skipping or repeating them', async () => {
    const album = await createAlbum(prisma);
    const createdAt = new Date('2026-01-01T00:00:00Z');
    const a = await createPhoto(prisma, album.id, { createdAt });
    const b = await createPhoto(prisma, album.id, { createdAt });
    const [first, second] = a.id > b.id ? [a, b] : [b, a];

    const page = await service.findPhotos(album.id, album.userId, { limit: 1 });
    expect(page).toEqual({
      items: [first],
      hasMore: true,
      nextCursor: first.id,
    });
    const last = await service.findPhotos(album.id, album.userId, {
      limit: 1,
      cursor: first.id,
    });
    expect(last).toEqual({ items: [second], hasMore: false, nextCursor: null });
  });

  it('rejects a cursor from another album of the same owner', async () => {
    const album = await createAlbum(prisma);
    const other = await createAlbum(prisma, { userId: album.userId });
    const photo = await createPhoto(prisma, other.id);

    await expect(
      service.findPhotos(album.id, album.userId, {
        limit: 1,
        cursor: photo.id,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('returns an empty photo page to the owner of an empty album', async () => {
    const album = await createAlbum(prisma);
    const page = await service.findPhotos(album.id, album.userId, { limit: 1 });
    expect(page).toEqual({ items: [], hasMore: false, nextCursor: null });
  });

  it('denies access to photos in an album owned by another user', async () => {
    const album = await createAlbum(prisma);
    const stranger = await createUser(prisma);
    await createPhoto(prisma, album.id);

    await expect(
      service.findPhotos(album.id, stranger.id, { limit: 10 }),
    ).rejects.toThrow(ForbiddenException);
  });
});
