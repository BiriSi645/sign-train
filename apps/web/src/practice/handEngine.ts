import type { HandLandmarkerResult } from '@mediapipe/tasks-vision';
import { StartupDeadlineError, withStartupDeadline } from './startupDeadline';

export type Result = Pick<HandLandmarkerResult, 'landmarks' | 'worldLandmarks'> & {
  elapsed: number;
};
export type WorkerRequest = { bitmap: ImageBitmap; timestamp: number };
export type WorkerReply = { ready: true } | { result: Result } | { error: string };

export interface HandEngine {
  mode: 'worker' | 'main';
  fallbackReason?: string;
  busy: boolean;
  detect(video: HTMLVideoElement, timestamp: number): Promise<Result>;
  close(): void;
}

function openWorker(): Promise<HandEngine> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./hand.worker.ts', import.meta.url));
    let closed = false;
    let pending: { resolve: (value: Result) => void; reject: (reason: Error) => void } | null =
      null;
    const timer = window.setTimeout(() => fail(new Error('Worker model load timed out')), 12000);
    let frameTimer: number | undefined;

    function fail(error: Error) {
      window.clearTimeout(timer);
      window.clearTimeout(frameTimer);
      closed = true;
      worker.terminate();
      pending?.reject(error);
      pending = null;
      reject(error);
    }

    const engine: HandEngine = {
      mode: 'worker',
      busy: false,
      async detect(video, timestamp) {
        if (closed || engine.busy) throw new Error('Hand worker unavailable');
        engine.busy = true;
        try {
          const bitmap = await createImageBitmap(video);
          if (closed) {
            bitmap.close();
            throw new Error('Hand worker closed');
          }
          return await new Promise<Result>((resolveFrame, rejectFrame) => {
            pending = { resolve: resolveFrame, reject: rejectFrame };
            try {
              worker.postMessage({ bitmap, timestamp } satisfies WorkerRequest, [bitmap]);
              frameTimer = window.setTimeout(
                () => fail(new Error('Hand worker frame timed out')),
                5000,
              );
            } catch (error) {
              bitmap.close();
              pending = null;
              rejectFrame(error);
            }
          });
        } finally {
          engine.busy = false;
        }
      },
      close: () => fail(new Error('Hand worker closed')),
    };
    worker.addEventListener('error', (event) => fail(new Error(event.message)));
    worker.addEventListener('messageerror', () => fail(new Error('Invalid hand worker response')));
    worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
      if ('error' in data) {
        fail(new Error(data.error));
      } else if ('ready' in data) {
        window.clearTimeout(timer);
        resolve(engine);
      } else {
        window.clearTimeout(frameTimer);
        const job = pending;
        pending = null;
        job?.resolve(data.result);
      }
    };
  });
}

export async function openHandEngine(workerOnly = false): Promise<HandEngine> {
  let fallbackReason = 'Web Worker veya kare aktarımı desteklenmiyor.';
  if (typeof Worker !== 'undefined' && typeof createImageBitmap === 'function') {
    try {
      return await openWorker();
    } catch (error) {
      // A browser that cannot run the WASM loader in a classic worker still supports practice.
      fallbackReason = error instanceof Error ? error.message : String(error);
    }
  }
  if (workerOnly) {
    throw new StartupDeadlineError(
      'Serbest tanıma için el takibi başlatılamadı. Kamerayı yeniden başlatmayı deneyin.',
      { cause: fallbackReason },
    );
  }
  const detector = await withStartupDeadline(
    async (signal) => {
      const { createHandDetector } = await import('./handModel');
      signal.throwIfAborted();
      return createHandDetector(signal);
    },
    12000,
    'El takibi modeli zamanında yüklenemedi. Bağlantıyı kontrol edip yeniden deneyin.',
    (lateDetector) => lateDetector.close(),
  );
  return {
    mode: 'main',
    fallbackReason,
    busy: false,
    async detect(video, timestamp) {
      const start = performance.now();
      const { landmarks, worldLandmarks } = detector.detectForVideo(video, timestamp);
      return { landmarks, worldLandmarks, elapsed: performance.now() - start };
    },
    close: () => detector.close(),
  };
}
