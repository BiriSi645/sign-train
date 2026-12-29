import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/db/prisma.js', () => ({
  prisma: {
    signLanguage: {
      findMany: vi.fn(),
    },
    course: { findMany: vi.fn(), findFirst: vi.fn() },
    lesson: { findFirst: vi.fn() },
  },
}));

import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';

const app = createApp();
const findMany = vi.mocked(prisma.signLanguage.findMany);
const courseList = vi.mocked(prisma.course.findMany);
const courseDetail = vi.mocked(prisma.course.findFirst);
const lessonDetail = vi.mocked(prisma.lesson.findFirst);
const id = '171df40c-0d27-4775-b4d0-ce25d458d9fd';

describe('SignTrain API', () => {
  beforeEach(() => {
    findMany.mockReset();
    courseList.mockReset();
    courseDetail.mockReset();
    lessonDetail.mockReset();
  });

  it('kurs listesini aktif işaret diline göre sınırlar ve boş liste döndürebilir', async () => {
    courseList.mockResolvedValue([]);

    const response = await request(app).get('/api/v1/languages/tid/courses').expect(200);

    expect(response.body).toEqual({ data: [] });
    expect(courseList).toHaveBeenCalledWith(
      expect.objectContaining({ where: { language: { code: 'TID', isActive: true } } }),
    );
  });

  it('kurs detayında modülleri ve dersleri pozisyona göre ister', async () => {
    const course = {
      id,
      languageId: id,
      slug: 'demo',
      title: 'Demo kurs',
      description: null,
      language: { code: 'TID', name: 'Türk İşaret Dili' },
      modules: [{ id, title: 'Demo modül', lessons: [{ id, title: 'Demo ders' }] }],
    };
    courseDetail.mockResolvedValue(course);

    const response = await request(app).get(`/api/v1/courses/${id}`).expect(200);

    expect(response.body.data.modules).toEqual(course.modules);
    expect(courseDetail).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          modules: expect.objectContaining({
            orderBy: { position: 'asc' },
            select: expect.objectContaining({
              lessons: expect.objectContaining({ orderBy: { position: 'asc' } }),
            }),
          }),
        }),
      }),
    );
  });

  it('ders detayını kurs bağlantısıyla döndürür', async () => {
    const lesson = {
      id,
      moduleId: id,
      position: 1,
      title: 'Demo ders',
      description: null,
      module: { title: 'Demo modül', course: { id, title: 'Demo kurs' } },
    };
    lessonDetail.mockResolvedValue({
      ...lesson,
      resourceName: null,
      resourceUrl: null,
      resourceSearchTerm: null,
    });

    const response = await request(app).get(`/api/v1/lessons/${id}`).expect(200);

    expect(response.body.data).toEqual({ ...lesson, resource: null });
  });

  it.each([
    {
      url: 'https://tidsozluk.aile.gov.tr/',
      expected: {
        name: 'TİD Sözlüğü',
        url: 'https://tidsozluk.aile.gov.tr/',
        searchTerm: 'örnek',
      },
    },
    { url: 'http://example.test/', expected: null },
    { url: 'javascript:alert(1)', expected: null },
  ])('ders kaynağı için HTTPS koşulunu uygular ($url)', async ({ url, expected }) => {
    lessonDetail.mockResolvedValue({
      id,
      moduleId: id,
      title: 'Demo ders',
      description: null,
      position: 1,
      resourceName: 'TİD Sözlüğü',
      resourceUrl: url,
      resourceSearchTerm: 'örnek',
    });

    const response = await request(app).get(`/api/v1/lessons/${id}`).expect(200);
    expect(response.body.data.resource).toEqual(expected);
    expect(response.body.data).not.toHaveProperty('resourceUrl');
  });

  it.each(['courses', 'lessons'])(
    '%s için eksik ve geçersiz kimlikte 404 döndürür',
    async (entity) => {
      courseDetail.mockResolvedValue(null);
      lessonDetail.mockResolvedValue(null);

      await request(app).get(`/api/v1/${entity}/${id}`).expect(404);
      await request(app).get(`/api/v1/${entity}/gecersiz`).expect(404);
      expect(courseDetail.mock.calls.length + lessonDetail.mock.calls.length).toBe(1);
    },
  );

  it('GET /api/v1/health servis durumunu döndürür', async () => {
    const response = await request(app).get('/api/v1/health').expect(200);

    expect(response.body).toMatchObject({
      status: 'ok',
      service: 'signbridge-api',
    });
    expect(response.body.timestamp).toEqual(expect.any(String));
  });

  it('GET /api/v1/languages aktif dilleri döndürür', async () => {
    findMany.mockResolvedValue([
      {
        id: '171df40c-0d27-4775-b4d0-ce25d458d9fd',
        code: 'TID',
        name: 'Türk İşaret Dili (TİD)',
        isActive: true,
      },
    ]);

    const response = await request(app).get('/api/v1/languages').expect(200);

    expect(response.body).toEqual({
      data: [
        {
          id: '171df40c-0d27-4775-b4d0-ce25d458d9fd',
          code: 'TID',
          name: 'Türk İşaret Dili (TİD)',
          isActive: true,
        },
      ],
    });
    expect(findMany).toHaveBeenCalledWith({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, code: true, name: true, isActive: true },
    });
  });

  it('bilinmeyen endpoint için merkezi 404 cevabı döndürür', async () => {
    const response = await request(app).get('/api/v1/missing').expect(404);

    expect(response.body).toEqual({
      error: {
        message: 'GET /api/v1/missing bulunamadı.',
      },
    });
  });
});
