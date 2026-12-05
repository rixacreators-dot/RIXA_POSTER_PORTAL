import { ProviderError } from "./types";

/** Retry transient provider failures with exponential backoff + jitter. */
export async function withRetry<T>(fn: (attempt: number) => Promise<T>, opts: { attempts?: number; baseMs?: number; onRetry?: (err: unknown, attempt: number) => void } = {}): Promise<T> {
  const attempts = opts.attempts ?? 3;
  const base = opts.baseMs ?? 800;
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastError = err;
      const retryable = err instanceof ProviderError ? err.retryable : true;
      if (!retryable || attempt === attempts) break;
      opts.onRetry?.(err, attempt);
      const delay = base * 2 ** (attempt - 1) + Math.random() * 300;
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastError;
}

export function isRetryableStatus(status: number) {
  return status === 408 || status === 409 || status === 429 || status >= 500;
}
