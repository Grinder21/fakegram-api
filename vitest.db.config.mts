import { defineConfig } from 'vitest/config';
import { getTestDatabaseUrl } from './test/utils/database-url.mjs';
import unitConfig from './vitest.config.mjs';

const databaseUrl = getTestDatabaseUrl();

export function databaseTests(
  include: string[],
  thresholds?: { lines: number; branches: number },
) {
  return defineConfig({
    ...unitConfig,
    test: {
      ...unitConfig.test,
      include,
      exclude: [],
      coverage: { ...unitConfig.test?.coverage, thresholds },
      fileParallelism: false,
      maxWorkers: 1,
      hookTimeout: 30_000,
      testTimeout: 15_000,
      env: {
        NODE_ENV: 'test',
        DATABASE_URL: databaseUrl,
        JWT_ACCESS_SECRET:
          'fakegram-e2e-only-jwt-secret-at-least-32-characters',
        ACCESS_TOKEN_TTL: '15m',
        REFRESH_TOKEN_TTL_DAYS: '30',
        COOKIE_SECURE: 'false',
        CLIENT_ORIGIN: 'http://localhost:5173',
        PORT: '3000',
      },
    },
  });
}

export default databaseTests(
  ['src/**/*.spec.ts', 'test/utils/**/*.spec.ts', 'test/**/*.e2e-spec.ts'],
  { lines: 70, branches: 50 },
);
