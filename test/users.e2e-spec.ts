import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createAlbumViaApi } from './utils/api-helpers';
import { createUserAndGetToken } from './utils/auth-helpers';
import { createE2eApp } from './utils/e2e-app';

describe('Users HTTP (E2E)', () => {
  let app: INestApplication<Server>;

  beforeEach(async () => {
    app = await createE2eApp();
    return () => app.close();
  });

  it('returns a profile without the password hash', async () => {
    const { user, token } = await createUserAndGetToken(app);
    const profile = await request(app.getHttpServer())
      .get(`/users/${user.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(profile.body).toEqual(user);
    expect(profile.body).not.toHaveProperty('passwordHash');
  });

  it('updates the signed-in user and preserves the username', async () => {
    const { user, token } = await createUserAndGetToken(app);
    const updated = await request(app.getHttpServer())
      .patch(`/users/${user.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ bio: '  Photographer  ' })
      .expect(200);

    expect(updated.body).toMatchObject({
      id: user.id,
      username: user.username,
      bio: 'Photographer',
    });
    expect(updated.body).not.toHaveProperty('passwordHash');
  });

  it('rejects an attempt to edit another profile', async () => {
    const owner = await createUserAndGetToken(app);
    const stranger = await createUserAndGetToken(app);

    await request(app.getHttpServer())
      .patch(`/users/${owner.user.id}`)
      .set('Authorization', `Bearer ${stranger.token}`)
      .send({ bio: 'Changed' })
      .expect(403);
  });

  it('rejects fields outside the profile DTO', async () => {
    const { user, token } = await createUserAndGetToken(app);
    await request(app.getHttpServer())
      .patch(`/users/${user.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ username: 'replacement' })
      .expect(400);
  });

  it('returns a cursor the client can use for the next page of albums', async () => {
    const { user, token } = await createUserAndGetToken(app);
    const a = await createAlbumViaApi(app, token, 'A');
    const b = await createAlbumViaApi(app, token, 'B');
    const api = request(app.getHttpServer());
    const path = `/users/${user.id}/albums`;
    const auth = { Authorization: `Bearer ${token}` };

    const response = await api
      .get(path)
      .set(auth)
      .query({ limit: 1 })
      .expect(200);
    const page = response.body as {
      items: { id: string }[];
      hasMore: boolean;
      nextCursor: string;
    };
    expect(page.items).toHaveLength(1);
    expect(page.hasMore).toBe(true);
    expect(page.nextCursor).toBe(page.items[0].id);
    const last = await api
      .get(path)
      .set(auth)
      .query({ limit: 1, cursor: page.nextCursor })
      .expect(200);
    const remaining = page.nextCursor === a.id ? b : a;
    expect([a.id, b.id]).toContain(page.nextCursor);
    expect(last.body).toEqual({
      items: [remaining],
      hasMore: false,
      nextCursor: null,
    });
  });

  it('rejects a page size above 100', async () => {
    const { user, token } = await createUserAndGetToken(app);
    await request(app.getHttpServer())
      .get(`/users/${user.id}/albums?limit=101`)
      .set('Authorization', `Bearer ${token}`)
      .expect(400);
  });
});
