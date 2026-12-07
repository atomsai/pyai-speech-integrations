import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { generateSpeech, transcribe } from 'ai';
import { APICallError, LoadAPIKeyError, NoSuchModelError } from '@ai-sdk/provider';
import { createPyAI, pyai, DEFAULT_PYAI_BASE_URL } from '../dist/esm/index.js';

const require = createRequire(import.meta.url);

test('provider exposes v4 speech and transcription models and rejects unsupported model types', () => {
  const provider = createPyAI({ apiKey: 'pyai_test_fixture' });
  assert.equal(provider.specificationVersion, 'v4');
  assert.equal(provider.speech('pyai-speak').specificationVersion, 'v4');
  assert.equal(provider.speechModel('pyai-speak').provider, 'pyai.speech');
  assert.equal(provider.transcription('pyai-hear').specificationVersion, 'v4');
  assert.equal(provider.transcriptionModel('pyai-hear').provider, 'pyai.transcription');
  assert.equal(DEFAULT_PYAI_BASE_URL, 'https://api.pyai.com/v1');

  assert.throws(() => provider.languageModel('any'), NoSuchModelError);
  assert.throws(() => provider.embeddingModel('any'), NoSuchModelError);
  assert.throws(() => provider.imageModel('any'), NoSuchModelError);
  assert.ok(pyai.speech('pyai-speak'));
});

test('dual CJS export resolves createPyAI and pyai cleanly', () => {
  const cjs = require('../dist/cjs/index.js');
  assert.equal(typeof cjs.createPyAI, 'function');
  assert.equal(cjs.pyai.specificationVersion, 'v4');
  const p = cjs.createPyAI({ apiKey: 'pyai_test_cjs' });
  assert.equal(p.speech().modelId, 'pyai-speak');
  assert.equal(p.transcription().modelId, 'pyai-hear');
});

test('generateSpeech sends exact POST /v1/audio/speech payload, providerOptions, headers, and returns audio bytes', async () => {
  const seen = [];
  const sampleWav = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00]);
  const provider = createPyAI({
    apiKey: 'pyai_test_secret',
    baseURL: 'https://api.pyai.com/v1/',
    headers: { 'X-App': 'sdk-test' },
    fetch: async (url, init) => {
      seen.push({
        url: String(url),
        method: init?.method,
        headers: new Headers(init?.headers),
        body: JSON.parse(String(init?.body)),
      });
      return new Response(sampleWav, {
        status: 200,
        headers: {
          'content-type': 'audio/mpeg',
          'x-request-id': 'req_speak_123',
        },
      });
    },
  });

  const result = await generateSpeech({
    model: provider.speech('pyai-speak', { sampleRate: 24000 }),
    text: 'Your appointment is confirmed for tomorrow.',
    voice: 'stock_emma_en_gb',
    outputFormat: 'mp3',
    headers: { 'X-Call-Trace': 'trace-1' },
    providerOptions: {
      pyai: {
        emotion: 'happy',
        speechSessionId: 'sess_42',
      },
    },
    maxRetries: 0,
  });

  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, 'https://api.pyai.com/v1/audio/speech');
  assert.equal(seen[0].method, 'POST');
  assert.equal(seen[0].headers.get('authorization'), 'Bearer pyai_test_secret');
  assert.equal(seen[0].headers.get('x-app'), 'sdk-test');
  assert.equal(seen[0].headers.get('x-call-trace'), 'trace-1');
  assert.deepEqual(seen[0].body, {
    model: 'pyai-speak',
    input: 'Your appointment is confirmed for tomorrow.',
    voice: 'stock_emma_en_gb',
    response_format: 'mp3',
    sample_rate: 24000,
    emotion: 'happy',
    stream: false,
    speech_session_id: 'sess_42',
  });
  assert.deepEqual(result.audio.uint8Array, sampleWav);
  assert.deepEqual(result.warnings, []);
  assert.equal(result.providerMetadata?.pyai?.requestId, 'req_speak_123');
});

