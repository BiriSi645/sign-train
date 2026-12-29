import { useCallback, useEffect, useRef, useState } from 'react';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { describePose, type Pose } from './pose';
import { MAX_FRAME_GAP_MS, type AHold } from './alphabetA';
import { stabilizeAPracticeFeedback, type ADiagnostics } from './alphabetTracking';
import type { PracticeLetter } from './alphabet';
import {
  createLetterTracking,
  updateLetter,
  type LetterFeedback,
  type LetterTracking,
} from './letterTracking';
import { createCameraMetrics } from './cameraMetrics';
import { openHandEngine, type HandEngine } from './handEngine';
import { StartupDeadlineError, withStartupDeadline } from './startupDeadline';
import { createFreeRecognition } from './freeRecognition';

type CameraState = 'idle' | 'permission' | 'preview' | 'loading' | 'running' | 'error';
type FrameState = 'waiting' | 'no-hand' | 'poor' | 'ready';

interface Session {
  stream?: MediaStream;
  frame?: number;
}

const connections = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [0, 17],
] as const;

function isHandInFrame(hand: { x: number; y: number }[]) {
  const width = Math.max(...hand.map((p) => p.x)) - Math.min(...hand.map((p) => p.x));
  const height = Math.max(...hand.map((p) => p.y)) - Math.min(...hand.map((p) => p.y));
  const clipped = hand.some((p) => p.x < 0.02 || p.x > 0.98 || p.y < 0.02 || p.y > 0.98);
  return Math.max(width, height) >= 0.17 && !clipped;
}

function cameraError(error: unknown) {
  if (error instanceof StartupDeadlineError) return error.message;
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') {
      return 'Kamera izni verilmedi. Bu site için kamera iznini açıp yeniden deneyebilirsiniz.';
    }
    if (error.name === 'NotFoundError')
      return 'Kamera bulunamadı. Bir kamera bağlayıp yeniden deneyin.';
    if (error.name === 'NotReadableError' || error.name === 'AbortError') {
      return 'Kamera açılamadı. Kamerayı kullanan diğer uygulamaları kapatıp yeniden deneyin.';
    }
  }
  return 'Kamera veya el takibi başlatılamadı. Bağlantınızı kontrol edip yeniden deneyin.';
}

