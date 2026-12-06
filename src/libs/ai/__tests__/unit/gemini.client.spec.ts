import { Type } from '@google/genai';
import { AiDisabledError } from '../../ai.errors';
import { GeminiClient, createGeminiClient } from '../../gemini.client';

describe('createGeminiClient', () => {
  it('throws AiDisabledError when feature flag is off', () => {
    expect(() =>
      createGeminiClient({
        plantAiEnabled: false,
        geminiApiKey: 'test-key',
        geminiModel: 'gemini-3.6-flash',
      }),
    ).toThrow(AiDisabledError);
  });

  it('throws AiDisabledError when api key is missing', () => {
    expect(() =>
      createGeminiClient({
        plantAiEnabled: true,
        geminiModel: 'gemini-3.6-flash',
      }),
    ).toThrow(AiDisabledError);
  });
});

describe('GeminiClient image fetch', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('rejects URLs outside the configured media origin without fetching', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    const client = new GeminiClient('test-key', 'gemini-3.6-flash');

    await expect(
      client.generateJson({
        systemInstruction: 'test',
        userText: 'test',
        imageUrl: 'https://other.example/image.png',
        responseSchema: { type: Type.OBJECT, properties: {} },
      }),
    ).rejects.toMatchObject({ code: 'IMAGE_FETCH_FAILED' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('throws IMAGE_FETCH_FAILED when Cloudinary fetch fails', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 404,
      headers: { get: () => 'image/jpeg' },
    });

    const client = new GeminiClient('test-key', 'gemini-3.6-flash');

    await expect(
      client.generateJson({
        systemInstruction: 'test',
        userText: 'test',
        imageUrl: 'https://res.cloudinary.com/test/image/upload/missing.jpg',
        responseSchema: { type: Type.OBJECT, properties: {} },
      }),
    ).rejects.toMatchObject({
      code: 'IMAGE_FETCH_FAILED',
    });
  });

  it('throws IMAGE_TOO_LARGE when downloaded bytes exceed limit', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response(new Uint8Array(2048), {
        headers: { 'content-type': 'image/jpeg' },
      }),
    );

    const client = new GeminiClient('test-key', 'gemini-3.6-flash', {
      maxImageBytes: 1024,
    });

    await expect(
      client.generateJson({
        systemInstruction: 'test',
        userText: 'test',
        imageUrl: 'https://res.cloudinary.com/test/image/upload/large.jpg',
        responseSchema: { type: Type.OBJECT, properties: {} },
      }),
    ).rejects.toMatchObject({ code: 'IMAGE_TOO_LARGE' });
  });
});

describe('Gemini SDK HTTP contract (offline)', () => {
  const params = {
    systemInstruction: 'Respond in English and Bengali',
    userText: 'Draft a plant description',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        en: { type: Type.STRING },
        bn: { type: Type.STRING },
      },
      required: ['en', 'bn'],
    },
  };

  function response(text: string): Response {
    return Response.json({
      candidates: [
        { content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' },
      ],
    });
  }

  function setup(reply: typeof fetch) {
    const sdkFetch = jest
      .fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()
      .mockImplementation(reply);
    const client = new GeminiClient('offline-key', 'gemini-3.6-flash', {
      maxOutputTokens: 4096,
      timeoutMs: 1000,
      sdkFetch,
    });
    return { client, sdkFetch };
  }

  it('sends the configured model, bilingual schema, prompt and token cap', async () => {
    const { client, sdkFetch } = setup(() =>
      Promise.resolve(response('{"en":"Plant","bn":"গাছ"}')),
    );
    await expect(client.generateJson(params)).resolves.toEqual({
      en: 'Plant',
      bn: 'গাছ',
    });
    expect(sdkFetch).toHaveBeenCalledTimes(1);
    const [input, init] = sdkFetch.mock.calls[0];
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url;
    expect(url).toContain('/v1beta/models/gemini-3.6-flash:generateContent');
    const raw =
      init?.body ?? (input instanceof Request ? await input.text() : undefined);
    expect(typeof raw).toBe('string');
    if (typeof raw !== 'string') throw new Error('Expected a JSON request');
    const body: unknown = JSON.parse(raw);
    expect(body).toMatchObject({
      contents: [{ role: 'user', parts: [{ text: params.userText }] }],
      systemInstruction: { parts: [{ text: params.systemInstruction }] },
      generationConfig: {
        responseMimeType: 'application/json',
        maxOutputTokens: 4096,
        responseSchema: params.responseSchema,
      },
    });
  });

  it.each([
    [429, 'RESOURCE_EXHAUSTED', 'RATE_LIMITED'],
    [503, 'UNAVAILABLE', 'MODEL_OVERLOADED'],
    [400, 'INVALID_ARGUMENT', 'REQUEST_FAILED'],
  ])(
    'maps HTTP %i without extra SDK retries',
    async (status, apiStatus, code) => {
      const { client, sdkFetch } = setup(() =>
        Promise.resolve(
          Response.json(
            { error: { code: status, status: apiStatus, message: apiStatus } },
            { status },
          ),
        ),
      );
      await expect(client.generateJson(params)).rejects.toMatchObject({ code });
      expect(sdkFetch).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    ['', 'EMPTY_RESPONSE'],
    ['not json', 'INVALID_JSON'],
  ])('maps malformed or empty response text', async (text, code) => {
    const { client } = setup(() => Promise.resolve(response(text)));
    await expect(client.generateJson(params)).rejects.toMatchObject({ code });
  });

  it('maps blocked prompts without leaking response contents', async () => {
    const { client } = setup(() =>
      Promise.resolve(
        Response.json({ promptFeedback: { blockReason: 'SAFETY' } }),
      ),
    );
    await expect(client.generateJson(params)).rejects.toMatchObject({
      code: 'REQUEST_FAILED',
    });
  });
  it('preserves image MIME and base64 bytes in the generation request', async () => {
    const image = Buffer.from([1, 2, 3, 4]);
    const imageFetch = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(
        new Response(image, { headers: { 'content-type': 'image/png' } }),
      );
    try {
      const { client, sdkFetch } = setup(() =>
        Promise.resolve(response('{"en":"Plant","bn":"গাছ"}')),
      );
      await client.generateJson({
        ...params,
        imageUrl: 'https://res.cloudinary.com/test/image/upload/plant.png',
      });
      expect(imageFetch).toHaveBeenCalledTimes(1);
      expect(imageFetch).toHaveBeenCalledWith(
        'https://res.cloudinary.com/test/image/upload/plant.png',
        expect.objectContaining({ redirect: 'error' }),
      );
      expect(sdkFetch).toHaveBeenCalledTimes(1);
      const [input, init] = sdkFetch.mock.calls[0];
      const raw =
        init?.body ??
        (input instanceof Request ? await input.text() : undefined);
      if (typeof raw !== 'string') throw new Error('Expected a JSON request');
      const body: unknown = JSON.parse(raw);
      expect(body).toMatchObject({
        contents: [
          {
            role: 'user',
            parts: [
              { text: params.userText },
              {
                inlineData: {
                  mimeType: 'image/png',
                  data: image.toString('base64'),
                },
              },
            ],
          },
        ],
      });
    } finally {
      imageFetch.mockRestore();
    }
  });

  it('maps transport timeout errors without additional attempts', async () => {
    const { client, sdkFetch } = setup(() =>
      Promise.reject(new DOMException('Request timed out', 'TimeoutError')),
    );
    await expect(client.generateJson(params)).rejects.toMatchObject({
      code: 'TIMEOUT',
    });
    expect(sdkFetch).toHaveBeenCalledTimes(1);
  });
});
