export function createCameraMetrics() {
  let started: number | null = null;
  let cameraFrame: number | null = null;
  let preview: number | null = null;
  let firstHand: number | null = null;
  let pendingFeedback: number | null = null;
  let modelTimes: number[] = [];
  let feedbackTimes: number[] = [];
  let frames = 0;
  let engine: 'worker' | 'main' | null = null;
  let fallbackReason: string | null = null;

  function add(samples: number[], value: number) {
    if (samples.length >= 240) samples.shift();
    samples.push(value);
  }

  function summarize(samples: number[]) {
    if (samples.length === 0) return null;
    const sorted = [...samples].sort((a, b) => a - b);
    return {
      count: sorted.length,
      median: sorted[Math.floor((sorted.length - 1) / 2)]!,
      p95: sorted[Math.ceil(sorted.length * 0.95) - 1]!,
    };
  }

  return {
    reset(now: number) {
      started = now;
      cameraFrame = preview = firstHand = pendingFeedback = null;
      modelTimes = [];
      feedbackTimes = [];
      frames = 0;
      engine = null;
      fallbackReason = null;
    },
    setEngine(mode: 'worker' | 'main', reason?: string) {
      engine = mode;
      fallbackReason = reason ?? null;
    },
    markCameraFrame(now: number) {
      if (started !== null) cameraFrame ??= now - started;
    },
    markPreview(now: number) {
      if (started !== null) preview ??= now - started;
    },
    markModel(tookMs: number, hands: number, now: number) {
      frames++;
      if (frames > 5) add(modelTimes, tookMs);
      if (hands > 0 && started !== null) firstHand ??= now - started;
    },
    queueFeedback(frameTime: number) {
      pendingFeedback = frameTime;
    },
    commitFeedback(now: number) {
      if (pendingFeedback !== null) add(feedbackTimes, Math.max(0, now - pendingFeedback));
      pendingFeedback = null;
    },
    clearFeedback() {
      pendingFeedback = null;
    },
    snapshot() {
      return {
        cameraFrame,
        preview,
        firstHand,
        frames,
        engine,
        fallbackReason,
        model: summarize(modelTimes),
        feedback: summarize(feedbackTimes),
      };
    },
  };
}

export type CameraMetrics = ReturnType<typeof createCameraMetrics>;
