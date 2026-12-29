export class StartupDeadlineError extends Error {}

export async function withStartupDeadline<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  message: string,
  disposeLate?: (value: T) => void,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new StartupDeadlineError(message));
      controller.abort();
    }, timeoutMs);
  });

  try {
    const task = Promise.resolve().then(() => operation(controller.signal));
    void task
      .then(
        (value) => {
          if (controller.signal.aborted) disposeLate?.(value);
        },
        () => {},
      )
      .catch(() => {});
    return await Promise.race([task, deadline]);
  } finally {
    clearTimeout(timer);
  }
}