export function useHandCamera(
  initialLetter: PracticeLetter | null = null,
  mode: 'practice' | 'recognition' = 'practice',
) {
  const [metrics] = useState(createCameraMetrics);
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const active = useRef<Session | null>(null);
  const enginePromise = useRef<Promise<HandEngine> | null>(null);
  const latest = useRef<{ pose: Pose; time: number } | null>(null);
  const practiceLetter = useRef(initialLetter);
  const generation = useRef(0);
  const lastAFMessage = useRef<LetterFeedback>(initialLetter === 'A' ? 'show-hands' : 'missing');
  const lastFrameState = useRef<FrameState>('waiting');
  const tracking = useRef<LetterTracking | null>(null);
  const verifiedADisplay = useRef<AHold | null>(null);
  const [aFeedback, setAFeedback] = useState<LetterFeedback>(
    initialLetter === 'A' ? 'show-hands' : 'missing',
  );
  const aDiagnostics = useRef<ADiagnostics | null>(null);
  const [state, setState] = useState<CameraState>('idle');
  const [previewing, setPreviewing] = useState(false);
  const [frameState, setFrameState] = useState<FrameState>('waiting');
  const [error, setError] = useState('');
  const [recognition] = useState(createFreeRecognition);
  const [guess, setGuess] = useState('');
  const lastGuess = useRef('');
  const recognizing = mode === 'recognition';

  const publishGuess = useCallback((text: string) => {
    if (lastGuess.current === text) return;
    lastGuess.current = text;
    setGuess(text);
  }, []);

  const resetA = useCallback(() => {
    generation.current++;
    tracking.current = null;
    verifiedADisplay.current = null;
    const resetMessage = practiceLetter.current === 'A' ? 'show-hands' : 'missing';
    lastAFMessage.current = resetMessage;
    metrics.clearFeedback();
    setAFeedback(resetMessage);
    aDiagnostics.current = null;
  }, [metrics]);

  function selectAlphabetTask(letter: PracticeLetter | null) {
    practiceLetter.current = letter;
    latest.current = null;
    resetA();
    publishFrameState('waiting');
    const canvas = overlayRef.current;
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
  }

  const publishFrameState = useCallback((value: FrameState) => {
    if (lastFrameState.current === value) return;
    lastFrameState.current = value;
    setFrameState(value);
  }, []);

  const stop = useCallback(() => {
    const session = active.current;
    active.current = null;
    latest.current = null;
    if (session?.frame !== undefined) cancelAnimationFrame(session.frame);
    session?.stream?.getTracks().forEach((track) => track.stop());
    if (videoRef.current) videoRef.current.srcObject = null;
    const canvas = overlayRef.current;
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    setState('idle');
    setPreviewing(false);
    publishFrameState('waiting');
    setError('');
    resetA();
    recognition.reset();
    publishGuess('');
  }, [publishFrameState, publishGuess, recognition, resetA]);

  useEffect(() => {
    function leave() {
      stop();
      const opening = enginePromise.current;
      enginePromise.current = null;
      void opening?.then(
        (engine) => engine.close(),
        () => {},
      );
    }
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      leave();
    };
  }, [stop]);

  const getADiagnostics = useCallback(() => aDiagnostics.current, []);

  async function start() {
    const video = videoRef.current;
    const overlay = overlayRef.current;
    if (active.current || !video || (!recognizing && !overlay)) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setState('error');
      setError('Kamera bu adreste kullanılamıyor. Sayfayı HTTPS veya localhost üzerinden açın.');
      return;
    }

    const session: Session = {};
    metrics.reset(performance.now());
    active.current = session;
    setError('');
    setState('permission');
    const opening = enginePromise.current ?? openHandEngine(recognizing);
    enginePromise.current = opening;
    // The model and the permission prompt run concurrently. A rejected load can be retried.
    void opening.catch(() => {
      if (enginePromise.current === opening) enginePromise.current = null;
    });

    function fail(message: string) {
      if (active.current !== session) return;
      stop();
      setError(message);
      setState('error');
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      if (active.current !== session) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      session.stream = stream;
      stream.getVideoTracks().forEach((track) => {
        track.addEventListener('ended', () => fail('Kamera bağlantısı kesildi. Yeniden deneyin.'), {
          once: true,
        });
      });
      setState('preview');
      video.srcObject = stream;
      await withStartupDeadline(
        () => video.play(),
        8000,
        'Kameradan zamanında görüntü alınamadı. Kamerayı kullanan diğer uygulamaları kapatıp yeniden deneyin.',
      );
      if (active.current !== session) return;
      metrics.markCameraFrame(performance.now());
      setPreviewing(true);
      setState('loading');
      const engine = await opening.catch((error: unknown) => {
        if (error instanceof StartupDeadlineError) throw error;
        throw new StartupDeadlineError(
          'El takibi modeli yüklenemedi. Bağlantıyı kontrol edip yeniden deneyin.',
          { cause: error },
        );
      });
      if (active.current !== session) return;
      metrics.setEngine(engine.mode, engine.fallbackReason);

      // Sample brightness in memory. Only the live preview and landmark overlay are shown.
      const sample = document.createElement('canvas');
      sample.width = 32;
      sample.height = 24;
      const sampler = sample.getContext('2d', { willReadFrequently: true });
      const context = overlay?.getContext('2d');
      if (!sampler || (!recognizing && !context)) throw new Error('Canvas unavailable');
      let lastVideoTime = -1;
      let lastFrame = -Infinity;
      let lastMissingReport = -Infinity;
      let processing = false;

      function drawHand(hand: NormalizedLandmark[], color = '#7ef0cf') {
        if (!overlay || !context) return;
        const { width, height } = overlay;
        context.strokeStyle = context.fillStyle = color;
        context.lineWidth = 3;
        context.beginPath();
        for (const [from, to] of connections) {
          const a = hand[from];
          const b = hand[to];
          if (!a || !b) continue;
          context.moveTo(a.x * width, a.y * height);
          context.lineTo(b.x * width, b.y * height);
        }
        context.stroke();
        context.beginPath();
        hand.forEach(({ x, y }) => {
          context.moveTo(x * width + 3, y * height);
          context.arc(x * width, y * height, 3, 0, 2 * Math.PI);
        });
        context.fill();
      }

      function updatePractice(
        letter: PracticeLetter,
        landmarks: NormalizedLandmark[][] | null,
        now: number,
      ) {
        const detections =
          landmarks?.map((points) => ({
            points,
            reliable: letter !== 'A' || isHandInFrame(points),
          })) ?? null;
        const result = updateLetter(
          letter,
          detections,
          video!.videoWidth / video!.videoHeight,
          now,
          tracking.current ?? createLetterTracking(letter),
        );
        tracking.current = result.state;
        let feedback = result.feedback;
        if (letter === 'A' && result.aDiagnostics) {
          const display = stabilizeAPracticeFeedback(
            result.state.a,
            result.aDiagnostics,
            now,
            verifiedADisplay.current,
          );
          verifiedADisplay.current = display.verified;
          feedback = display.feedback;
        }
        if (lastAFMessage.current !== feedback) {
          metrics.queueFeedback(now);
          lastAFMessage.current = feedback;
          setAFeedback(feedback);
        }
        if (import.meta.hot) aDiagnostics.current = result.aDiagnostics ?? null;
        landmarks?.forEach((points, index) => {
          drawHand(points, result.colors[index]);
        });
      }

      function clearOverlay() {
        if (!overlay || !context) return;
        if (overlay.width !== video!.videoWidth || overlay.height !== video!.videoHeight) {
          overlay.width = video!.videoWidth;
          overlay.height = video!.videoHeight;
        }
        context.clearRect(0, 0, overlay.width, overlay.height);
      }

      function updateRecognition(landmarks: NormalizedLandmark[][] | null, now: number) {
        const detections = landmarks?.map((points) => ({ points, reliable: true })) ?? null;
        publishGuess(recognition.update(detections, video!.videoWidth / video!.videoHeight, now));
        publishFrameState(landmarks ? (landmarks.length ? 'ready' : 'no-hand') : 'poor');
      }

      async function processNewest(now: number) {
        processing = true;
        const frameGeneration = generation.current;
        const letter = practiceLetter.current;
        try {
          sampler!.drawImage(video!, 0, 0, sample.width, sample.height);
          const pixels = sampler!.getImageData(0, 0, sample.width, sample.height).data;
          let luma = 0;
          for (let i = 0; i < pixels.length; i += 4) {
            luma += 0.2126 * pixels[i]! + 0.7152 * pixels[i + 1]! + 0.0722 * pixels[i + 2]!;
          }
          if (luma / (sample.width * sample.height) < 30) {
            latest.current = null;
            clearOverlay();
            if (recognizing) updateRecognition(null, now);
            else if (letter) updatePractice(letter, null, now);
            else publishFrameState('poor');
            return;
          }

          const result = await engine.detect(video!, now);
          if (active.current !== session || frameGeneration !== generation.current) return;
          metrics.markModel(result.elapsed, result.landmarks.length, performance.now());
          if (performance.now() - now > MAX_FRAME_GAP_MS) {
            if (recognizing) {
              clearOverlay();
              updateRecognition(null, now);
            } else if (letter === 'A') {
              clearOverlay();
              updatePractice(letter, null, performance.now());
            }
            return;
          }
          clearOverlay();
          latest.current = null;
          if (recognizing) {
            result.landmarks.forEach((points, index) =>
              drawHand(points, index === 0 ? '#7ef0cf' : '#ffc480'),
            );
            updateRecognition(result.landmarks, now);
            return;
          }
          if (letter) {
            updatePractice(letter, result.landmarks, now);
            return;
          }

          const hand = result.landmarks[0];
          if (!hand) {
            publishFrameState('no-hand');
            return;
          }
          const points = result.worldLandmarks[0];
          const pose = points && describePose(points);
          if (result.landmarks.length !== 1 || !isHandInFrame(hand) || !pose) {
            publishFrameState('poor');
            return;
          }
          drawHand(hand);
          latest.current = { pose, time: performance.now() };
          publishFrameState('ready');
        } catch {
          if (active.current !== session) return;
          if (enginePromise.current === opening) {
            enginePromise.current = null;
            engine.close();
          }
          fail('El takibi kesildi. Kamerayı yeniden başlatmayı deneyin.');
        } finally {
          processing = false;
        }
      }

      setState('running');
      function tick(now: number) {
        if (active.current !== session) return;
        // While inference is busy, keep no bitmap or frame queue. The next
        // available iteration snapshots the current video frame.
        if (
          !processing &&
          !engine.busy &&
          video!.readyState >= 2 &&
          video!.currentTime !== lastVideoTime &&
          now - lastFrame >= 90
        ) {
          lastFrame = now;
          lastVideoTime = video!.currentTime;
          void processNewest(now);
        } else if (
          (recognizing || practiceLetter.current) &&
          now - lastFrame > MAX_FRAME_GAP_MS &&
          now - lastMissingReport >= 90
        ) {
          lastMissingReport = now;
          clearOverlay();
          if (recognizing) updateRecognition(null, now);
          else if (practiceLetter.current) updatePractice(practiceLetter.current, null, now);
        }
        session.frame = requestAnimationFrame(tick);
      }
      session.frame = requestAnimationFrame(tick);
    } catch (startError) {
      fail(cameraError(startError));
    }
  }

  function getPose() {
    const sample = latest.current;
    return sample && performance.now() - sample.time < 500 ? sample.pose : null;
  }

  return {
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
    guess,
  };
}
