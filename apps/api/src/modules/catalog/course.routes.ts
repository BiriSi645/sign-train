import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { AppError } from '../../errors/app-error.js';

export const courseRouter = Router();

export const listLanguageCourses: RequestHandler<{ languageCode: string }> = async (
  request,
  response,
) => {
  const courses = await prisma.course.findMany({
    where: { language: { code: request.params.languageCode.toUpperCase(), isActive: true } },
    orderBy: [{ title: 'asc' }, { id: 'asc' }],
    select: { id: true, title: true, description: true },
  });
  response.json({ data: courses });
};

courseRouter.get('/:courseId', async (request, response) => {
  const id = z.uuid().safeParse(request.params.courseId);
  if (!id.success) throw new AppError(404, 'Kurs bulunamadı.');

  const course = await prisma.course.findFirst({
    where: { id: id.data, language: { isActive: true } },
    select: {
      id: true,
      title: true,
      description: true,
      language: { select: { code: true, name: true } },
      modules: {
        orderBy: { position: 'asc' },
        select: {
          id: true,
          title: true,
          lessons: {
            orderBy: { position: 'asc' },
            select: { id: true, title: true },
          },
        },
      },
    },
  });

  if (!course) throw new AppError(404, 'Kurs bulunamadı.');
  response.json({ data: course });
});
