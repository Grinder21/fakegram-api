import * as bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import type { RegisterDto } from '../../src/auth/dto/register.dto';
import type { PrismaService } from '../../src/prisma/prisma.service';

export function buildRegistration(
  overrides: Partial<RegisterDto> = {},
): RegisterDto {
  const suffix = randomUUID().replaceAll('-', '').slice(0, 16);
  return {
    username: `test_${suffix}`,
    email: `test_${suffix}@example.com`,
    password: `Test9!${randomUUID()}`,
    displayName: 'Test User',
    ...overrides,
  };
}

export async function createUser(
  prisma: PrismaService,
  overrides: Partial<RegisterDto> = {},
) {
  const { password, ...user } = buildRegistration(overrides);
  return prisma.user.create({
    data: { ...user, passwordHash: await bcrypt.hash(password, 10) },
  });
}
