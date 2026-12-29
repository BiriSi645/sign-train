import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { AppError } from '../../errors/app-error.js';

export const lessonRouter = Router();
const resourceUrlSchema = z.url({ protocol: /^https$/ });

lessonRouter.get('/:lessonId', async (request, response) => {
  const id = z.uuid().safeParse(request.params.lessonId);
  if (!id.success) throw new AppError(404, 'Ders bulunamadı.');

  const lesson = await prisma.lesson.findFirst({
    where: { id: id.data, module: { course: { language: { isActive: true } } } },
    select: {
      id: true,
      title: true,
      description: true,
      resourceName: true,
      resourceUrl: true,
      resourceSearchTerm: true,
      module: { select: { title: true, course: { select: { id: true, title: true } } } },
    },
  });

  if (!lesson) throw new AppError(404, 'Ders bulunamadı.');
  const { resourceName, resourceUrl, resourceSearchTerm, ...details } = lesson;
  const name = resourceName?.trim();
  const url = resourceUrlSchema.safeParse(resourceUrl);
  const resource =
    name && url.success
      ? { name, url: url.data, searchTerm: resourceSearchTerm?.trim() || null }
      : null;

  response.json({ data: { ...details, resource } });
});
