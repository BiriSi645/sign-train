import { useLayoutEffect, useRef, useState } from 'react';
import { matchesDemo, matchesReference, type DemoPose, type Pose } from './pose';
import { useHandCamera } from './useHandCamera';
import type { LetterFeedback } from './letterTracking';
import { letterRules } from './letterRules';
import { PracticeNotes } from './PracticeLibrary';
import { ATrackingPanel } from './ATrackingPanel';
import { CameraMetricsPanel } from './CameraMetricsPanel';
import { completePracticeSession, createPracticeId } from './history';
import { alphabet, alphabetEntry, letterPracticePath, type PracticeLetter } from './alphabet';

const primaryButton = 'action-button action-primary';
const secondaryButton = 'action-button action-secondary';

const demos = [
  {
    id: 'open',
    label: 'Açık avuç',
    hint: 'Avucunuzu kameraya çevirin ve dört uzun parmağınızı uzatın.',
  },
  { id: 'fist', label: 'Yumruk', hint: 'Dört uzun parmağınızı avucunuza doğru kıvırın.' },
] as const;

const frameMessages = {
  waiting: 'Kameradan görüntü bekleniyor.',
  'no-hand': 'El algılanmadı. Tek elinizi çerçeveye alın.',
  poor: 'Görüntü yetersiz. Işığı artırın ve tek elinizi tamamen çerçeveye alın.',
  ready: 'El algılandı. Pozunuz hazırsa devam edin.',
};

const letterMessages: Record<LetterFeedback, string> = {
  'show-hands': 'İki elini de kameraya göster.',
  'make-v': 'Bir elinde işaret ve orta parmağını V şeklinde aç.',
  'place-index': 'Diğer elinin işaret parmağını V’nin arasına yatay getir.',
  matched: 'Doğrulandı',
  'join-rings': 'Halkaları birbirine değdir',
  'ring-overlap': 'Birleşme doğrulanamadı',
  'looks-like': 'A’ya benziyor',
  steady: 'Ellerini kısa bir an sabit tut',
  unverified: 'Konum doğrulanamadı',
  missing: 'İşaret için gereken elleri tamamen kadraja al.',
  'wrong-shape': 'El şeklini ve ellerin konumunu pratik notlarına göre düzenle.',
  'hold-shape': 'El şeklini bir an sabit tut.',
  'do-motion': 'Başlangıç şekli görüldü. Şimdi hareketi yap.',
  'motion-unverified': 'Hareket doğrulanamadı. Başlangıç şeklinden tekrar dene.',
  'support-missing': 'El şekli benziyor. İkinci eli de göster.',
  'partial-verified': 'Benziyor. Tarifin yalnızca görülebilen adımları eşleşti.',
};

const matchedMessages: Partial<Record<PracticeLetter, string>> = {
  B: 'Halkalar görüntüde birleşiyor.',
  R: 'İkinci işaret parmağı P şekline yakın görünüyor.',
};

