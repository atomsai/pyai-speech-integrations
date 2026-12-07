import { generateSpeech, transcribe } from 'ai';
import { createPyAI, pyai } from '../src/index.js';

export async function typecheckSnippets(audio: Uint8Array): Promise<void> {
  const custom = createPyAI({
    apiKey: 'pyai_test_typecheck',
    baseURL: 'https://api.pyai.com/v1',
  });

  const speechResult = await generateSpeech({
    model: pyai.speech('pyai-speak', { responseFormat: 'wav', sampleRate: 24000 }),
    text: 'Hello from PyAI Speak.',
    voice: 'stock_emma_en_gb',
    outputFormat: 'mp3',
    providerOptions: {
      pyai: {
        emotion: 'happy',
        stream: false,
      },
    },
  });

  const transcript = await transcribe({
    model: custom.transcription('pyai-hear', { smartFormat: true }),
    audio: speechResult.audio.uint8Array ?? audio,
    providerOptions: {
      pyai: {
        language: 'en',
        redact: ['pii'],
        vocabulary: ['PyAI'],
      },
    },
  });

  void transcript.text;
}
