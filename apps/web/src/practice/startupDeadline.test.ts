import { afterEach, describe, expect, it, vi } from 'vitest';
import { openHandEngine } from './handEngine';
import { StartupDeadlineError, withStartupDeadline } from './startupDeadline';
import { createHandDetector } from './handModel';

vi.mock('./handModel', () => ({ createHandDetector: vi.fn() }));

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe('Kamera ve model başlatma süresi', () => {
  it('görüntü bekleyişi sonuçlanmazsa belirli sürede hata verir', async () => {
    vi.useFakeTimers();
    const task = withStartupDeadline(() => new Promise<void>(() => {}), 8000, 'Görüntü yok');
    const result = expect(task).rejects.toThrow('Görüntü yok');
    await vi.advanceTimersByTimeAsync(8000);
    await result;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ana iş parçacığındaki uyumluluk modelinin süresiz yüklenmesini önler', async () => {
    vi.useFakeTimers();
    vi.mocked(createHandDetector).mockImplementation(() => new Promise(() => {}));
    const task = openHandEngine();
    const result = expect(task).rejects.toBeInstanceOf(StartupDeadlineError);
    await vi.advanceTimersByTimeAsync(12000);
    await result;
    expect(vi.mocked(createHandDetector).mock.calls[0]?.[0]?.aborted).toBe(true);
  });

  it('süreden sonra hazır olan modeli kapatır', async () => {
    vi.useFakeTimers();
    const close = vi.fn();
    let finish!: (value: { close: () => void }) => void;
    const task = withStartupDeadline(
      () =>
        new Promise<{ close: () => void }>((resolve) => {
          finish = resolve;
        }),
      50,
      'Model zaman aşımı',
      (value: { close: () => void }) => value.close(),
    );
    const result = expect(task).rejects.toThrow('Model zaman aşımı');
    await vi.advanceTimersByTimeAsync(50);
    await result;
    finish({ close });
    await Promise.resolve();
    await Promise.resolve();
    expect(close).toHaveBeenCalledOnce();
  });

  it('hazır olan modelin süre dolunca iptal edilmesini engeller', async () => {
    vi.useFakeTimers();
    const dispose = vi.fn();
    const value = await withStartupDeadline(async (signal) => signal, 50, 'Hata', dispose);
    await vi.advanceTimersByTimeAsync(50);
    expect(value.aborted).toBe(false);
    expect(dispose).not.toHaveBeenCalled();
  });
});
