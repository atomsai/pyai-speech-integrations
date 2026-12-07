import type {
  JSONObject,
  SharedV4Warning,
  TranscriptionModelV4,
  TranscriptionModelV4CallOptions,
  TranscriptionModelV4Result,
} from '@ai-sdk/provider';
import {
  buildHeaders,
  createPyAIApiCallError,
  headersToRecord,
  resolveApiKey,
  type PyAIConfig,
} from './pyai-config.js';

export type PyAITranscriptionModelId =
  | 'pyai-hear'
  | 'whisper-1'
  | (string & {});

export type PyAITranscriptionResponseFormat = 'json' | 'text' | 'verbose_json';

export interface PyAITranscriptionSettings {
  /** Supported ISO-639 language code; omit for automatic language detection. */
  language?: string;
  /** Response format returned by POST /v1/audio/transcriptions (default: 'verbose_json'). */
  responseFormat?: PyAITranscriptionResponseFormat;
  /** Opt-in text redaction selectors (e.g. 'pii', 'pci', 'phi', 'numbers', or array). */
  redact?: string | string[];
  /** Convert English spoken numbers to digits on final transcripts. */
  numerals?: boolean;
  /** Apply English punctuation and sentence capitalization on final transcripts. */
  smartFormat?: boolean;
  /** Convert spoken punctuation commands ('period', 'comma', etc.) on English finals. */
  dictation?: boolean;
  /** Strip English filled pauses ('um', 'uh', 'er') on final transcripts. */
  dropFillers?: boolean;
  /** Per-call phrase list (max 32 phrases, 64 chars each) to boost and recase. */
  vocabulary?: string | string[];
  /** Optional determinism seed for reproducible evaluation runs. */
  seed?: number;
  /** Optional sampling temperature for evaluation runs. */
  temperature?: number;
  /** Custom filename override for the multipart upload. */
  filename?: string;
}

interface RawProviderTranscriptionOptions extends PyAITranscriptionSettings {
  diarize?: boolean;
}

const MEDIA_TYPE_EXTENSIONS: Record<string, string> = {
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/ogg': 'ogg',
  'audio/opus': 'ogg',
  'audio/flac': 'flac',
  'audio/x-flac': 'flac',
  'audio/mp4': 'm4a',
  'audio/m4a': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/webm': 'webm',
  'audio/aac': 'aac',
};

function mediaTypeToExt(mediaType: string): string {
  const normalized = mediaType.split(';')[0]?.trim().toLowerCase() ?? '';
  return MEDIA_TYPE_EXTENSIONS[normalized] ?? 'bin';
}

