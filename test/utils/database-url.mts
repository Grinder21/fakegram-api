import { existsSync, readFileSync } from 'node:fs';
import { parse } from 'dotenv';

export function getTestDatabaseUrl(): string {
  const local = existsSync('.env.test.local')
    ? parse(readFileSync('.env.test.local'))
    : {};
  const development = existsSync('.env') ? parse(readFileSync('.env')) : {};
  return resolveTestDatabaseUrl(
    process.env.E2E_DATABASE_URL || local.E2E_DATABASE_URL,
    process.env.DATABASE_URL || development.DATABASE_URL,
  );
}

export function resolveTestDatabaseUrl(
  explicitUrl?: string,
  developmentUrl?: string,
): string {
  const sourceUrl = explicitUrl || developmentUrl;
  if (!sourceUrl) {
    throw new Error(
      'Set E2E_DATABASE_URL or configure a local DATABASE_URL in .env',
    );
  }

  let database: URL;
  try {
    database = new URL(sourceUrl);
  } catch {
    throw new Error('The test database connection URL is invalid');
  }

  if (database.searchParams.has('host')) {
    throw new Error('Specify the test server in the URL host');
  }
  if (!explicitUrl) {
    if (!['localhost', '127.0.0.1', '[::1]'].includes(database.hostname)) {
      throw new Error(
        'Set E2E_DATABASE_URL explicitly for a non-local test server',
      );
    }
    database.pathname = '/fakegram_e2e';
  }
  if (
    !['postgres:', 'postgresql:'].includes(database.protocol) ||
    database.pathname !== '/fakegram_e2e'
  ) {
    throw new Error('E2E_DATABASE_URL must point to the fakegram_e2e database');
  }
  return database.toString();
}
