import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createE2eApp } from './utils/e2e-app';

describe('HTTP access without a token', () => {
  let app: INestApplication<Server>;

  beforeEach(async () => {
    app = await createE2eApp();
    return () => app.close();
  });

  it('exposes the health check without authentication', async () => {
    const response = await request(app.getHttpServer())
      .get('/health')
      .expect(200);
    const body = response.body as { status: string; timestamp: string };
    expect(body.status).toBe('ok');
    expect(new Date(body.timestamp).toISOString()).toBe(body.timestamp);
  });

  it.each([
    ['get', '/users/:id'],
    ['patch', '/users/:id'],
    ['get', '/users/:id/albums'],
    ['post', '/albums'],
    ['get', '/albums/:id'],
    ['get', '/albums/:id/photos'],
    ['patch', '/albums/:id'],
    ['delete', '/albums/:id'],
    ['post', '/photos'],
    ['get', '/photos/:id'],
    ['get', '/photos/:id/comments'],
    ['patch', '/photos/:id'],
    ['delete', '/photos/:id'],
    ['post', '/comments'],
    ['delete', '/comments/:id'],
  ] as const)('protects %s %s', async (method, path) => {
    const response = await request(app.getHttpServer())
      [method](path.replace(':id', randomUUID()))
      .expect(401);
    expect(response.body).toMatchObject({ message: 'No access token' });
  });
});
