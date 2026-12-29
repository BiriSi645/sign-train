// Keep this a classic script in Vite dev as well as in production.
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- A top-level import emits a module marker.
type WorkerReply = import('./handEngine').WorkerReply;
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- Same classic-script constraint.
type WorkerRequest = import('./handEngine').WorkerRequest;

async function initialize() {
  const { createHandDetector } = await import('./handModel');
  const detector = await createHandDetector();
  self.onmessage = ({ data }: MessageEvent<WorkerRequest>) => {
    const { bitmap, timestamp } = data;
    try {
      const start = performance.now();
      const { landmarks, worldLandmarks } = detector.detectForVideo(bitmap, timestamp);
      self.postMessage({
        result: { landmarks, worldLandmarks, elapsed: performance.now() - start },
      } satisfies WorkerReply);
    } catch (error) {
      self.postMessage({ error: String(error) } satisfies WorkerReply);
    } finally {
      bitmap.close();
    }
  };
  self.postMessage({ ready: true } satisfies WorkerReply);
}

void initialize().catch((error: unknown) => {
  self.postMessage({ error: String(error) } satisfies WorkerReply);
});
