import type { PrismaService } from '../../src/prisma/prisma.service';

export async function cleanupDatabase(prisma: PrismaService): Promise<void> {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('Database cleanup requires NODE_ENV=test');
  }

  await prisma.$transaction(async (tx) => {
    const [target] = await tx.$queryRaw<{ database: string }[]>`
      SELECT current_database() AS database
    `;
    if (target?.database !== 'fakegram_e2e') {
      throw new Error('Refusing to clean a database other than fakegram_e2e');
    }

    await tx.comment.deleteMany();
    await tx.photo.deleteMany();
    await tx.album.deleteMany();
    await tx.refreshToken.deleteMany();
    await tx.user.deleteMany();
  });
}
