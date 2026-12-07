import {
  NoSuchModelError,
  type ProviderV4,
  type SpeechModelV4,
  type TranscriptionModelV4,
} from '@ai-sdk/provider';
import {
  normalizeBaseUrl,
  type FetchFunction,
  type PyAIConfig,
} from './pyai-config.js';
import {
  PyAISpeechModel,
  type PyAISpeechModelId,
  type PyAISpeechSettings,
} from './pyai-speech-model.js';
import {
  PyAITranscriptionModel,
  type PyAITranscriptionModelId,
  type PyAITranscriptionSettings,
} from './pyai-transcription-model.js';

export interface PyAIProviderSettings {
  /**
   * PyAI API key (`pyai_live_...` or `pyai_test_...`).
   * Defaults to the `PYAI_API_KEY` environment variable when omitted.
   */
  apiKey?: string;

  /**
   * Base URL for PyAI REST API calls.
   * Defaults to `https://api.pyai.com/v1`.
   */
  baseURL?: string;

  /**
   * Additional HTTP headers sent on every request.
   */
  headers?: Record<string, string>;

  /**
   * Custom fetch implementation for middleware, proxies, or tests.
   */
  fetch?: FetchFunction;
}

export interface PyAIProvider extends ProviderV4 {
  /**
   * Create a PyAI Speak text-to-speech model (`POST /v1/audio/speech`).
   */
  speech(modelId?: PyAISpeechModelId, settings?: PyAISpeechSettings): SpeechModelV4;

  /**
   * ProviderV4 alias for `speech()`.
   */
  speechModel(modelId?: PyAISpeechModelId, settings?: PyAISpeechSettings): SpeechModelV4;

  /**
   * Create a PyAI Hear speech-to-text model (`POST /v1/audio/transcriptions`).
   */
  transcription(
    modelId?: PyAITranscriptionModelId,
    settings?: PyAITranscriptionSettings,
  ): TranscriptionModelV4;

  /**
   * ProviderV4 alias for `transcription()`.
   */
  transcriptionModel(
    modelId?: PyAITranscriptionModelId,
    settings?: PyAITranscriptionSettings,
  ): TranscriptionModelV4;

  languageModel(modelId: string): never;
  embeddingModel(modelId: string): never;
  imageModel(modelId: string): never;
}

export function createPyAI(options: PyAIProviderSettings = {}): PyAIProvider {
  const baseURL = normalizeBaseUrl(options.baseURL);

  const createConfig = (provider: string): PyAIConfig => ({
    provider,
    baseURL,
    apiKey: options.apiKey,
    headers: options.headers,
    fetch: options.fetch,
  });

  const createSpeechModel = (
    modelId: PyAISpeechModelId = 'pyai-speak',
    settings: PyAISpeechSettings = {},
  ): SpeechModelV4 =>
    new PyAISpeechModel(modelId, settings, createConfig('pyai.speech'));

  const createTranscriptionModel = (
    modelId: PyAITranscriptionModelId = 'pyai-hear',
    settings: PyAITranscriptionSettings = {},
  ): TranscriptionModelV4 =>
    new PyAITranscriptionModel(
      modelId,
      settings,
      createConfig('pyai.transcription'),
    );

  return {
    specificationVersion: 'v4',
    speech: createSpeechModel,
    speechModel: createSpeechModel,
    transcription: createTranscriptionModel,
    transcriptionModel: createTranscriptionModel,
    languageModel(modelId: string): never {
      throw new NoSuchModelError({ modelId, modelType: 'languageModel' });
    },
    embeddingModel(modelId: string): never {
      throw new NoSuchModelError({ modelId, modelType: 'embeddingModel' });
    },
    imageModel(modelId: string): never {
      throw new NoSuchModelError({ modelId, modelType: 'imageModel' });
    },
  };
}

/**
 * Default PyAI provider instance reading `PYAI_API_KEY` from the environment.
 */
export const pyai: PyAIProvider = createPyAI();
