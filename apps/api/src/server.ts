import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './db/prisma.js';

const app = createApp({ clientOrigin: env.CLIENT_ORIGIN });

const server = app.listen(env.API_PORT, () => {
  console.log(`SignTrain API http://localhost:${env.API_PORT} adresinde çalışıyor.`);
});

async function shutdown(signal: string) {
  console.log(`${signal} alındı, sunucu kapatılıyor.`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
