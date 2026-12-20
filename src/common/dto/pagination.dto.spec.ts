import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PaginationDto } from './pagination.dto';

describe('PaginationDto', () => {
  it('uses 20 items per page by default', () => {
    const page = plainToInstance(PaginationDto, {});
    expect(page.limit).toBe(20);
    expect(validateSync(page)).toEqual([]);
  });

  it.each(['1', '100'])(
    'converts the valid query limit %s into a number',
    (limit) => {
      const cursor = randomUUID();
      const page = plainToInstance(PaginationDto, { limit, cursor });
      expect(page).toMatchObject({ limit: Number(limit), cursor });
      expect(validateSync(page)).toEqual([]);
    },
  );

  it.each(['0', '-1', '101', '1.5', 'text'])(
    'rejects the limit %s',
    (limit) => {
      const page = plainToInstance(PaginationDto, { limit });
      expect(validateSync(page).map((error) => error.property)).toEqual([
        'limit',
      ]);
    },
  );

  it('rejects a cursor that is not a UUID', () => {
    const page = plainToInstance(PaginationDto, { cursor: 'bad-id' });
    expect(validateSync(page).map((error) => error.property)).toEqual([
      'cursor',
    ]);
  });
});
