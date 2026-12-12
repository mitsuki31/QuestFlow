import { DISCORD_DOMAINS } from '../constants';

export * from './quest';
export * from './logger';

export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export interface WithRetryOptions {
  maxAttempts?: number;
  baseDelay?: number;
  /** Called before each retry (except first attempt). */
  onRetry?: (attempt: number, error: Error) => void;
}

/**
 * Retries a function until it returns a non-nullish value or max attempts reached.
 * @param fn - Function returning `T | null | undefined`
 * @param options - Retry configuration
 * @returns The non-nullish result
 * @throws Last error if all attempts exhausted
 */
export async function withRetry<T>(
  fn: () => T | null | undefined,
  options: WithRetryOptions = {},
): Promise<T> {
  const { maxAttempts = 3, baseDelay = 500, onRetry } = options;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new RangeError(`[QuestFlow] maxAttempts must be a positive integer (got ${maxAttempts})`);
  }

  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const result = fn();
    if (result != null) return result;

    lastError = new Error(`[QuestFlow] Function returned null/undefined (attempt ${attempt}/${maxAttempts})`);

    if (attempt < maxAttempts) {
      onRetry?.(attempt, lastError);
      await sleep(baseDelay * Math.pow(2, attempt - 1));
    }
  }

  throw lastError ?? new Error("[QuestFlow] Retry failed without producing a result");
}

export function isDiscordPageUrl(url: string | undefined): boolean {
  if (!url) return false;

  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:"
      && (DISCORD_DOMAINS as readonly string[]).includes(parsed.hostname)
    );
  } catch {
    return false;
  }
}
