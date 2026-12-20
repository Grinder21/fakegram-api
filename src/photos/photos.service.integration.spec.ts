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
import { PhotosModule } from './photos.module';
import { PhotosService } from './photos.service';

describe('PhotosService with PostgreSQL', () => {
  let prisma: PrismaService;
  let service: PhotosService;

  beforeAll(async () => {
    const module = await createIntegrationModule(PhotosModule);
    prisma = module.get(PrismaService);
    service = module.get(PhotosService);
    return () => module.close();
  });

  beforeEach(() => cleanupDatabase(prisma));

  it('creates a photo in an owned album and returns only its public fields', async () => {
    const album = await createAlbum(prisma);
    const dto = {
      albumId: album.id,
      url: 'https://example.com/image.jpg',
      thumbnailUrl: 'https://example.com/thumb.jpg',
      caption: 'Beach',
    };
    const photo = await service.create(album.userId, dto);

    expect(photo).toMatchObject(dto);
    const loaded = await service.findOne(photo.id, album.userId);
    expect(loaded).toEqual(photo);
    expect(loaded).not.toHaveProperty('album');
  });

  it('cannot add a photo to a missing album', async () => {
    const user = await createUser(prisma);
    await expect(
      service.create(user.id, {
        albumId: randomUUID(),
        url: 'https://example.com/image.jpg',
      }),
    ).rejects.toThrow(NotFoundException);
    expect(await prisma.photo.count()).toBe(0);
  });

  it('cannot add a photo to another user’s album', async () => {
    const album = await createAlbum(prisma);
    const stranger = await createUser(prisma);
    await expect(
      service.create(stranger.id, {
        albumId: album.id,
        url: 'https://example.com/image.jpg',
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(await prisma.photo.count()).toBe(0);
  });

  it('reports a missing photo', async () => {
    const user = await createUser(prisma);
    await expect(service.findOne(randomUUID(), user.id)).rejects.toThrow(
      NotFoundException,
    );
  });

  it.each(['read', 'edit', 'delete'] as const)(
    'denies a non-owner permission to %s a photo and leaves it intact',
    async (operation) => {
      const album = await createAlbum(prisma);
      const photo = await createPhoto(prisma, album.id, { caption: 'Initial' });
      const stranger = await createUser(prisma);
      const actions = {
        read: () => service.findOne(photo.id, stranger.id),
        edit: () =>
          service.update(photo.id, stranger.id, { caption: 'Changed' }),
        delete: () => service.remove(photo.id, stranger.id),
      };

      await expect(actions[operation]()).rejects.toThrow(ForbiddenException);
      expect(await service.findOne(photo.id, album.userId)).toEqual(photo);
    },
  );

  it('changes just the caption', async () => {
    const album = await createAlbum(prisma);
    const photo = await createPhoto(prisma, album.id, { caption: 'Old' });
    await service.update(photo.id, album.userId, { caption: 'New' });

    expect(await service.findOne(photo.id, album.userId)).toMatchObject({
      caption: 'New',
      albumId: album.id,
      url: photo.url,
    });
  });

  it('rejects an empty update without changing the photo', async () => {
    const album = await createAlbum(prisma);
    const photo = await createPhoto(prisma, album.id);
    await expect(service.update(photo.id, album.userId, {})).rejects.toThrow(
      BadRequestException,
    );
    expect(await service.findOne(photo.id, album.userId)).toEqual(photo);
  });

  it('removes the photo and its comments but keeps the album', async () => {
    const album = await createAlbum(prisma);
    const photo = await createPhoto(prisma, album.id);
    await createComment(prisma, photo.id, album.userId);

    await service.remove(photo.id, album.userId);
    expect(await prisma.photo.count()).toBe(0);
    expect(await prisma.comment.count()).toBe(0);
    expect(await prisma.album.count()).toBe(1);
  });

  it('paginates comments newest first and excludes comments from other photos', async () => {
    const album = await createAlbum(prisma);
    const photo = await createPhoto(prisma, album.id);
    const other = await createPhoto(prisma, album.id);
    const older = await createComment(prisma, photo.id, album.userId, {
      createdAt: new Date(0),
    });
    const newer = await createComment(prisma, photo.id, album.userId, {
      createdAt: new Date(1000),
    });
    await createComment(prisma, other.id, album.userId);

    const first = await service.findComments(photo.id, album.userId, {
      limit: 1,
    });
    expect(first).toEqual({
      items: [newer],
      hasMore: true,
      nextCursor: newer.id,
    });
    const last = await service.findComments(photo.id, album.userId, {
      limit: 1,
      cursor: newer.id,
    });
    expect(last).toEqual({ items: [older], hasMore: false, nextCursor: null });
  });

  it('returns an empty page for a photo without comments', async () => {
    const album = await createAlbum(prisma);
    const photo = await createPhoto(prisma, album.id);
    const page = await service.findComments(photo.id, album.userId, {
      limit: 1,
    });
    expect(page).toEqual({ items: [], hasMore: false, nextCursor: null });
  });

  it('rejects a cursor belonging to another photo', async () => {
    const album = await createAlbum(prisma);
    const photo = await createPhoto(prisma, album.id);
    const other = await createPhoto(prisma, album.id);
    const comment = await createComment(prisma, other.id, album.userId);

    await expect(
      service.findComments(photo.id, album.userId, {
        limit: 1,
        cursor: comment.id,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('denies access to comments even with an invalid cursor for a private photo', async () => {
    const album = await createAlbum(prisma);
    const photo = await createPhoto(prisma, album.id);
    const stranger = await createUser(prisma);

    await expect(
      service.findComments(photo.id, stranger.id, {
        limit: 1,
        cursor: randomUUID(),
      }),
    ).rejects.toThrow(ForbiddenException);
  });
});
