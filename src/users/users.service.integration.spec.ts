import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createUser, createAlbum } from '../../test/factories';
import { cleanupDatabase } from '../../test/utils/cleanup';
import { createIntegrationModule } from '../../test/utils/integration-module';
import { PrismaService } from '../prisma/prisma.service';
import { UsersModule } from './users.module';
import { UsersService } from './users.service';

describe('UsersService with PostgreSQL', () => {
  let prisma: PrismaService;
  let service: UsersService;

  beforeAll(async () => {
    const module = await createIntegrationModule(UsersModule);
    prisma = module.get(PrismaService);
    service = module.get(UsersService);
    return () => module.close();
  });

  beforeEach(() => cleanupDatabase(prisma));

  it('returns a profile without the password hash', async () => {
    const { passwordHash: _, ...profile } = await createUser(prisma);
    expect(await service.findOne(profile.id)).toEqual(profile);
  });

  it('reports a missing profile', async () => {
    await expect(service.findOne(randomUUID())).rejects.toThrow(
      NotFoundException,
    );
  });

  it('preserves omitted fields during a partial profile update', async () => {
    const user = await createUser(prisma, { displayName: 'Original' });
    const data = {
      bio: 'A new bio',
      avatarUrl: 'https://example.com/avatar.jpg',
    };

    const updated = await service.update(user.id, user.id, data);

    expect(updated).toMatchObject({
      ...data,
      id: user.id,
      displayName: 'Original',
    });
    expect(updated).not.toHaveProperty('passwordHash');
    expect(await service.findOne(user.id)).toEqual(updated);
  });

  it('clears fields explicitly set to null', async () => {
    const user = await createUser(prisma);
    await service.update(user.id, user.id, { displayName: null });
    expect(await service.findOne(user.id)).toMatchObject({ displayName: null });
  });

  it('rejects an empty profile update', async () => {
    const user = await createUser(prisma);
    await expect(service.update(user.id, user.id, {})).rejects.toThrow(
      BadRequestException,
    );
  });

  it('prevents another user from editing the profile', async () => {
    const user = await createUser(prisma);
    const stranger = await createUser(prisma);

    await expect(
      service.update(user.id, stranger.id, { bio: 'Changed' }),
    ).rejects.toThrow(ForbiddenException);
    expect(await service.findOne(user.id)).toMatchObject({ bio: user.bio });
  });

  it('returns an empty album page for a new user', async () => {
    const user = await createUser(prisma);
    expect(await service.findAlbums(user.id, user.id, { limit: 1 })).toEqual({
      items: [],
      hasMore: false,
      nextCursor: null,
    });
  });

  it('orders albums by creation time and restricts both pages to the owner', async () => {
    const user = await createUser(prisma);
    const older = await createAlbum(prisma, {
      userId: user.id,
      createdAt: new Date(0),
    });
    const newer = await createAlbum(prisma, {
      userId: user.id,
      createdAt: new Date(1000),
    });
    await createAlbum(prisma);

    const first = await service.findAlbums(user.id, user.id, { limit: 1 });
    expect(first).toEqual({
      items: [newer],
      hasMore: true,
      nextCursor: newer.id,
    });
    const last = await service.findAlbums(user.id, user.id, {
      limit: 1,
      cursor: newer.id,
    });
    expect(last).toEqual({ items: [older], hasMore: false, nextCursor: null });
  });

  it('rejects an album cursor owned by another user', async () => {
    const user = await createUser(prisma);
    const otherAlbum = await createAlbum(prisma);

    await expect(
      service.findAlbums(user.id, user.id, { limit: 1, cursor: otherAlbum.id }),
    ).rejects.toThrow(BadRequestException);
  });

  it('hides the album list from other users', async () => {
    const album = await createAlbum(prisma);
    const stranger = await createUser(prisma);
    await expect(
      service.findAlbums(album.userId, stranger.id, { limit: 10 }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('reports a missing user when loading their albums', async () => {
    const missing = randomUUID();
    await expect(
      service.findAlbums(missing, missing, { limit: 10 }),
    ).rejects.toThrow(NotFoundException);
  });
});
