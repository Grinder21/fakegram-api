import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/configure-app';
import { PrismaService } from '../../src/prisma/prisma.service';
import { cleanupDatabase } from './cleanup';

export async function createE2eApp() {
  const module = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = module.createNestApplication<INestApplication<Server>>();
  try {
    configureApp(app);
    await app.listen(0, '127.0.0.1');
    await cleanupDatabase(app.get(PrismaService));
    return app;
  } catch (error) {
    await app.close();
    throw error;
  }
}
