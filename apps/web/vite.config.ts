import { fileURLToPath, URL } from 'node:url';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import react from '@vitejs/plugin-react-swc';
import { defineConfig } from 'vite';

const require = createRequire(import.meta.url);
const mediaPipeWasm = join(dirname(require.resolve('@mediapipe/tasks-vision')), 'wasm');

export default defineConfig({
  plugins: [react()],
  envDir: fileURLToPath(new URL('../../', import.meta.url)),
  resolve: { alias: { '@mediapipe-wasm': mediaPipeWasm } },
  optimizeDeps: {
    // These imports must reach Vite's asset loader as URLs, not be pre-bundled as JS modules.
    exclude: [
      '@mediapipe-wasm/vision_wasm_internal.js?url',
      '@mediapipe-wasm/vision_wasm_nosimd_internal.js?url',
    ],
  },
  // The MediaPipe WASM loader uses importScripts, which requires a classic worker.
  worker: { rollupOptions: { output: { inlineDynamicImports: true } } },
});
