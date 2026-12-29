// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi, type Mock } from 'vitest';
import { openHandEngine, type Result } from './handEngine';
import * as letterTracking from './letterTracking';
import PracticePage from './PracticePage';
import type { PracticeLetter } from './alphabet';

vi.mock('./handEngine', () => ({ openHandEngine: vi.fn() }));

let container: HTMLDivElement;
let root: Root;
let frames: Map<number, FrameRequestCallback>;
let frameId: number;
let cameraRequest: ReturnType<typeof vi.fn>;
let stopTrack: ReturnType<typeof vi.fn>;
let closeWorker: Mock<() => void>;
let stream: MediaStream;
const emptyResult: Result = { landmarks: [], worldLandmarks: [], elapsed: 10 };

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  frames = new Map();
  frameId = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(++frameId, callback);
    return frameId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  stopTrack = vi.fn();
  closeWorker = vi.fn();
  const track = { stop: stopTrack, addEventListener: vi.fn() };
  stream = { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream;
  cameraRequest = vi.fn().mockResolvedValue(stream);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: cameraRequest } });
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    clearRect: vi.fn(),
    drawImage: vi.fn(),
    getImageData: () => ({ data: new Uint8ClampedArray(32 * 24 * 4).fill(255) }),
  } as unknown as CanvasRenderingContext2D);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  window.history.replaceState(null, '', '/');
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.mocked(openHandEngine).mockReset();
});

async function render(letter: PracticeLetter) {
  await act(async () => root.render(<PracticePage initialLetter={letter} />));
}

function button(label: string) {
  const control = Array.from(container.querySelectorAll('button')).find(
    (element) => element.textContent === label,
  );
  if (!control) throw new Error(`Button not found: ${label}`);
  return control;
}

async function click(label: string) {
  await act(async () => button(label).click());
}

async function frame(time: number) {
  const next = frames.entries().next().value;
  if (!next) throw new Error('Missing video frame callback');
  frames.delete(next[0]);
  await act(async () => next[1](time));
}

it('I → İ → J geçişlerinde akışı korur, eski kareyi atar ve çıkışta akışı kapatır', async () => {
  let resolveOldFrame!: (result: Result) => void;
  const oldFrame = new Promise<Result>((resolve) => {
    resolveOldFrame = resolve;
  });
  const detect = vi.fn().mockReturnValueOnce(oldFrame).mockResolvedValue(emptyResult);
  vi.mocked(openHandEngine).mockResolvedValue({
    mode: 'worker',
    busy: false,
    detect,
    close: closeWorker,
  });
  const update = vi.spyOn(letterTracking, 'updateLetter');

  await render('I');
  const video = container.querySelector('video')!;
  Object.defineProperties(video, {
    readyState: { value: 4 },
    videoWidth: { value: 640 },
    videoHeight: { value: 480 },
  });
  expect(container.querySelector('h1')?.textContent).toContain('Noktasız I');
  await click('Kamerayı başlat');
  expect(video.srcObject).toBe(stream);
  expect(container.textContent).toContain('Kamera açık.');
  await frame(performance.now());
  expect(detect).toHaveBeenCalledTimes(1);

  await click('Sonraki harf');
  expect(window.location.pathname).toBe('/pratik/i-noktali/kamera');
  expect(container.querySelector('h1')?.textContent).toContain('Noktalı İ');
  await click('Sonraki harf');
  expect(container.querySelector('h1')?.textContent).toContain('J harfi');
  await act(async () => resolveOldFrame(emptyResult));
  expect(update).not.toHaveBeenCalled();
  video.currentTime = 1;
  await frame(performance.now() + 100);
  expect(update).toHaveBeenCalledOnce();
  expect(update.mock.calls[0]?.[0]).toBe('J');
  expect(cameraRequest).toHaveBeenCalledOnce();
  expect(openHandEngine).toHaveBeenCalledOnce();
  expect(container.querySelector('video')).toBe(video);
  expect(video.srcObject).toBe(stream);
  expect(stopTrack).not.toHaveBeenCalled();
  expect(closeWorker).not.toHaveBeenCalled();

  await act(async () => window.dispatchEvent(new Event('pagehide')));
  expect(stopTrack).toHaveBeenCalledOnce();
  expect(closeWorker).toHaveBeenCalledOnce();
  expect(video.srcObject).toBeNull();
  expect(frames.size).toBe(0);
});

it('kamera kapalıyken harf değişimini destekler ve alfabe sınırlarını devre dışı bırakır', async () => {
  await render('A');
  expect(button('Önceki harf').disabled).toBe(true);
  await click('Sonraki harf');
  expect(container.querySelector('h1')?.textContent).toContain('B harfi');
  await click('Önceki harf');
  expect(button('Önceki harf').disabled).toBe(true);
  for (let i = 0; i < 28; i++) await click('Sonraki harf');
  expect(container.querySelector('h1')?.textContent).toContain('Z harfi');
  expect(button('Sonraki harf').disabled).toBe(true);
  expect(button('Kamerayı başlat').disabled).toBe(false);
  expect(cameraRequest).not.toHaveBeenCalled();
  expect(openHandEngine).not.toHaveBeenCalled();
});

it('Durdur düğmesi akışı kapatır', async () => {
  vi.mocked(openHandEngine).mockResolvedValue({
    mode: 'worker',
    busy: false,
    detect: vi.fn(),
    close: closeWorker,
  });
  await render('A');
  await click('Kamerayı başlat');
  await click('Kamerayı durdur');
  expect(stopTrack).toHaveBeenCalledOnce();
  expect(container.querySelector('video')?.srcObject).toBeNull();
  expect(button('Kamerayı başlat').disabled).toBe(false);
});
