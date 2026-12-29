import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const language = await prisma.signLanguage.upsert({
    where: { code: 'TID' },
    update: {
      name: 'Türk İşaret Dili (TİD)',
      isActive: true,
    },
    create: {
      code: 'TID',
      name: 'Türk İşaret Dili (TİD)',
      isActive: true,
    },
  });

  if (process.env.NODE_ENV === 'production') {
    console.log('Seed tamamlandı: TİD kaydı hazır.');
    return;
  }

  await prisma.$transaction(async (tx) => {
    const slug = 'demo-tid-katalog';
    const course = await tx.course.upsert({
      where: { languageId_slug: { languageId: language.id, slug } },
      update: {},
      create: {
        languageId: language.id,
        slug,
        title: 'Demo: TİD kurs kataloğu',
        description: 'Katalog gezinmesini denemek için oluşturulmuş örnek kayıt.',
      },
    });
    const module = await tx.module.upsert({
      where: { courseId_position: { courseId: course.id, position: 1 } },
      update: {},
      create: { courseId: course.id, position: 1, title: 'Demo modül' },
    });
    const resource = {
      resourceName: 'TİD Sözlüğü',
      resourceUrl: 'https://tidsozluk.aile.gov.tr/',
    };
    await tx.lesson.upsert({
      where: { moduleId_position: { moduleId: module.id, position: 1 } },
      update: resource,
      create: { moduleId: module.id, position: 1, title: 'Demo ders', ...resource },
    });
  });

  console.log('Seed tamamlandı: TİD ve demo katalog kayıtları hazır.');
}

main()
  .catch((error: unknown) => {
    console.error('Seed işlemi başarısız oldu.', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
