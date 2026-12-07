import type {
  JSONObject,
  SharedV4Warning,
  SpeechModelV4,
  SpeechModelV4CallOptions,
  SpeechModelV4Result,
} from '@ai-sdk/provider';
import {
  buildHeaders,
  createPyAIApiCallError,
  headersToRecord,
  resolveApiKey,
  type PyAIConfig,
} from './pyai-config.js';

export type PyAISpeechModelId =
  | 'pyai-speak'
  | 'tts-1'
  | 'tts-1-hd'
  | (string & {});

export type PyAISpeechFormat =
  | 'wav'
  | 'mp3'
  | 'opus'
  | 'aac'
  | 'flac'
  | 'pcm'
  | 'g711_ulaw'
  | 'g711_alaw';

export type PyAISpeechEmotion =
  | 'neutral'
  | 'happy'
  | 'sad'
  | 'angry'
  | 'fearful'
  | 'surprised';

export interface PyAISpeechSettings {
  /** Stock voice ID from GET /v1/voices or cloned voice ID. */
  voice?: string;
  /** Output audio format (default: 'wav'). */
  responseFormat?: PyAISpeechFormat;
  /** Optional output sample rate in Hz (8000 to 48000). */
  sampleRate?: number;
  /** Optional delivery emotion supported by the selected stock voice. */
  emotion?: PyAISpeechEmotion;
  /** Request buffered complete audio (false, default) or incremental stream (true). */
  stream?: boolean;
  /** Optional call-stable voice recovery session ID. */
  speechSessionId?: string;
}

const SUPPORTED_FORMATS = new Set<string>([
  'wav',
  'mp3',
  'opus',
  'aac',
  'flac',
  'pcm',
  'g711_ulaw',
  'g711_alaw',
]);

function readProviderSpeechOptions(
  providerOptions: SpeechModelV4CallOptions['providerOptions'],
): PyAISpeechSettings {
  const raw = providerOptions?.pyai;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;
  const opts: PyAISpeechSettings = {};
  if (typeof obj.voice === 'string') opts.voice = obj.voice;
  if (typeof obj.responseFormat === 'string') {
    opts.responseFormat = obj.responseFormat as PyAISpeechFormat;
  } else if (typeof obj.response_format === 'string') {
    opts.responseFormat = obj.response_format as PyAISpeechFormat;
  }
  if (typeof obj.sampleRate === 'number') {
    opts.sampleRate = obj.sampleRate;
  } else if (typeof obj.sample_rate === 'number') {
    opts.sampleRate = obj.sample_rate;
  }
  if (typeof obj.emotion === 'string') {
    opts.emotion = obj.emotion as PyAISpeechEmotion;
  }
  if (typeof obj.stream === 'boolean') {
    opts.stream = obj.stream;
  }
  if (typeof obj.speechSessionId === 'string') {
    opts.speechSessionId = obj.speechSessionId;
  } else if (typeof obj.speech_session_id === 'string') {
    opts.speechSessionId = obj.speech_session_id;
  }
  return opts;
}

export class PyAISpeechModel implements SpeechModelV4 {
  readonly specificationVersion = 'v4' as const;
  readonly modelId: PyAISpeechModelId;
  private readonly settings: PyAISpeechSettings;
  private readonly config: PyAIConfig;

  constructor(
    modelId: PyAISpeechModelId,
    settings: PyAISpeechSettings,
    config: PyAIConfig,
  ) {
    this.modelId = modelId;
    this.settings = settings;
    this.config = config;
  }

  get provider(): string {
    return this.config.provider;
  }

  async doGenerate(options: SpeechModelV4CallOptions): Promise<SpeechModelV4Result> {
    const timestamp = this.config.currentDate?.() ?? new Date();
    const warnings: SharedV4Warning[] = [];
    const callProviderOpts = readProviderSpeechOptions(options.providerOptions);

    if (options.speed !== undefined) {
      warnings.push({
        type: 'unsupported',
        feature: 'speed',
        details:
          'PyAI Speak does not currently support speed scaling; the speed parameter was omitted.',
      });
    }

    if (options.instructions !== undefined) {
      warnings.push({
        type: 'unsupported',
        feature: 'instructions',
        details:
          'PyAI Speak uses named emotion controls (providerOptions.pyai.emotion) instead of free-text instructions.',
      });
    }

    if (options.language !== undefined) {
      warnings.push({
        type: 'unsupported',
        feature: 'language',
        details:
          'PyAI Speak selects language via the voice ID from GET /v1/voices; the language parameter was omitted.',
      });
    }

    const requestedFormat =
      options.outputFormat ?? callProviderOpts.responseFormat ?? this.settings.responseFormat ?? 'wav';
    let responseFormat: PyAISpeechFormat = 'wav';
    if (SUPPORTED_FORMATS.has(requestedFormat)) {
      responseFormat = requestedFormat as PyAISpeechFormat;
    } else {
      warnings.push({
        type: 'unsupported',
        feature: 'outputFormat',
        details: `Unsupported PyAI Speak outputFormat '${requestedFormat}'. Falling back to 'wav'.`,
      });
    }

    const voice = options.voice ?? callProviderOpts.voice ?? this.settings.voice;
    const sampleRate = callProviderOpts.sampleRate ?? this.settings.sampleRate;
    const emotion = callProviderOpts.emotion ?? this.settings.emotion;
    const stream = callProviderOpts.stream ?? this.settings.stream ?? false;
    const speechSessionId =
      callProviderOpts.speechSessionId ?? this.settings.speechSessionId;

    const requestBody: Record<string, unknown> = {
      model: this.modelId,
      input: options.text,
      response_format: responseFormat,
      stream,
    };
    if (voice !== undefined) requestBody.voice = voice;
    if (sampleRate !== undefined) requestBody.sample_rate = sampleRate;
    if (emotion !== undefined) requestBody.emotion = emotion;
    if (speechSessionId !== undefined) requestBody.speech_session_id = speechSessionId;

    const apiKey = resolveApiKey(this.config.apiKey);
    const url = `${this.config.baseURL}/audio/speech`;
    const fetchImpl = this.config.fetch ?? globalThis.fetch;
    const headers = buildHeaders(apiKey, this.config.headers, options.headers, {
      'Content-Type': 'application/json',
    });

    const response = await fetchImpl(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(requestBody),
      signal: options.abortSignal,
    });

    if (!response.ok) {
      throw await createPyAIApiCallError({
        url,
        requestBodyValues: requestBody,
        response,
      });
    }

    const audio = new Uint8Array(await response.arrayBuffer());
    const responseHeaders = headersToRecord(response.headers);
    const pyaiMetadata: JSONObject = {
      format: responseFormat,
    };
    if (responseHeaders['x-request-id']) {
      pyaiMetadata.requestId = responseHeaders['x-request-id'];
    }
    if (responseHeaders['content-type']) {
      pyaiMetadata.contentType = responseHeaders['content-type'];
    }

    return {
      audio,
      warnings,
      request: {
        body: requestBody,
      },
      response: {
        timestamp,
        modelId: this.modelId,
        headers: responseHeaders,
      },
      providerMetadata: {
        pyai: pyaiMetadata,
      },
    };
  }
}