test('generateSpeech emits warnings for unsupported options and omits speed from request body', async () => {
  let sentBody;
  const provider = createPyAI({
    apiKey: 'pyai_test_secret',
    fetch: async (_url, init) => {
      sentBody = JSON.parse(String(init?.body));
      return new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: { 'content-type': 'audio/wav' },
      });
    },
  });

  const result = await generateSpeech({
    model: provider.speech('pyai-speak'),
    text: 'Hello.',
    speed: 1.25,
    instructions: 'Speak slowly',
    language: 'en',
    outputFormat: 'invalid_codec',
    maxRetries: 0,
  });

  assert.equal('speed' in sentBody, false);
  assert.equal('instructions' in sentBody, false);
  assert.equal('language' in sentBody, false);
  assert.equal(sentBody.response_format, 'wav');
  const features = result.warnings.map((w) => w.feature).sort();
  assert.deepEqual(features, ['instructions', 'language', 'outputFormat', 'speed']);
});

test('transcribe sends multipart POST /v1/audio/transcriptions and maps verbose_json segments, words, language, and duration', async () => {
  const seen = [];
  const audioBytes = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x01, 0x02, 0x03, 0x04]);
  const provider = createPyAI({
    apiKey: 'pyai_test_hear',
    fetch: async (url, init) => {
      const form = init?.body;
      assert.ok(form instanceof FormData);
      const file = form.get('file');
      assert.ok(file instanceof File);
      seen.push({
        url: String(url),
        method: init?.method,
        auth: new Headers(init?.headers).get('authorization'),
        filename: file.name,
        bytes: new Uint8Array(await file.arrayBuffer()),
        model: form.get('model'),
        responseFormat: form.get('response_format'),
        language: form.get('language'),
        redact: form.get('redact'),
        numerals: form.get('numerals'),
        smartFormat: form.get('smart_format'),
        dictation: form.get('dictation'),
        dropFillers: form.get('drop_fillers'),
        vocabulary: form.get('vocabulary'),
        seed: form.get('seed'),
      });
      return Response.json(
        {
          text: 'Hello from PyAI Hear.',
          model: 'pyai-hear',
          language: 'en',
          duration: 2.45,
          segments: [{ text: 'Hello from PyAI Hear.', start: 0.0, end: 2.45 }],
          words: [
            { word: 'Hello', start: 0.0, end: 0.4 },
            { word: 'Hear', start: 1.9, end: 2.45 },
          ],
        },
        { headers: { 'x-request-id': 'req_hear_789' } },
      );
    },
  });

  const result = await transcribe({
    model: provider.transcription('pyai-hear'),
    audio: audioBytes,
    providerOptions: {
      pyai: {
        language: 'en',
        redact: ['pii', 'numbers'],
        numerals: true,
        smartFormat: true,
        dictation: false,
        dropFillers: true,
        vocabulary: ['PyAI', 'Hear'],
        seed: 42,
        diarize: true,
      },
    },
    maxRetries: 0,
  });

  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, 'https://api.pyai.com/v1/audio/transcriptions');
  assert.equal(seen[0].auth, 'Bearer pyai_test_hear');
  assert.equal(seen[0].model, 'pyai-hear');
  assert.equal(seen[0].responseFormat, 'verbose_json');
  assert.equal(seen[0].language, 'en');
  assert.equal(seen[0].redact, 'pii,numbers');
  assert.equal(seen[0].numerals, 'true');
  assert.equal(seen[0].smartFormat, 'true');
  assert.equal(seen[0].dictation, 'false');
  assert.equal(seen[0].dropFillers, 'true');
  assert.equal(seen[0].vocabulary, JSON.stringify(['PyAI', 'Hear']));
  assert.equal(seen[0].seed, '42');
  assert.deepEqual(seen[0].bytes, audioBytes);

  assert.equal(result.text, 'Hello from PyAI Hear.');
  assert.equal(result.language, 'en');
  assert.equal(result.durationInSeconds, 2.45);
  assert.deepEqual(result.segments, [
    { text: 'Hello from PyAI Hear.', startSecond: 0.0, endSecond: 2.45 },
  ]);
  assert.equal(result.warnings.length, 1);
  assert.equal(result.warnings[0].feature, 'providerOptions.pyai.diarize');
});

