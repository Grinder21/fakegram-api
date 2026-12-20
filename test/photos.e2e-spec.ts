import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createAlbumViaApi, createPhotoViaApi } from './utils/api-helpers';
import { createUserAndGetToken } from './utils/auth-helpers';
import { createE2eApp } from './utils/e2e-app';

describe('Photos HTTP (E2E)', () => {
  let app: INestApplication<Server>;

  beforeEach(async () => {
    app = await createE2eApp();
    return () => app.close();
  });

  it('creates a photo that the owner can retrieve', async () => {
    const { token } = await createUserAndGetToken(app);
    const album = await createAlbumViaApi(app, token);
    const dto = {
      albumId: album.id,
      url: 'https://example.com/image.jpg',
      caption: 'Beach',
    };
    const api = request(app.getHttpServer());
    const auth = { Authorization: `Bearer ${token}` };
    const created = await api.post('/photos').set(auth).send(dto).expect(201);

    expect(created.body).toMatchObject(dto);
    const { id } = created.body as { id: string };
    const loaded = await api.get(`/photos/${id}`).set(auth).expect(200);
    expect(loaded.body).toEqual(created.body);
    expect(loaded.body).not.toHaveProperty('album');
  });

  it('rejects a photo URL without an HTTP(S) scheme', async () => {
    const { token } = await createUserAndGetToken(app);
    const album = await createAlbumViaApi(app, token);
    await request(app.getHttpServer())
      .post('/photos')
      .set('Authorization', `Bearer ${token}`)
      .send({ albumId: album.id, url: 'ftp://example.com/invalid.jpg' })
      .expect(400);
  });

  it('denies access to comments on a photo owned by a different user', async () => {
    const owner = await createUserAndGetToken(app);
    const stranger = await createUserAndGetToken(app);
    const photo = await createPhotoViaApi(app, owner.token);

    await request(app.getHttpServer())
      .get(`/photos/${photo.id}/comments`)
      .set('Authorization', `Bearer ${stranger.token}`)
      .expect(403);
  });

  it('updates and trims the caption', async () => {
    const { token } = await createUserAndGetToken(app);
    const photo = await createPhotoViaApi(app, token);

    const updated = await request(app.getHttpServer())
      .patch(`/photos/${photo.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ caption: '  Sunset  ' })
      .expect(200);
    expect(updated.body).toMatchObject({ id: photo.id, caption: 'Sunset' });
  });

  it('returns an empty 204 on deletion, then 404 for the same photo', async () => {
    const { token } = await createUserAndGetToken(app);
    const photo = await createPhotoViaApi(app, token);
    const api = request(app.getHttpServer());
    const auth = { Authorization: `Bearer ${token}` };
    const path = `/photos/${photo.id}`;

    await api.delete(path).set(auth).expect(204, '');
    await api.get(path).set(auth).expect(404);
  });
});
