import { prisma } from '../../db/prisma.js';

export function listActiveLanguages() {
  return prisma.signLanguage.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' },
    select: {
      id: true,
      code: true,
      name: true,
      isActive: true,
    },
  });
}
