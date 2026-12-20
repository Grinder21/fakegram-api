import { describe, expect, it } from 'vitest';
import { resolveTestDatabaseUrl } from './database-url.mjs';

describe('test database URL', () => {
  it('replaces only the local database name', () => {
    const url = 'postgresql://test@localhost:5433/fakegram?schema=public';
    expect(resolveTestDatabaseUrl(undefined, url)).toBe(
      'postgresql://test@localhost:5433/fakegram_e2e?schema=public',
    );
  });

  it('prefers an explicit test server over the development URL', () => {
    const url = 'postgres://test@db.example.org/fakegram_e2e';
    expect(resolveTestDatabaseUrl(url, 'postgres://localhost/fakegram')).toBe(
      url,
    );
  });

  it.each([
    'postgresql://localhost/fakegram',
    'postgresql://localhost/fakegram_e2e_backup',
    'https://localhost/fakegram_e2e',
  ])('rejects an unsafe explicit URL %s', (url) => {
    expect(() => resolveTestDatabaseUrl(url)).toThrow('fakegram_e2e');
  });

  it.each([
    'postgres://db.example.org/fakegram',
    'postgres://localhost/fakegram?host=db.example.org',
  ])('does not infer a remote server from %s', (url) => {
    expect(() => resolveTestDatabaseUrl(undefined, url)).toThrow();
  });

  it('does not expose credentials in a malformed URL error', () => {
    expect(() => resolveTestDatabaseUrl('postgresql://user:secret@')).toThrow(
      /^The test database connection URL is invalid$/,
    );
  });
});
