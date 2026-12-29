import { useEffect, useState } from 'react';
import { practiceHistoryKey, readPracticeHistory } from './history';

export function usePracticeHistory() {
  const [history, setHistory] = useState(() => readPracticeHistory());

  useEffect(() => {
    const refresh = () => setHistory(readPracticeHistory());
    function onStorage(event: StorageEvent) {
      if (event.key === practiceHistoryKey || event.key === null) refresh();
    }
    window.addEventListener('pageshow', refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return history;
}
