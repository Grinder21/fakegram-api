import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createPhotoViaApi } from './utils/api-helpers';
import { createUserAndGetToken } from './utils/auth-helpers';
import { createE2eApp } from './utils/e2e-app';

describe('Comments HTTP (E2E)', () => {
  let app: INestApplication<Server>;

  beforeEach(async () => {
    app = await createE2eApp();
    return () => app.close();
  });

  it('removes a comment from the photo and returns an empty 204', async () => {
    const { token } = await createUserAndGetToken(app);
    const photo = await createPhotoViaApi(app, token);
    const auth = { Authorization: `Bearer ${token}` };
    const api = request(app.getHttpServer());
    const created = await api
      .post('/comments')
      .set(auth)
      .send({ photoId: photo.id, body: 'Hello' })
      .expect(201);
    const { id } = created.body as { id: string };

    await api.delete(`/comments/${id}`).set(auth).expect(204, '');

    const page = await api
      .get(`/photos/${photo.id}/comments`)
      .set(auth)
      .expect(200);
    expect(page.body).toEqual({ items: [], hasMore: false, nextCursor: null });
  });

  it.each(['   ', 'x'.repeat(2201)])(
    'rejects an invalid comment body (case %#)',
    async (body) => {
      const { token } = await createUserAndGetToken(app);
      const photo = await createPhotoViaApi(app, token);
      const result = await request(app.getHttpServer())
        .post('/comments')
        .set('Authorization', `Bearer ${token}`)
        .send({ photoId: photo.id, body })
        .expect(400);

      const { message } = result.body as { message: string[] };
      expect(message).toContainEqual(expect.stringContaining('body'));
    },
  );

  it('rejects deletion by a third party', async () => {
    const owner = await createUserAndGetToken(app);
    const stranger = await createUserAndGetToken(app);
    const photo = await createPhotoViaApi(app, owner.token);
    const api = request(app.getHttpServer());
    const response = await api
      .post('/comments')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ photoId: photo.id, body: 'Hello' })
      .expect(201);
    const { id } = response.body as { id: string };

    await api
      .delete(`/comments/${id}`)
      .set('Authorization', `Bearer ${stranger.token}`)
      .expect(403);
  });
});
