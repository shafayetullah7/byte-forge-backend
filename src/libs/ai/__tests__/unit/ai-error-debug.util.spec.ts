import { AiGenerationError } from '../../ai.errors';
import { formatAiErrorForLog } from '../../ai-error-debug.util';

describe('AI diagnostic safety', () => {
  it('does not include provider messages, payloads or nested causes', () => {
    const secret = 'fixture-secret-value';
    const cause = Object.assign(new Error(secret), {
      status: 429,
      errorDetails: { apiKey: secret },
    });
    expect(formatAiErrorForLog(cause)).toEqual({
      name: 'ProviderError',
      status: 429,
    });
    expect(
      formatAiErrorForLog(new AiGenerationError(secret, cause, 'RATE_LIMITED')),
    ).toEqual({ name: 'AiGenerationError', code: 'RATE_LIMITED' });
    expect(formatAiErrorForLog(secret)).toEqual({ name: 'UnknownError' });
  });
});
