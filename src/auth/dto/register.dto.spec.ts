import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { buildRegistration } from '../../../test/factories/user.factory';
import { RegisterDto } from './register.dto';

function validateRegistration(overrides: Partial<RegisterDto>) {
  const dto = plainToInstance(RegisterDto, buildRegistration(overrides));
  return validateSync(dto);
}

describe('RegisterDto', () => {
  it.each(['abc', 'a'.repeat(30), 'first.last_1'])(
    'accepts the username %s',
    (username) => {
      expect(validateRegistration({ username })).toEqual([]);
    },
  );

  it.each(['', 'ab', 'a'.repeat(31)])(
    'rejects the username "%s"',
    (username) => {
      const errors = validateRegistration({ username });
      expect(errors.map((error) => error.property)).toEqual(['username']);
    },
  );

  it('accepts a password of exactly 72 UTF-8 bytes', () => {
    const password = 'Aa1!' + 'я'.repeat(34);
    expect(validateRegistration({ password })).toEqual([]);
  });

  it('rejects a password above 72 bytes even if it has fewer than 72 characters', () => {
    const password = 'Aa1!' + 'я'.repeat(34) + 'b';
    const [error] = validateRegistration({ password });
    expect(error.property).toBe('password');
    expect(error.constraints).toHaveProperty('isByteLength');
  });

  it('rejects a common password regardless of case', () => {
    const [error] = validateRegistration({ password: 'pAsSwOrD123' });
    expect(error.constraints).toHaveProperty('isNotCommonPassword');
  });
});
