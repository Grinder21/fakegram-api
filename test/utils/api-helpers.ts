import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import request from 'supertest';

export async function createAlbumViaApi(
  app: INestApplication<Server>,
  token: string,
  title = 'Trip',
) {
  const response = await request(app.getHttpServer())
    .post('/albums')
    .set('Authorization', `Bearer ${token}`)
    .send({ title })
    .expect(201);
  return response.body as { id: string; userId: string; title: string };
}

export async function createPhotoViaApi(
  app: INestApplication<Server>,
  token: string,
  albumId?: string,
) {
  const id = albumId ?? (await createAlbumViaApi(app, token)).id;
  const response = await request(app.getHttpServer())
    .post('/photos')
    .set('Authorization', `Bearer ${token}`)
    .send({ albumId: id, url: 'https://example.com/trip.jpg' })
    .expect(201);
  return response.body as { id: string; albumId: string; url: string };
}
