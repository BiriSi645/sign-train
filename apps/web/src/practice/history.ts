import { alphabet, type PracticeLetter } from './alphabet';

type StoredPracticeMode = 'camera' | 'camera-free';

export interface PracticeSession {
  id: string;
  letter: PracticeLetter;
  finishedAt: string;
  mode: StoredPracticeMode;
}

export const practiceHistoryKey = 'signbridge.practice-history.v1';
type PracticeStorage = Pick<Storage, 'getItem' | 'setItem'>;

function isSession(
  value: unknown,
): value is Omit<PracticeSession, 'mode'> & { mode?: StoredPracticeMode } {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<PracticeSession>;
  return (
    typeof row.id === 'string' &&
    row.id.length > 0 &&
    alphabet.some(({ letter }) => row.letter === letter) &&
    typeof row.finishedAt === 'string' &&
    Number.isFinite(Date.parse(row.finishedAt)) &&
    (row.mode === undefined || row.mode === 'camera' || row.mode === 'camera-free')
  );
}

function readSessions(storage: PracticeStorage): PracticeSession[] {
  const value: unknown = JSON.parse(storage.getItem(practiceHistoryKey) ?? '[]');
  if (!Array.isArray(value)) return [];
  const unique = new Map<string, PracticeSession>();
  for (const row of value) {
    if (isSession(row) && !unique.has(row.id)) {
      const { id, letter, finishedAt, mode = 'camera' } = row;
      unique.set(id, { id, letter, finishedAt, mode });
    }
  }
  return [...unique.values()].sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt));
}

export function readPracticeHistory(storage?: PracticeStorage): PracticeSession[] {
  try {
    return readSessions(storage ?? window.localStorage);
  } catch {
    return [];
  }
}

export function completePracticeSession(
  session: PracticeSession & { mode: 'camera' },
  storage?: PracticeStorage,
) {
  try {
    const target = storage ?? window.localStorage;
    const existing = readPracticeHistory(target);
    if (!existing.some(({ id }) => id === session.id)) {
      const { id, letter, finishedAt, mode } = session;
      target.setItem(
        practiceHistoryKey,
        JSON.stringify([{ id, letter, finishedAt, mode }, ...existing]),
      );
    }
    return true;
  } catch {
    return false;
  }
}

export function summarizePracticeHistory(sessions: PracticeSession[]) {
  return alphabet.flatMap(({ letter }) => {
    const matching = sessions.filter((session) => session.letter === letter);
    const latest = matching.reduce<PracticeSession | undefined>(
      (newest, session) =>
        !newest || Date.parse(session.finishedAt) > Date.parse(newest.finishedAt)
          ? session
          : newest,
      undefined,
    );
    if (!latest) return [];
    return [
      {
        letter,
        count: matching.length,
        finishedAt: latest.finishedAt,
      },
    ];
  });
}

export function createPracticeId() {
  return Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}