test('transcribe accepts base64 string input and text/plain response_format=text', async () => {
  const rawBytes = new Uint8Array([0x66, 0x4c, 0x61, 0x43, 0x10, 0x20]);
  const provider = createPyAI({
    apiKey: 'pyai_test_hear',
    fetch: async (_url, init) => {
      const form = init?.body;
      const file = form.get('file');
      assert.deepEqual(new Uint8Array(await file.arrayBuffer()), rawBytes);
      assert.equal(form.get('response_format'), 'text');
      return new Response('Plain transcript line', {
        status: 200,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      });
    },
  });

  const model = provider.transcription('pyai-hear', { responseFormat: 'text' });
  const result = await model.doGenerate({
    audio: Buffer.from(rawBytes).toString('base64'),
    mediaType: 'audio/flac',
  });
  assert.equal(result.text, 'Plain transcript line');
  assert.deepEqual(result.segments, []);
});

test('API errors map cleanly to APICallError with retryability, status, and missing-key checks', async () => {
  for (const [status, body, retryable] of [
    [401, { error: { code: 'unauthorized', message: 'Invalid API key' } }, false],
    [429, { error: { code: 'rate_limit_exceeded', message: 'Too many requests' } }, true],
    [400, { error: { code: 'input_too_long', message: 'Max 2000 characters' } }, false],
    [503, { title: 'Service Unavailable', detail: 'Upstream busy' }, true],
  ]) {
    const provider = createPyAI({
      apiKey: 'pyai_test_err',
      fetch: async () =>
        new Response(JSON.stringify(body), {
          status,
          headers: { 'content-type': 'application/json', 'retry-after': '5' },
        }),
    });
    await assert.rejects(
      () =>
        generateSpeech({
          model: provider.speech('pyai-speak'),
          text: 'Test error handling',
          maxRetries: 0,
        }),
      (err) => {
        assert.equal(APICallError.isInstance(err), true);
        assert.equal(err.statusCode, status);
        assert.equal(err.isRetryable, retryable);
        assert.equal(err.responseHeaders?.['retry-after'], '5');
        return true;
      },
    );
  }

  // Missing API key fails at call time with LoadAPIKeyError
  const prevKey = process.env.PYAI_API_KEY;
  delete process.env.PYAI_API_KEY;
  try {
    const unconfigured = createPyAI({
      fetch: async () => {
        throw new Error('fetch must not run without an API key');
      },
    });
    await assert.rejects(
      () =>
        generateSpeech({
          model: unconfigured.speech('pyai-speak'),
          text: 'Should fail before fetch',
          maxRetries: 0,
        }),
      LoadAPIKeyError,
    );
  } finally {
    if (prevKey !== undefined) process.env.PYAI_API_KEY = prevKey;
  }
});

test('AbortSignal cancels in-flight fetch cleanly', async () => {
  const controller = new AbortController();
  controller.abort(new Error('caller cancelled'));
  const provider = createPyAI({
    apiKey: 'pyai_test_abort',
    fetch: async (_url, init) => {
      assert.equal(init?.signal?.aborted, true);
      throw init.signal.reason;
    },
  });

  await assert.rejects(
    () =>
      generateSpeech({
        model: provider.speech('pyai-speak'),
        text: 'Cancel me',
        abortSignal: controller.signal,
        maxRetries: 0,
      }),
    /caller cancelled/,
  );
});
