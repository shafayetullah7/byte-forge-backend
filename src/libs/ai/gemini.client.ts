import { GoogleGenAI, type Schema } from '@google/genai';
import { AiDisabledError, AiGenerationError } from './ai.errors';

const DEFAULT_TIMEOUT_MS = 120_000;
const DEFAULT_MAX_OUTPUT_TOKENS = 8192;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isGeminiRateLimitError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const status = (error as { status?: number }).status;
  if (status === 429) return true;
  const message = errorMessage(error);
  return /429|resource exhausted|rate limit/i.test(message);
}

function isGeminiOverloadError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const status = (error as { status?: number }).status;
  if (status === 503) return true;
  const message = errorMessage(error);
  return /503|service unavailable|high demand|overloaded|unavailable/i.test(
    message,
  );
}

function isGeminiTimeoutError(error: unknown): boolean {
  const message = errorMessage(error);
  const name = error instanceof Error ? error.name : '';
  return (
    name === 'AbortError' ||
    name === 'TimeoutError' ||
    /aborted|timeout|timed out|deadline exceeded/i.test(message)
  );
}

export type GeminiClientConfig = {
  apiKey: string;
  model: string;
  timeoutMs?: number;
  maxOutputTokens?: number;
};

export type GeminiGenerateJsonParams = {
  systemInstruction: string;
  userText: string;
  imageUrl?: string;
  responseSchema: Schema;
};

export class GeminiClient {
  private readonly timeoutMs: number;
  private readonly maxImageBytes: number;
  private readonly maxOutputTokens: number;
  private readonly sdkFetch?: typeof fetch;

  constructor(
    private readonly apiKey: string,
    private readonly modelName: string,
    options?: {
      timeoutMs?: number;
      maxImageBytes?: number;
      maxOutputTokens?: number;
      sdkFetch?: typeof fetch;
    },
  ) {
    this.timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxImageBytes = options?.maxImageBytes ?? 5 * 1024 * 1024;
    this.maxOutputTokens =
      options?.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS;
    this.sdkFetch = options?.sdkFetch;
  }

  async generateJson<T>(params: GeminiGenerateJsonParams): Promise<T> {
    const genAI = new GoogleGenAI({
      apiKey: this.apiKey,
      vertexai: false,
      httpOptions: {
        apiVersion: 'v1beta',
        retryOptions: { attempts: 1 },
        ...(this.sdkFetch ? { fetch: this.sdkFetch } : {}),
      },
    });

    const userParts: Array<
      { text: string } | { inlineData: { mimeType: string; data: string } }
    > = [{ text: params.userText }];

    if (params.imageUrl) {
      const inlineData = await this.fetchImageAsInlineData(params.imageUrl);
      userParts.push({ inlineData });
    }

    try {
      const result = await genAI.models.generateContent({
        model: this.modelName,
        contents: [{ role: 'user', parts: userParts }],
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: params.responseSchema,
          maxOutputTokens: this.maxOutputTokens,
          abortSignal: AbortSignal.timeout(this.timeoutMs),
          automaticContinuation: false,
        },
      });

      // The legacy text() helper rejected blocked prompts and candidates.
      // Keep their existing REQUEST_FAILED classification, rather than
      // silently treating a safety-blocked result as an empty response.
      const finishReason = result.candidates?.[0]?.finishReason;
      if (
        (!result.candidates?.length && result.promptFeedback?.blockReason) ||
        (finishReason &&
          ['SAFETY', 'RECITATION', 'LANGUAGE'].includes(finishReason))
      ) {
        throw new Error('Gemini blocked the generation');
      }
      const text = result.text;

      if (!text?.trim()) {
        throw new AiGenerationError(
          'Gemini returned an empty response',
          undefined,
          'EMPTY_RESPONSE',
        );
      }

      return JSON.parse(text) as T;
    } catch (error) {
      if (error instanceof AiGenerationError) {
        throw error;
      }
      if (error instanceof SyntaxError) {
        throw new AiGenerationError(
          'Gemini returned invalid JSON',
          error,
          'INVALID_JSON',
        );
      }
      if (isGeminiRateLimitError(error)) {
        throw new AiGenerationError(
          'Gemini rate limit exceeded',
          error,
          'RATE_LIMITED',
        );
      }
      if (isGeminiTimeoutError(error)) {
        throw new AiGenerationError(
          `Gemini request timed out after ${this.timeoutMs}ms`,
          error,
          'TIMEOUT',
        );
      }
      if (isGeminiOverloadError(error)) {
        throw new AiGenerationError(
          'Gemini model is temporarily overloaded',
          error,
          'MODEL_OVERLOADED',
        );
      }
      throw new AiGenerationError(
        'Gemini request failed',
        error,
        'REQUEST_FAILED',
      );
    }
  }

  private async fetchImageAsInlineData(
    imageUrl: string,
  ): Promise<{ mimeType: string; data: string }> {
    let response: Response;
    try {
      const url = new URL(imageUrl);
      if (
        url.protocol !== 'https:' ||
        url.hostname !== 'res.cloudinary.com' ||
        url.port ||
        url.username ||
        url.password
      ) {
        throw new Error('Image URL is outside the allowed media origin');
      }
      response = await fetch(url.href, {
        redirect: 'error',
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      throw new AiGenerationError(
        'Failed to fetch image for Gemini',
        error,
        'IMAGE_FETCH_FAILED',
      );
    }

    if (!response.ok) {
      throw new AiGenerationError(
        `Failed to fetch image for Gemini (${response.status})`,
        undefined,
        'IMAGE_FETCH_FAILED',
      );
    }

    const mimeType =
      response.headers.get('content-type')?.split(';')[0]?.trim() ??
      'image/jpeg';
    if (!mimeType.startsWith('image/')) {
      throw new AiGenerationError(
        'Image URL did not return an image content type',
        undefined,
        'IMAGE_FETCH_FAILED',
      );
    }

    const tooLarge = () =>
      new AiGenerationError(
        `Plant image exceeds ${this.maxImageBytes} bytes`,
        undefined,
        'IMAGE_TOO_LARGE',
      );
    if (Number(response.headers.get('content-length')) > this.maxImageBytes) {
      await response.body?.cancel().catch(() => undefined);
      throw tooLarge();
    }
    if (!response.body) {
      throw new AiGenerationError(
        'Image response has no body',
        undefined,
        'IMAGE_FETCH_FAILED',
      );
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > this.maxImageBytes) {
          await reader.cancel().catch(() => undefined);
          throw tooLarge();
        }
        chunks.push(value);
      }
    } catch (error) {
      if (error instanceof AiGenerationError) throw error;
      throw new AiGenerationError(
        'Failed to read image for Gemini',
        error,
        'IMAGE_FETCH_FAILED',
      );
    } finally {
      reader.releaseLock();
    }
    const buffer = Buffer.concat(chunks, size);

    return {
      mimeType,
      data: buffer.toString('base64'),
    };
  }
}

export type CreateGeminiClientInput = {
  plantAiEnabled: boolean;
  geminiApiKey?: string;
  geminiModel: string;
  maxImageBytes?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
};

export function createGeminiClient(
  input: CreateGeminiClientInput,
): GeminiClient {
  if (!input.plantAiEnabled || !input.geminiApiKey?.trim()) {
    throw new AiDisabledError();
  }

  return new GeminiClient(input.geminiApiKey.trim(), input.geminiModel, {
    maxImageBytes: input.maxImageBytes,
    maxOutputTokens: input.maxOutputTokens,
    timeoutMs: input.timeoutMs,
  });
}
