import simdLoader from '@mediapipe-wasm/vision_wasm_internal.js?url';
import simdBinary from '@mediapipe-wasm/vision_wasm_internal.wasm?url';
import plainLoader from '@mediapipe-wasm/vision_wasm_nosimd_internal.js?url';
import plainBinary from '@mediapipe-wasm/vision_wasm_nosimd_internal.wasm?url';

const defaultModelUrl =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

async function getModel(signal?: AbortSignal) {
  const response = await fetch(import.meta.env.VITE_HAND_MODEL_URL || defaultModelUrl, {
    signal: signal ?? null,
  });
  if (!response.ok) throw new Error(`Hand model download failed (HTTP ${response.status})`);
  return new Uint8Array(await response.arrayBuffer());
}

export async function createHandDetector(signal?: AbortSignal) {
  const [{ FilesetResolver, HandLandmarker }, modelAssetBuffer] = await Promise.all([
    import('@mediapipe/tasks-vision'),
    getModel(signal),
  ]);
  const simd = await FilesetResolver.isSimdSupported();
  signal?.throwIfAborted();
  return HandLandmarker.createFromOptions(
    {
      wasmLoaderPath: new URL(simd ? simdLoader : plainLoader, self.location.href).href,
      wasmBinaryPath: new URL(simd ? simdBinary : plainBinary, self.location.href).href,
    },
    {
      baseOptions: { modelAssetBuffer, delegate: 'CPU' },
      runningMode: 'VIDEO',
      numHands: 2,
    },
  );
}
