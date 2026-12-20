import { createHash, randomBytes } from 'node:crypto';
import type { RefreshToken } from '../../src/generated/prisma/client';
import type { PrismaService } from '../../src/prisma/prisma.service';

export async function createRefreshToken(
  prisma: PrismaService,
  userId: string,
  overrides: Partial<
    Pick<RefreshToken, 'expiresAt' | 'familyId' | 'used'>
  > = {},
) {
  const rawToken = randomBytes(40).toString('hex');
  const record = await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash: createHash('sha256').update(rawToken).digest('hex'),
      expiresAt: new Date(Date.now() + 60_000),
      ...overrides,
    },
  });
  return { rawToken, record };
}
