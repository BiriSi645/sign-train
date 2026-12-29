import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Script } from 'node:vm';
import { createServer } from 'vite';
import { expect, it } from 'vitest';

it('serves the classic worker and both MediaPipe WASM assets from Vite dev', async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), 'signtrain-vite-'));
  const server = await createServer({
    cacheDir,
    server: { host: '127.0.0.1', port: 0, ws: false, watch: null },
  });

  try {
    await server.listen();
    const base = server.resolvedUrls?.local[0];
    if (!base) throw new Error('Vite did not expose a local test URL');

    async function get(path: string) {
      const response = await fetch(new URL(path, base));
      expect(response.ok, path).toBe(true);
      return response;
    }

    const worker = await get('/src/practice/hand.worker.ts?worker_file&type=classic');
    const workerScript = await worker.text();
    expect(() => new Script(workerScript)).not.toThrow();

    const modelModule = await get('/src/practice/handModel.ts');
    const imports = await modelModule.text();
    for (const name of ['simdLoader', 'simdBinary', 'plainLoader', 'plainBinary']) {
      const path = imports.match(new RegExp(`import ${name} from "([^"]+)"`))?.[1];
      if (!path) throw new Error(`Missing Vite asset import: ${name}`);
      const wrapper = await get(path);
      const exportedUrl = (await wrapper.text()).match(/^export default "([^"]+)"/)?.[1];
      if (!exportedUrl) throw new Error(`Vite did not export an asset URL for ${name}`);
      const asset = await get(exportedUrl);

      if (name.endsWith('Loader')) {
        const script = await asset.text();
        expect(script).toContain('var ModuleFactory');
        expect(() => new Script(script)).not.toThrow();
      } else {
        expect(asset.headers.get('content-type')).toContain('application/wasm');
        expect(WebAssembly.validate(await asset.arrayBuffer())).toBe(true);
      }
    }
  } finally {
    await server.close();
    await rm(cacheDir, { recursive: true, force: true });
  }
}, 15000);
