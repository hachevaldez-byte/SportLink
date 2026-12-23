import { formatFolio, type FolioEntity } from '@rostersport/shared';
import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from './prisma.js';

type PrismaLike = PrismaClient | Prisma.TransactionClient;

/**
 * Generates an atomic, gap-minimal, unique sequential folio (e.g. ORG-0001, JUG-000001).
 */
export async function nextFolio(entity: FolioEntity, db: PrismaLike = prisma): Promise<string> {
  const updated = await db.folioSequence.upsert({
    where: { entity },
    update: { lastValue: { increment: 1 } },
    create: { entity, lastValue: 1 },
  });
  return formatFolio(entity, updated.lastValue);
}
