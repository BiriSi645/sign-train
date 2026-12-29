import type { ReactNode } from 'react';
import {
  alphabet,
  alphabetEntry,
  egoAlphabetUrl,
  letterPracticePath,
  type PracticeLetter,
} from './alphabet';
import { summarizePracticeHistory } from './history';
import { usePracticeHistory } from './usePracticeHistory';

const link = 'text-link';
const panel = 'paper-panel';
const date = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'long', timeStyle: 'short' });

function LibraryPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="work-width pb-16 pt-9 sm:pt-14">
      <h1 className="page-heading mb-6 sm:mb-8">{title}</h1>
      {children}
    </main>
  );
}

export function AlphabetPage() {
  return (
    <LibraryPage title="Alfabe">
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-7">
        {alphabet.map(({ letter }) => (
          <li key={letter}>
            <a
              href={letterPracticePath(letter)}
              aria-label={`${alphabetEntry(letter).name ?? letter} harfi`}
              className="letter-tile"
            >
              {letter}
            </a>
          </li>
        ))}
      </ul>
    </LibraryPage>
  );
}

function EgoSource({ letter }: { letter: PracticeLetter }) {
  return (
    <a
      className={`mt-4 inline-block ${link}`}
      href={alphabetEntry(letter).sourceUrl ?? egoAlphabetUrl}
    >
      EGO · Türk İşaret Dili Alfabesi
    </a>
  );
}

export function PracticeNotes({ letter }: { letter: PracticeLetter }) {
  return (
    <section className={`mb-5 ${panel}`}>
      <h2 className="text-xl font-bold">Pratik notları</h2>
      <p className="mt-1 text-sm text-ink/70">Kullanıcının verdiği tarif</p>
      <ol className="mt-3 list-decimal space-y-2 pl-5 leading-relaxed marker:font-semibold marker:text-teal">
        {alphabetEntry(letter).reference.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <EgoSource letter={letter} />
    </section>
  );
}

export function PracticeHistoryPage() {
  const summary = summarizePracticeHistory(usePracticeHistory());
  return (
    <LibraryPage title="Pratik geçmişi">
      {summary.length === 0 ? (
        <section className={panel}>
          <p>Henüz tamamlanmış bir pratik oturumu yok.</p>
          <a href="/alfabe" className={`mt-4 inline-block ${link}`}>
            Alfabeye git
          </a>
        </section>
      ) : (
        <ul className="space-y-4">
          {summary.map(({ letter, count, finishedAt }) => (
            <li className={panel} key={letter}>
              <h2 className="section-heading">{alphabetEntry(letter).name ?? letter}</h2>
              <dl className="mb-4 mt-3 grid gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-sm">Oturum sayısı</dt>
                  <dd className="font-bold tabular-nums">{count}</dd>
                </div>
                <div>
                  <dt className="text-sm">Son çalışma</dt>
                  <dd>
                    <time dateTime={finishedAt}>{date.format(new Date(finishedAt))}</time>
                  </dd>
                </div>
              </dl>
              <a className={link} href={letterPracticePath(letter)}>
                {letter} harfine devam et
              </a>
            </li>
          ))}
        </ul>
      )}
    </LibraryPage>
  );
}
