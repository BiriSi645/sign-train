import { useHandCamera } from './useHandCamera';

export default function FreeRecognitionPage() {
  const { videoRef, overlayRef, start, stop, state, frameState, previewing, guess, error } =
    useHandCamera(null, 'recognition');
  const active = state !== 'idle' && state !== 'error';
  const status = {
    idle: 'Kamera kapalı.',
    permission: 'Kamera izni bekleniyor.',
    preview: 'Kameradan görüntü bekleniyor.',
    loading: 'El takibi yükleniyor.',
    error,
    running: guess
      ? `Tahmin: ${guess}`
      : frameState === 'no-hand'
        ? 'El algılanmadı.'
        : frameState === 'poor'
          ? 'Görüntü yetersiz.'
          : 'Harf belirlenemedi',
  }[state];

  return (
    <main className="work-width pb-16 pt-9 sm:pt-14">
      <h1 className="page-heading mb-6">Serbest Tanıma Odası</h1>
      <div className="paper-panel">
        <div className="camera-view">
          <video
            ref={videoRef}
            width={640}
            height={480}
            playsInline
            muted
            aria-label="Canlı kamera önizlemesi"
            className={`block h-auto w-full -scale-x-100 ${previewing ? '' : 'invisible'}`}
          />
          <canvas
            ref={overlayRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100"
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          <button
            type="button"
            className="action-button action-primary w-full sm:w-auto"
            onClick={active ? stop : () => void start()}
          >
            {active ? 'Kamerayı durdur' : 'Kamerayı başlat'}
          </button>
          <p role="status" aria-atomic="true" className="camera-status grow">
            {status}
          </p>
        </div>
      </div>
    </main>
  );
}
