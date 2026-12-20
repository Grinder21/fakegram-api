import { defineConfig } from 'prisma/config';
import { getTestDatabaseUrl } from './utils/database-url.mjs';

export default defineConfig({
  schema: '../prisma/schema.prisma',
  migrations: { path: '../prisma/migrations' },
  datasource: { url: getTestDatabaseUrl() },
});
