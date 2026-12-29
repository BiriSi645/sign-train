import { Router } from 'express';
import { listActiveLanguages } from './language.service.js';

export const languageRouter = Router();

languageRouter.get('/', async (_request, response) => {
  const languages = await listActiveLanguages();
  response.json({ data: languages });
});
