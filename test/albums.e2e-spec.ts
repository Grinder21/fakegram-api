import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildRegistration } from './factories';
import { createAlbumViaApi, createPhotoViaApi } from './utils/api-helpers';
import { createUserAndGetToken } from './utils/auth-helpers';
import { createE2eApp } from './utils/e2e-app';

describe('Albums HTTP (E2E)', () => {
  let app: INestApplication<Server>;

  beforeEach(async () => {
    app = await createE2eApp();
    return () => app.close();
  });

  it('creates an album owned by the authenticated user and trims its title', async () => {
    const { user, token } = await createUserAndGetToken(app);
    const response = await request(app.getHttpServer())
      .post('/albums')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: '  Summer  ' })
      .expect(201);

    expect(response.body).toMatchObject({ userId: user.id, title: 'Summer' });
  });

  it.each(['   ', 'x'.repeat(101)])(
    'rejects an invalid title (case %#)',
    async (title) => {
      const { token } = await createUserAndGetToken(app);
      const response = await request(app.getHttpServer())
        .post('/albums')
        .set('Authorization', `Bearer ${token}`)
        .send({ title })
        .expect(400);

      const { message } = response.body as { message: string[] };
      expect(message).toContainEqual(expect.stringContaining('title'));
    },
  );

  it('denies access to an album with a different user token', async () => {
    const owner = await createUserAndGetToken(app);
    const stranger = await createUserAndGetToken(app);
    const { id } = await createAlbumViaApi(app, owner.token);

    await request(app.getHttpServer())
      .get(`/albums/${id}`)
      .set('Authorization', `Bearer ${stranger.token}`)
      .expect(403);
  });

  it('lists the photos in an owned album', async () => {
    const { token } = await createUserAndGetToken(app);
    const album = await createAlbumViaApi(app, token);
    const photo = await createPhotoViaApi(app, token, album.id);

    const response = await request(app.getHttpServer())
      .get(`/albums/${album.id}/photos?limit=1`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(response.body).toEqual({
      items: [photo],
      hasMore: false,
      nextCursor: null,
    });
  });

  it('renames an album and returns the updated title', async () => {
    const { token } = await createUserAndGetToken(app);
    const album = await createAlbumViaApi(app, token);

    const response = await request(app.getHttpServer())
      .patch(`/albums/${album.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: '  Winter  ' })
      .expect(200);
    expect(response.body).toMatchObject({ id: album.id, title: 'Winter' });
  });

  it('returns an empty 204 on deletion, then 404 for the same album', async () => {
    const { token } = await createUserAndGetToken(app);
    const album = await createAlbumViaApi(app, token);
    const api = request(app.getHttpServer());
    const path = `/albums/${album.id}`;
    const auth = { Authorization: `Bearer ${token}` };

    await api.delete(path).set(auth).expect(204, '');
    await api.get(path).set(auth).expect(404);
  });

  it('lets a new user log in, publish an album photo and read back a comment', async () => {
    const api = request(app.getHttpServer());
    const dto = buildRegistration();
    await api.post('/auth/register').send(dto).expect(201);
    const login = await api
      .post('/auth/login')
      .send({ email: dto.email, password: dto.password })
      .expect(200);
    const { user, accessToken } = login.body as {
      user: { id: string };
      accessToken: string;
    };
    const auth = { Authorization: `Bearer ${accessToken}` };

    const album = await createAlbumViaApi(app, accessToken);
    const { id: photoId } = await createPhotoViaApi(app, accessToken, album.id);
    const comment = await api
      .post('/comments')
      .set(auth)
      .send({ photoId, body: '  Sunset  ' })
      .expect(201);

    expect(comment.body).toMatchObject({
      photoId,
      userId: user.id,
      body: 'Sunset',
    });
    const page = await api
      .get(`/photos/${photoId}/comments`)
      .set(auth)
      .expect(200);
    expect(page.body).toEqual({
      items: [comment.body],
      hasMore: false,
      nextCursor: null,
    });
  });
});
