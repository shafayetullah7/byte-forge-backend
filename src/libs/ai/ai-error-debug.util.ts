import { AiGenerationError } from './ai.errors';

/** Allowlisted diagnostics only; provider messages and payloads may contain secrets. */
export function formatAiErrorForLog(error: unknown): Record<string, unknown> {
  if (error instanceof AiGenerationError) {
    return { name: 'AiGenerationError', code: error.code };
  }

  if (error instanceof Error) {
    const status = (error as Error & { status?: unknown }).status;
    return {
      name: 'ProviderError',
      ...(typeof status === 'number' && Number.isInteger(status)
        ? { status }
        : {}),
    };
  }

  return { name: 'UnknownError' };
}
