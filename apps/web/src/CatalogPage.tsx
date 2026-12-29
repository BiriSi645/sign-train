import { useEffect, useState, type ReactNode } from 'react';

interface Entry {
  id: string;
  title: string;
}

interface CourseSummary extends Entry {
  description: string | null;
}

interface Course extends CourseSummary {
  language: { code: string; name: string };
  modules: (Entry & { lessons: Entry[] })[];
}

interface Lesson extends Entry {
  description: string | null;
  module: { title: string; course: Entry };
  resource: { name: string; url: string; searchTerm: string | null } | null;
}

type LoadState<T> =
  { status: 'loading' } | { status: 'success'; data: T } | { status: 'error'; message: string };

const apiUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');
const linkStyle = 'text-link';
const panelStyle = 'paper-panel';

function CatalogData<T>({ path, children }: { path: string; children: (data: T) => ReactNode }) {
  const [state, setState] = useState<LoadState<T>>({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch(`${apiUrl}/api/v1${path}`, { signal: controller.signal });
        if (response.status === 404) throw new Error('Aradığınız kayıt bulunamadı.');
        if (!response.ok) throw new Error('Bilgiler şu anda alınamıyor.');
        const { data } = (await response.json()) as { data: T };
        if (!controller.signal.aborted) setState({ status: 'success', data });
      } catch (error) {
        if (controller.signal.aborted) return;
        setState({
          status: 'error',
          message:
            error instanceof TypeError
              ? 'API bağlantısı kurulamadı.'
              : error instanceof Error
                ? error.message
                : 'Bilgiler alınamadı.',
        });
      }
    }

    void load();
    return () => controller.abort();
  }, [path]);

  return (
    <div className="mt-6">
      {state.status === 'loading' && <p role="status">Yükleniyor…</p>}
      {state.status === 'error' && <p role="alert">{state.message}</p>}
      {state.status === 'success' && children(state.data)}
    </div>
  );
}

function CourseList({ code }: { code: string }) {
  const heading = code.toUpperCase() === 'TID' ? 'TİD kursları' : `${code.toUpperCase()} kursları`;

  return (
    <>
      <h1 className="page-heading">{heading}</h1>
      <CatalogData<CourseSummary[]> path={`/languages/${code}/courses`}>
        {(courses) =>
          courses.length === 0 ? (
            <p>Bu dil için henüz kurs bulunmuyor.</p>
          ) : (
            <ul className="space-y-4">
              {courses.map((course) => (
                <li className={panelStyle} key={course.id}>
                  <h2 className="text-xl">
                    <a className={linkStyle} href={`/kurslar/${course.id}`}>
                      {course.title}
                    </a>
                  </h2>
                  {course.description && <p className="mt-2">{course.description}</p>}
                </li>
              ))}
            </ul>
          )
        }
      </CatalogData>
    </>
  );
}

function CourseDetail({ id }: { id: string }) {
  return (
    <CatalogData<Course> path={`/courses/${id}`}>
      {(course) => (
        <>
          <a
            className={linkStyle}
            href={`/diller/${encodeURIComponent(course.language.code)}/kurslar`}
          >
            {course.language.name} kurslarına dön
          </a>
          <h1 className="page-heading mt-4">{course.title}</h1>
          {course.description && <p className="mt-2">{course.description}</p>}
          {course.modules.length === 0 ? (
            <p className="mt-6">Bu kursta henüz modül bulunmuyor.</p>
          ) : (
            <ol className="mt-6 space-y-4" aria-label="Kurs modülleri">
              {course.modules.map((module) => (
                <li className={panelStyle} key={module.id}>
                  <h2 className="text-xl font-bold">{module.title}</h2>
                  {module.lessons.length === 0 ? (
                    <p className="mt-2">Bu modülde henüz ders bulunmuyor.</p>
                  ) : (
                    <ol className="mt-2 list-decimal space-y-2 pl-5">
                      {module.lessons.map((lesson) => (
                        <li key={lesson.id}>
                          <a className={linkStyle} href={`/dersler/${lesson.id}`}>
                            {lesson.title}
                          </a>
                        </li>
                      ))}
                    </ol>
                  )}
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </CatalogData>
  );
}

function LessonDetail({ id }: { id: string }) {
  return (
    <CatalogData<Lesson> path={`/lessons/${id}`}>
      {(lesson) => (
        <>
          <a className={linkStyle} href={`/kurslar/${lesson.module.course.id}`}>
            {lesson.module.course.title} kursuna dön
          </a>
          <p className="mt-5 text-ink/70">{lesson.module.title}</p>
          <h1 className="page-heading mt-1">{lesson.title}</h1>
          <div className={`mt-6 space-y-2 ${panelStyle}`}>
            <p>{lesson.description || 'Bu ders için henüz içerik eklenmedi.'}</p>
            <p>Bu ders için video bulunmuyor.</p>
          </div>
          {lesson.resource && (
            <section className={`mt-6 space-y-2 ${panelStyle}`} aria-labelledby="resources-heading">
              <h2 id="resources-heading" className="text-xl font-bold">
                Kaynaklar
              </h2>
              <a className={linkStyle} href={lesson.resource.url}>
                {lesson.resource.name === 'TİD Sözlüğü'
                  ? 'TİD Sözlüğü’nde aç'
                  : `${lesson.resource.name} — kaynağı aç`}
              </a>
              {lesson.resource.searchTerm && (
                <p>
                  Aranacak kelime: <strong>{lesson.resource.searchTerm}</strong>
                </p>
              )}
            </section>
          )}
        </>
      )}
    </CatalogData>
  );
}

export function CatalogPage() {
  const path = window.location.pathname.replace(/\/$/, '');
  const code = /^\/diller\/([a-z\d-]+)\/kurslar$/i.exec(path)?.[1];
  const courseId = /^\/kurslar\/([a-z\d-]+)$/i.exec(path)?.[1];
  const lessonId = /^\/dersler\/([a-z\d-]+)$/i.exec(path)?.[1];

  return (
    <main className="work-width pb-16 pt-9 sm:pt-14">
      <a className={`${linkStyle} mb-5 inline-block`} href="/#languages">
        Ders kataloğuna dön
      </a>
      {code && <CourseList code={code} />}
      {courseId && <CourseDetail id={courseId} />}
      {lessonId && <LessonDetail id={lessonId} />}
      {!code && !courseId && !lessonId && <h1 className="page-heading">Sayfa bulunamadı</h1>}
    </main>
  );
}
