import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import request from 'supertest';
import { buildRegistration } from '../factories';

export async function createUserAndGetToken(app: INestApplication<Server>) {
  const response = await request(app.getHttpServer())
    .post('/auth/register')
    .send(buildRegistration())
    .expect(201);
  const { user, accessToken } = response.body as {
    user: { id: string; username: string; email: string };
    accessToken: string;
  };
  return { user, token: accessToken };
}
