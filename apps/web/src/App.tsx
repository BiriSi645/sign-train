import { lazy, Suspense, useEffect, useState } from 'react';
import { getLanguages, type SignLanguage } from './api/languages';
import { CatalogPage } from './CatalogPage';
import { AlphabetPage, PracticeHistoryPage } from './practice/PracticeLibrary';
import { alphabetPracticeRoute, letterPracticePath } from './practice/alphabet';
import { usePracticeHistory } from './practice/usePracticeHistory';

const PracticePage = lazy(() => import('./practice/PracticePage'));
const FreeRecognitionPage = lazy(() => import('./practice/FreeRecognitionPage'));
const recognitionPath = '/serbest-tanima';

export function App() {
  const path = window.location.pathname.replace(/\/$/, '') || '/';
  return (
    <>
      <header className="site-header">
        <div className="site-width site-header-inner">
          <a className="wordmark" href="/" aria-label="SignTrain ana sayfa">
            Sign<span>Train</span>
          </a>
          <nav aria-label="Ana menü" className="site-nav">
            <a href="/alfabe" aria-current={path === '/alfabe' ? 'page' : undefined}>
              Alfabe
            </a>
            <a href={recognitionPath} aria-current={path === recognitionPath ? 'page' : undefined}>
              Serbest tanıma
            </a>
            <a
              href="/pratik-gecmisi"
              aria-current={path === '/pratik-gecmisi' ? 'page' : undefined}
            >
              Pratik geçmişi
            </a>
            <a href="/#languages">Dersler</a>
          </nav>
        </div>
      </header>
      <PageContent path={path} />
    </>
  );
}

function PageContent({ path }: { path: string }) {
  const letter = alphabetPracticeRoute(path);
  if (path === '/alfabe') return <AlphabetPage />;
  if (path === '/pratik-gecmisi') return <PracticeHistoryPage />;
  if (path === recognitionPath || path === '/pratik' || letter) {
    return (
      <Suspense
        fallback={
          <p className="site-width py-8" role="status">
            Pratik ekranı yükleniyor…
          </p>
        }
      >
        {path === recognitionPath ? (
          <FreeRecognitionPage />
        ) : (
          <PracticePage initialLetter={letter} />
        )}
      </Suspense>
    );
  }

  return path === '/' ? <HomePage /> : <CatalogPage />;
}

function HomePage() {
  const lastSession = usePracticeHistory()[0];
  const [languages, setLanguages] = useState<SignLanguage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    getLanguages(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setLanguages(data);
      })
      .catch((requestError: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          requestError instanceof Error ? requestError.message : 'Beklenmeyen bir hata oluştu.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, []);

  return (
    <>
      <main>
        <section className="site-width home-intro">
          <div className="home-intro-copy">
            <h1 className="home-title">
              Türk İşaret Dili <em>pratiği.</em>
            </h1>
            <p className="home-summary">
              Alfabedeki harfleri kendi hızında çalış. İstersen kamerayı açıp el şeklin için anında
              geri bildirim al.
            </p>
            <div className="home-actions">
              <a className="action-button action-primary" href="/alfabe">
                Alfabe pratiği
              </a>
              <a className="action-button action-secondary" href={recognitionPath}>
                Serbest tanıma
              </a>
            </div>
            {lastSession && (
              <a
                className="text-link mt-5 inline-block"
                href={letterPracticePath(lastSession.letter)}
              >
                Pratiğe devam et
              </a>
            )}
          </div>
          <div className="home-photo">
            <img
              src={`${import.meta.env.BASE_URL}calisma-masasi.webp`}
              alt=""
              width={1448}
              height={1086}
              fetchPriority="high"
            />
          </div>
        </section>

        <section id="languages" className="catalog-section">
          <div className="site-width catalog-inner">
            <h2 className="section-heading">Ders kataloğu</h2>
            <div aria-live="polite">
              {isLoading && <p className="text-ink/70">Diller yükleniyor…</p>}
              {error && (
                <p className="paper-panel border-coral/40 bg-coral/5" role="alert">
                  {error}
                </p>
              )}
              {!isLoading && !error && languages.length === 0 && (
                <p className="paper-panel">Henüz aktif bir dil bulunmuyor.</p>
              )}
              <ul className="divide-y divide-ink/15">
                {languages.map((language) => (
                  <li key={language.id}>
                    <a
                      className="catalog-link"
                      href={`/diller/${encodeURIComponent(language.code)}/kurslar`}
                    >
                      <span>
                        <span className="block text-lg font-semibold">{language.name}</span>
                        <span className="text-sm text-ink/70">Kursları görüntüle</span>
                      </span>
                      <span aria-hidden="true">↗</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-width site-footer">
        <span>SignTrain</span>
        <a className="text-link" href="/pratik-gecmisi">
          Pratik geçmişi
        </a>
      </footer>
    </>
  );
}
