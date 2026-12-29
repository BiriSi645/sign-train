import cors from 'cors';
import express from 'express';
import { errorHandler } from './middleware/error-handler.js';
import { notFoundHandler } from './middleware/not-found.js';
import { courseRouter, listLanguageCourses } from './modules/catalog/course.routes.js';
import { lessonRouter } from './modules/catalog/lesson.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { languageRouter } from './modules/languages/language.routes.js';

interface AppOptions {
  clientOrigin?: string;
}

export function createApp(options: AppOptions = {}) {
  const app = express();
  const clientOrigin = options.clientOrigin ?? 'http://localhost:5173';

  app.disable('x-powered-by');
  app.use(
    cors({
      origin: clientOrigin,
      methods: ['GET'],
    }),
  );
  app.use(express.json({ limit: '100kb' }));

  app.use('/api/v1/health', healthRouter);
  app.use('/api/v1/languages', languageRouter);
  app.get('/api/v1/languages/:languageCode/courses', listLanguageCourses);
  app.use('/api/v1/courses', courseRouter);
  app.use('/api/v1/lessons', lessonRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