export default function PracticePage({
  initialLetter,
}: {
  initialLetter: PracticeLetter | undefined;
}) {
  const {
    videoRef,
    overlayRef,
    start,
    stop,
    getPose,
    state,
    frameState,
    error,
    aFeedback,
    getADiagnostics,
    previewing,
    metrics,
    selectAlphabetTask,
  } = useHandCamera(initialLetter ?? null);
  const [mode, setMode] = useState<DemoPose | 'custom' | 'A'>('open');
  const [selectedLetter, setSelectedLetter] = useState(initialLetter);
  const practiceLetter = selectedLetter ?? (mode === 'A' ? 'A' : undefined);
  const letterIndex = alphabet.findIndex(({ letter }) => letter === practiceLetter);
  const previousLetter = alphabet[letterIndex - 1]?.letter;
  const nextLetter = alphabet[letterIndex + 1]?.letter;
  const partial =
    practiceLetter && practiceLetter !== 'A'
      ? (letterRules[practiceLetter] as { partial?: string }).partial
      : undefined;
  const [reference, setReference] = useState<Pose | null>(null);
  const [feedback, setFeedback] = useState('');
  const [historyMessage, setHistoryMessage] = useState<'saved' | 'unavailable' | null>(null);
  const cameraSessionId = useRef<string | null>(null);
  const busy = state === 'permission' || state === 'preview' || state === 'loading';
  const running = state === 'running';
  const cameraFeedback = practiceLetter
    ? ((aFeedback === 'matched' ? matchedMessages[practiceLetter] : undefined) ??
      letterMessages[aFeedback])
    : frameMessages[frameState];
  const poseReady = running && frameState === 'ready';
  const currentDemo = demos.find((demo) => demo.id === mode);
  const cameraStatus = {
    idle: 'Kamera kapalı.',
    permission: 'Kamera izni bekleniyor.',
    preview: 'Kameradan ilk görüntü bekleniyor.',
    loading: 'El takibi yükleniyor.',
    running: 'Kamera açık.',
    error: 'Kamera kapalı.',
  }[state];

  function changeLetter(letter: PracticeLetter | undefined) {
    if (!letter || letter === practiceLetter) return;
    selectAlphabetTask(letter);
    setSelectedLetter(letter);
    window.history.replaceState(window.history.state, '', letterPracticePath(letter));
  }

  useLayoutEffect(() => {
    if (previewing) metrics.markPreview(performance.now());
  }, [previewing, metrics]);

  useLayoutEffect(() => {
    metrics.commitFeedback(performance.now());
  }, [aFeedback, metrics]);

  function toggleCamera() {
    setFeedback('');
    if (running || busy) {
      const id = cameraSessionId.current;
      cameraSessionId.current = null;
      stop();
      if (running && practiceLetter && id) {
        const saved = completePracticeSession({
          id,
          letter: practiceLetter,
          finishedAt: new Date().toISOString(),
          mode: 'camera',
        });
        setHistoryMessage(saved ? 'saved' : 'unavailable');
      }
      return;
    }
    setHistoryMessage(null);
    cameraSessionId.current = createPracticeId();
    void start();
  }

  function saveReference() {
    const pose = getPose();
    if (!pose) {
      setFeedback('Poz alınamadı. Elinizi çerçevede sabit tutup tekrar deneyin.');
      return;
    }
    setReference(pose);
    setFeedback('Referans alındı. Elinizi yeniden konumlandırıp denemenizi karşılaştırın.');
  }

  function compare() {
    if (mode === 'A') return;
    const pose = getPose();
    if (!pose) {
      setFeedback('Poz alınamadı. Elinizi çerçevede sabit tutup tekrar deneyin.');
      return;
    }
    const close =
      mode === 'custom' ? reference && matchesReference(pose, reference) : matchesDemo(pose, mode);
    setFeedback(
      close
        ? 'El şekli referansa yakın.'
        : 'El şekli referanstan farklı. Pozunuzu değiştirip tekrar deneyin.',
    );
  }

  return (
    <main className="site-width pb-16 pt-9 sm:pt-14">
      <h1 aria-live="polite" className="page-heading">
        {practiceLetter
          ? `${alphabetEntry(practiceLetter).name ?? practiceLetter} harfi · Kamerayla pratik`
          : 'Kamera ile pratik'}
      </h1>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
        <section aria-labelledby="camera-heading" className="paper-panel min-w-0">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 id="camera-heading" className="text-xl font-bold">
              Kamera
            </h2>
            <p role="status" className="text-sm font-semibold text-ink/75">
              {cameraStatus}
            </p>
          </div>
          {practiceLetter && (
            <nav aria-label="Harfler arasında geçiş" className="mb-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                className={secondaryButton}
                disabled={!previousLetter}
                onClick={() => changeLetter(previousLetter)}
              >
                Önceki harf
              </button>
              <button
                type="button"
                className={secondaryButton}
                disabled={!nextLetter}
                onClick={() => changeLetter(nextLetter)}
              >
                Sonraki harf
              </button>
            </nav>
          )}
          <div className="camera-view">
            <video
              ref={videoRef}
              muted
              playsInline
              width={640}
              height={480}
              aria-label="Canlı kamera önizlemesi"
              className="block h-auto w-full -scale-x-100"
            />
            <canvas
              ref={overlayRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100"
            />
            {!previewing && (
              <div
                className="absolute inset-0 grid place-items-center bg-ink p-6 text-center text-white/80"
                aria-hidden="true"
              >
                {busy ? 'Kamera hazırlanıyor…' : 'Kamera kapalı'}
              </div>
            )}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              className={`w-full sm:w-auto ${primaryButton}`}
              onClick={toggleCamera}
            >
              {running || busy ? 'Kamerayı durdur' : 'Kamerayı başlat'}
            </button>
            <p role="status" aria-atomic="true" className="camera-status min-w-0 grow">
              {running ? cameraFeedback : 'Geri bildirim kamera açılınca gösterilir.'}
            </p>
          </div>
          {historyMessage === 'saved' && (
            <p className="mt-4" role="status">
              Oturum pratik geçmişine eklendi.
            </p>
          )}
          {historyMessage === 'unavailable' && (
            <p className="mt-4" role="alert">
              Tarayıcı yerel depolamaya izin vermediği için oturum kaydedilemedi.
            </p>
          )}
          {error && (
            <div className="mt-4 rounded-md border border-coral/30 bg-coral/5 p-4">
              <p role="alert">{error}</p>
            </div>
          )}
          {import.meta.hot && practiceLetter === 'A' && <ATrackingPanel read={getADiagnostics} />}
          {import.meta.hot && <CameraMetricsPanel metrics={metrics} />}
        </section>

        <div className="min-w-0">
          {practiceLetter && <PracticeNotes letter={practiceLetter} />}
          {partial && <p className="paper-panel mb-5 text-sm">{partial}</p>}
          {!selectedLetter && (
            <section aria-labelledby="pose-heading" className="paper-panel">
              <h2 id="pose-heading" className="text-xl font-bold">
                Referans seç
              </h2>
              <fieldset className="mt-5 grid gap-2">
                <legend className="sr-only">Referans türü</legend>
                {[
                  { id: 'A' as const, label: 'Alfabe → A' },
                  ...demos,
                  { id: 'custom' as const, label: 'Kendi referansım' },
                ].map(({ id, label }) => (
                  <label
                    key={id}
                    className="flex cursor-pointer items-center gap-3 rounded-md border border-ink/15 px-4 py-3 has-[:checked]:border-teal has-[:checked]:bg-teal/10"
                  >
                    <input
                      type="radio"
                      name="pose"
                      checked={mode === id}
                      className="h-4 w-4 accent-teal"
                      onChange={() => {
                        setMode(id);
                        selectAlphabetTask(id === 'A' ? id : null);
                        setFeedback('');
                      }}
                    />
                    {label}
                  </label>
                ))}
              </fieldset>
              {!practiceLetter && (
                <>
                  <p className="mt-4 leading-6">
                    {currentDemo?.hint ??
                      (reference
                        ? 'Referans bu oturumda hazır. Yeni bir poz deneyin veya referansınızı değiştirin.'
                        : 'Tek elinizi kameraya gösterin ve Referans al düğmesine basın.')}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    {mode === 'custom' && (
                      <button
                        type="button"
                        className={secondaryButton}
                        disabled={!poseReady}
                        onClick={saveReference}
                      >
                        {reference ? 'Referansı yenile' : 'Referans al'}
                      </button>
                    )}
                    <button
                      type="button"
                      className={primaryButton}
                      disabled={!poseReady || (mode === 'custom' && !reference)}
                      onClick={compare}
                    >
                      Denemeyi karşılaştır
                    </button>
                  </div>
                  <p role="status" className={feedback ? 'camera-status mt-4' : undefined}>
                    {feedback}
                  </p>
                </>
              )}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