function decodeBase64ToUint8Array(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(base64, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function readProviderTranscriptionOptions(
  providerOptions: TranscriptionModelV4CallOptions['providerOptions'],
): RawProviderTranscriptionOptions {
  const raw = providerOptions?.pyai;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;
  const opts: RawProviderTranscriptionOptions = {};
  if (typeof obj.language === 'string') opts.language = obj.language;
  if (typeof obj.responseFormat === 'string') {
    opts.responseFormat = obj.responseFormat as PyAITranscriptionResponseFormat;
  } else if (typeof obj.response_format === 'string') {
    opts.responseFormat = obj.response_format as PyAITranscriptionResponseFormat;
  }
  if (typeof obj.redact === 'string' || Array.isArray(obj.redact)) {
    opts.redact = Array.isArray(obj.redact) ? obj.redact.map(String) : obj.redact;
  }
  if (typeof obj.numerals === 'boolean') opts.numerals = obj.numerals;
  if (typeof obj.smartFormat === 'boolean') {
    opts.smartFormat = obj.smartFormat;
  } else if (typeof obj.smart_format === 'boolean') {
    opts.smartFormat = obj.smart_format;
  }
  if (typeof obj.dictation === 'boolean') opts.dictation = obj.dictation;
  if (typeof obj.dropFillers === 'boolean') {
    opts.dropFillers = obj.dropFillers;
  } else if (typeof obj.drop_fillers === 'boolean') {
    opts.dropFillers = obj.drop_fillers;
  }
  if (typeof obj.vocabulary === 'string' || Array.isArray(obj.vocabulary)) {
    opts.vocabulary = Array.isArray(obj.vocabulary) ? obj.vocabulary.map(String) : obj.vocabulary;
  }
  if (typeof obj.seed === 'number') opts.seed = obj.seed;
  if (typeof obj.temperature === 'number') opts.temperature = obj.temperature;
  if (typeof obj.filename === 'string') opts.filename = obj.filename;
  if (typeof obj.diarize === 'boolean') opts.diarize = obj.diarize;
  return opts;
}

interface PyAITranscriptionSegment {
  text?: unknown;
  start?: unknown;
  end?: unknown;
}

interface PyAITranscriptionWord {
  word?: unknown;
  text?: unknown;
  start?: unknown;
  end?: unknown;
}

export class PyAITranscriptionModel implements TranscriptionModelV4 {
  readonly specificationVersion = 'v4' as const;
  readonly modelId: PyAITranscriptionModelId;
  private readonly settings: PyAITranscriptionSettings;
  private readonly config: PyAIConfig;

  constructor(
    modelId: PyAITranscriptionModelId,
    settings: PyAITranscriptionSettings,
    config: PyAIConfig,
  ) {
    this.modelId = modelId;
    this.settings = settings;
    this.config = config;
  }

  get provider(): string {
    return this.config.provider;
  }

  async doGenerate(
    options: TranscriptionModelV4CallOptions,
  ): Promise<TranscriptionModelV4Result> {
    const timestamp = this.config.currentDate?.() ?? new Date();
    const warnings: SharedV4Warning[] = [];
    const callOpts = readProviderTranscriptionOptions(options.providerOptions);

    if (callOpts.diarize) {
      warnings.push({
        type: 'unsupported',
        feature: 'providerOptions.pyai.diarize',
        details:
          'Speaker diarization is supported on PyAI async transcription jobs (POST /v1/transcription/jobs), not synchronous POST /v1/audio/transcriptions.',
      });
    }

    const responseFormat =
      callOpts.responseFormat ?? this.settings.responseFormat ?? 'verbose_json';

    if (
      options.timestampGranularities &&
      options.timestampGranularities.length > 0 &&
      responseFormat === 'text'
    ) {
      warnings.push({
        type: 'unsupported',
        feature: 'timestampGranularities',
        details:
          "Timestamps are unavailable when responseFormat is 'text'. Use 'verbose_json' to receive segment or word timings when available.",
      });
    }

    const audioBytes =
      typeof options.audio === 'string'
        ? decodeBase64ToUint8Array(options.audio)
        : options.audio;

    const ext = mediaTypeToExt(options.mediaType);
    const filename = callOpts.filename ?? this.settings.filename ?? `audio.${ext}`;
    const form = new FormData();
    const blobBytes = new Uint8Array(audioBytes);
    form.set('file', new Blob([blobBytes], { type: options.mediaType || 'application/octet-stream' }), filename);
    form.set('model', this.modelId);
    form.set('response_format', responseFormat);

    const language = callOpts.language ?? this.settings.language;
    const redact = callOpts.redact ?? this.settings.redact;
    const numerals = callOpts.numerals ?? this.settings.numerals;
    const smartFormat = callOpts.smartFormat ?? this.settings.smartFormat;
    const dictation = callOpts.dictation ?? this.settings.dictation;
    const dropFillers = callOpts.dropFillers ?? this.settings.dropFillers;
    const vocabulary = callOpts.vocabulary ?? this.settings.vocabulary;
    const seed = callOpts.seed ?? this.settings.seed;
    const temperature = callOpts.temperature ?? this.settings.temperature;

    if (language !== undefined) form.set('language', language);
    if (redact !== undefined) {
      form.set('redact', Array.isArray(redact) ? redact.join(',') : redact);
    }
    if (numerals !== undefined) form.set('numerals', String(numerals));
    if (smartFormat !== undefined) form.set('smart_format', String(smartFormat));
    if (dictation !== undefined) form.set('dictation', String(dictation));
    if (dropFillers !== undefined) form.set('drop_fillers', String(dropFillers));
    if (vocabulary !== undefined) {
      form.set(
        'vocabulary',
        Array.isArray(vocabulary) ? JSON.stringify(vocabulary) : vocabulary,
      );
    }
    if (seed !== undefined) form.set('seed', String(seed));
    if (temperature !== undefined) form.set('temperature', String(temperature));

    const apiKey = resolveApiKey(this.config.apiKey);
    const url = `${this.config.baseURL}/audio/transcriptions`;
    const fetchImpl = this.config.fetch ?? globalThis.fetch;
    const headers = buildHeaders(apiKey, this.config.headers, options.headers);

    const response = await fetchImpl(url, {
      method: 'POST',
      headers,
      body: form,
      signal: options.abortSignal,
    });

    if (!response.ok) {
      throw await createPyAIApiCallError({
        url,
        requestBodyValues: {
          model: this.modelId,
          response_format: responseFormat,
          filename,
          mediaType: options.mediaType,
          language,
        },
        response,
      });
    }

    const responseHeaders = headersToRecord(response.headers);
    const contentType = responseHeaders['content-type'] ?? '';
    const pyaiMetadata: JSONObject = {};
    if (responseHeaders['x-request-id']) {
      pyaiMetadata.requestId = responseHeaders['x-request-id'];
    }

    if (responseFormat === 'text' || contentType.startsWith('text/plain')) {
      const plainText = await response.text();
      return {
        text: plainText,
        segments: [],
        language: language ?? undefined,
        durationInSeconds: undefined,
        warnings,
        response: {
          timestamp,
          modelId: this.modelId,
          headers: responseHeaders,
          body: plainText,
        },
        ...(Object.keys(pyaiMetadata).length > 0 ? { providerMetadata: { pyai: pyaiMetadata } } : {}),
      };
    }

    const rawBody = (await response.json()) as Record<string, unknown>;
    const text = typeof rawBody.text === 'string' ? rawBody.text : '';
    const detectedLanguage =
      typeof rawBody.language === 'string' ? rawBody.language : undefined;
    const durationInSeconds =
      typeof rawBody.duration === 'number'
        ? rawBody.duration
        : typeof rawBody.duration_seconds === 'number'
          ? rawBody.duration_seconds
          : undefined;

    const rawSegments = Array.isArray(rawBody.segments)
      ? (rawBody.segments as PyAITranscriptionSegment[])
      : [];
    const segments = rawSegments
      .filter((s) => typeof s?.text === 'string' && typeof s.start === 'number' && typeof s.end === 'number')
      .map((s) => ({
        text: String(s.text),
        startSecond: Number(s.start),
        endSecond: Number(s.end),
      }));

    const rawWords = Array.isArray(rawBody.words)
      ? (rawBody.words as PyAITranscriptionWord[])
      : [];
    const words = rawWords
      .filter(
        (w) =>
          (typeof w?.word === 'string' || typeof w?.text === 'string') &&
          typeof w.start === 'number' &&
          typeof w.end === 'number',
      )
      .map((w) => ({
        text: typeof w.word === 'string' ? w.word : String(w.text),
        startSecond: Number(w.start),
        endSecond: Number(w.end),
      }));

    const responseModelId =
      typeof rawBody.model === 'string' && rawBody.model ? rawBody.model : this.modelId;

    return {
      text,
      segments,
      ...(words.length > 0 ? { words } : {}),
      language: detectedLanguage,
      durationInSeconds,
      warnings,
      response: {
        timestamp,
        modelId: responseModelId,
        headers: responseHeaders,
        body: rawBody,
      },
      ...(Object.keys(pyaiMetadata).length > 0 ? { providerMetadata: { pyai: pyaiMetadata } } : {}),
    };
  }
}
