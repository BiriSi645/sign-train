import { describe, expect, it } from 'vitest';
import { alphabet, letterPracticePath } from './alphabet';
import {
  completePracticeSession,
  practiceHistoryKey,
  readPracticeHistory,
  summarizePracticeHistory,
} from './history';

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      items.set(key, value);
    },
  };
}

const first = {
  id: 'session-1',
  letter: 'A',
  mode: 'camera',
  finishedAt: '2026-12-24T12:00:00Z',
} as const;
const second = {
  id: 'session-2',
  letter: 'A',
  mode: 'camera-free',
  finishedAt: '2026-12-24T13:00:00Z',
} as const;

describe('Yerel pratik geçmişi', () => {
  it('ilk okuma boş döner ve depolamaya kayıt yazmaz', () => {
    const storage = memoryStorage();
    expect(readPracticeHistory(storage)).toEqual([]);
    expect(summarizePracticeHistory(readPracticeHistory(storage))).toEqual([]);
    expect(storage.getItem(practiceHistoryKey)).toBeNull();
  });

  it('eski kamerasız oturum yeni kamera oturumuyla aynı geçmişte kalır', () => {
    const storage = memoryStorage();
    storage.setItem(practiceHistoryKey, JSON.stringify([second]));
    expect(completePracticeSession(first, storage)).toBe(true);
    expect(readPracticeHistory(storage)).toEqual([second, first]);
    expect(summarizePracticeHistory(readPracticeHistory(storage))).toEqual([
      { letter: 'A', count: 2, finishedAt: second.finishedAt },
    ]);
  });

  it('aynı oturum kimliği ikinci kez yazılmaz ve ilk bitiş zamanı korunur', () => {
    const storage = memoryStorage();
    completePracticeSession(first, storage);
    completePracticeSession({ ...first, finishedAt: second.finishedAt }, storage);
    expect(readPracticeHistory(storage)).toEqual([first]);
  });

  it('yerel kayıtta yalnızca oturum kimliği, harf ve bitiş zamanı tutulur', () => {
    const storage = memoryStorage();
    const payload = { ...first, landmarks: [0, 1, 2], image: 'preview' };
    completePracticeSession(payload, storage);
    expect(JSON.parse(storage.getItem(practiceHistoryKey)!)).toEqual([first]);
  });

  it('V0.5 kayıtlarında eksik mod alanını kamera olarak okur', () => {
    const storage = memoryStorage();
    storage.setItem(
      practiceHistoryKey,
      JSON.stringify([{ id: first.id, letter: first.letter, finishedAt: first.finishedAt }]),
    );
    expect(readPracticeHistory(storage)).toEqual([first]);
  });

  it('yerel depolama kullanılamazsa kayıt sonucunu başarısız döndürür', () => {
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('Storage unavailable');
      },
    };
    expect(completePracticeSession(first, storage)).toBe(false);
  });

  it('29 harfi saklar ve I ile İ geçmişini ve devam rotalarını ayrı tutar', () => {
    const storage = memoryStorage();
    alphabet.forEach(({ letter }, i) => {
      expect(
        completePracticeSession(
          {
            id: `alphabet-${i}`,
            letter,
            mode: 'camera',
            finishedAt: new Date(Date.UTC(2026, 11, 25, 12, i)).toISOString(),
          },
          storage,
        ),
      ).toBe(true);
    });
    completePracticeSession(
      {
        id: 'i-dotless-recent',
        letter: 'I',
        mode: 'camera',
        finishedAt: '2026-12-25T14:00:00Z',
      },
      storage,
    );
    const history = readPracticeHistory(storage);
    expect(history).toHaveLength(30);
    const summary = summarizePracticeHistory(history);
    expect(summary.map(({ letter }) => letter)).toEqual(alphabet.map(({ letter }) => letter));
    expect(summary.find(({ letter }) => letter === 'I')?.count).toBe(2);
    expect(summary.find(({ letter }) => letter === 'İ')?.count).toBe(1);
    expect(letterPracticePath(history[0]!.letter)).toBe('/pratik/i-noktasiz/kamera');
    completePracticeSession(
      {
        id: 'i-dotted-recent',
        letter: 'İ',
        mode: 'camera',
        finishedAt: '2026-12-25T15:00:00Z',
      },
      storage,
    );
    expect(letterPracticePath(readPracticeHistory(storage)[0]!.letter)).toBe(
      '/pratik/i-noktali/kamera',
    );
  });
});
