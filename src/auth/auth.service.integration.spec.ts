import { ConflictException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  buildRegistration,
  createRefreshToken,
  createUser,
} from '../../test/factories';
import { cleanupDatabase } from '../../test/utils/cleanup';
import { createIntegrationModule } from '../../test/utils/integration-module';
import { PrismaService } from '../prisma/prisma.service';
import { AuthModule } from './auth.module';
import { AuthService } from './auth.service';

describe('AuthService with PostgreSQL', () => {
  let prisma: PrismaService;
  let service: AuthService;

  beforeAll(async () => {
    const module = await createIntegrationModule(AuthModule);
    prisma = module.get(PrismaService);
    service = module.get(AuthService);
    return () => module.close();
  });

  beforeEach(() => cleanupDatabase(prisma));

  it('registers a user with a hashed password and an active session', async () => {
    const dto = buildRegistration();
    const { user } = await service.register(dto);

    const stored = await prisma.user.findUniqueOrThrow({
      where: { email: dto.email },
      include: { refreshTokens: true },
    });
    expect(stored.id).toBe(user.id);
    expect(await bcrypt.compare(dto.password, stored.passwordHash)).toBe(true);
    expect(user).not.toHaveProperty('passwordHash');
    expect(stored.refreshTokens).toHaveLength(1);
    expect(stored.refreshTokens[0].used).toBe(false);
  });

  it.each(['email', 'username'] as const)(
    'rejects a duplicate %s even when its case differs',
    async (field) => {
      const existing = await createUser(prisma);
      const dto = buildRegistration({ [field]: existing[field].toUpperCase() });

      await expect(service.register(dto)).rejects.toThrow(ConflictException);
      expect(await prisma.user.findMany()).toEqual([existing]);
      expect(await prisma.refreshToken.count()).toBe(0);
    },
  );

  it('logs in with a case-insensitive email and creates a session', async () => {
    const dto = buildRegistration();
    const user = await createUser(prisma, dto);
    const session = await service.login({
      email: user.email.toUpperCase(),
      password: dto.password,
    });

    expect(session.user.id).toBe(user.id);
    expect(
      await prisma.refreshToken.count({ where: { userId: user.id } }),
    ).toBe(1);
  });

  it('rejects a wrong password without opening a session', async () => {
    const user = await createUser(prisma);
    await expect(
      service.login({ email: user.email, password: 'Wrong9!password' }),
    ).rejects.toThrow(UnauthorizedException);
    expect(await prisma.refreshToken.count()).toBe(0);
  });

  it('rejects an unknown email without opening a session', async () => {
    const { email, password } = buildRegistration();
    await expect(service.login({ email, password })).rejects.toThrow(
      UnauthorizedException,
    );
    expect(await prisma.refreshToken.count()).toBe(0);
  });

  it('rotates a refresh token within its family', async () => {
    const user = await createUser(prisma);
    const { record, rawToken } = await createRefreshToken(prisma, user.id);
    const rotated = await service.refresh(rawToken);

    expect(rotated.user.id).toBe(user.id);
    expect(rotated.refreshToken).not.toBe(rawToken);
    const family = await prisma.refreshToken.findMany({
      where: { familyId: record.familyId },
    });
    expect(family).toHaveLength(2);
    expect(family).toContainEqual({ ...record, used: true });
    expect(family).toContainEqual(
      expect.objectContaining({ userId: user.id, used: false }),
    );
  });

  it('keeps the family revoked after the expired refresh transaction fails', async () => {
    const user = await createUser(prisma);
    const expired = await createRefreshToken(prisma, user.id, {
      expiresAt: new Date(0),
    });
    await createRefreshToken(prisma, user.id, {
      familyId: expired.record.familyId,
    });
    const other = await createRefreshToken(prisma, user.id);

    await expect(service.refresh(expired.rawToken)).rejects.toThrow(
      UnauthorizedException,
    );
    expect(await prisma.refreshToken.findMany()).toEqual([other.record]);
  });

  it('rejects an unknown refresh token without revoking a valid session', async () => {
    const user = await createUser(prisma);
    const { record } = await createRefreshToken(prisma, user.id);
    const unknown = randomBytes(40).toString('hex');

    await expect(service.refresh(unknown)).rejects.toThrow(
      UnauthorizedException,
    );
    expect(await prisma.refreshToken.findMany()).toEqual([record]);
  });

  it('revokes all sessions of only the user who logged out', async () => {
    const user = await createUser(prisma);
    const other = await createUser(prisma);
    await createRefreshToken(prisma, user.id);
    await createRefreshToken(prisma, user.id);
    const preserved = await createRefreshToken(prisma, other.id);

    await service.logout(user.id);
    expect(await prisma.refreshToken.findMany()).toEqual([preserved.record]);
  });

  it('returns the profile without the password hash', async () => {
    const { passwordHash: _, ...profile } = await createUser(prisma);
    expect(await service.getMe(profile.id)).toEqual(profile);
  });
});
