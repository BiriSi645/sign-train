import { renderToReadableStream, renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import FreeRecognitionPage from './FreeRecognitionPage';
import {
  alphabet,
  alphabetEntry,
  alphabetPracticeRoute,
  egoAlphabetUrl,
  letterPracticePath,
} from './alphabet';

function renderPath(pathname: string) {
  vi.stubGlobal('window', { location: { pathname } });
  try {
    return renderToStaticMarkup(<App />);
  } finally {
    vi.unstubAllGlobals();
  }
}

async function renderPracticePath(pathname: string) {
  vi.stubGlobal('window', { location: { pathname } });
  try {
    const stream = await renderToReadableStream(<App />);
    await stream.allReady;
    return await new Response(stream).text();
  } finally {
    vi.unstubAllGlobals();
  }
}

it('ana sayfadan serbest tanımaya bağlantı verir ve oda kamerayı kapalı açar', () => {
  const home = renderPath('/');
  expect(home).toContain('href="/serbest-tanima">Serbest tanıma</a>');
  expect(home).toContain('href="/alfabe">Alfabe pratiği</a>');
  expect(renderPath('/serbest-tanima')).toContain('Pratik ekranı yükleniyor');
  const room = renderToStaticMarkup(<FreeRecognitionPage />);
  expect(room).toContain('Serbest Tanıma Odası');
  expect(room).toContain('Kamerayı başlat');
  expect(room).toContain('Kamera kapalı.');
  expect(room).toMatch(/<canvas aria-hidden="true" class="[^"]*-scale-x-100"/);
  expect(room).not.toContain('Tahmin:');
});

describe('Türkçe alfabe', () => {
  it('A ile başlar, Z ile biter ve Türkçe sırada tam 29 kart gösterir', () => {
    expect(alphabet.map(({ letter }) => letter).join(' ')).toBe(
      'A B C Ç D E F G Ğ H I İ J K L M N O Ö P R S Ş T U Ü V Y Z',
    );
    expect(alphabet).toHaveLength(29);
    const paths = alphabet.map(({ letter }) => letterPracticePath(letter));
    expect(new Set(paths).size).toBe(29);
    const html = renderPath('/alfabe');
    expect([...html.matchAll(/href="(\/pratik\/[^"]+)"/g)].map((match) => match[1])).toEqual(paths);
  });

  it('I ve İ ayrı kamera rotaları kullanır', () => {
    expect(letterPracticePath('I')).toBe('/pratik/i-noktasiz/kamera');
    expect(letterPracticePath('İ')).toBe('/pratik/i-noktali/kamera');
    expect(alphabetPracticeRoute(letterPracticePath('I'))).toBe('I');
    expect(alphabetPracticeRoute(letterPracticePath('İ'))).toBe('İ');
  });

  it('29 harf doğrudan kamera ekranını, notları ve EGO kaynağını açar', async () => {
    for (const { letter } of alphabet) {
      const practice = await renderPracticePath(letterPracticePath(letter));
      const title = `${alphabetEntry(letter).name ?? letter} harfi`;
      expect(practice).toContain(`>${title} · Kamerayla pratik</h1>`);
      expect(practice).toContain(egoAlphabetUrl);
      expect(practice).toContain('<video');
      expect(practice).toContain('Kamerayı başlat');
      expect(practice).toContain('Kamera kapalı.');
      for (const step of alphabetEntry(letter).reference) {
        expect(practice).toContain(step);
      }
    }
  });

  it.each(['/pratik/i-noktali', '/pratik/i-noktali/kamerasiz'])(
    'eski %s bağlantısı da doğrudan kamera ekranını açar',
    async (path) => {
      const practice = await renderPracticePath(path);
      expect(practice).toContain('Noktalı İ harfi · Kamerayla pratik');
      expect(practice).toContain('Kamerayı başlat');
    },
  );
});
