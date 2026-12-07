# @pyai/ai-sdk

Official [PyAI (`pyai.com`)](https://pyai.com) community provider for the [Vercel AI SDK](https://ai-sdk.dev) (v4 provider specification for AI SDK 7+).

Add **PyAI Speak** text-to-speech (`POST /v1/audio/speech`) and **PyAI Hear** speech-to-text (`POST /v1/audio/transcriptions`) to any AI SDK application while keeping your LLM, tools, and orchestration.

## Install

```bash
npm install @pyai/ai-sdk ai
```

Requires Node.js 22 or newer (or any runtime with standard `fetch`, `FormData`, and `Blob`).

## Authentication

Create a server-side API key at [console.pyai.com](https://console.pyai.com) with the `speak:synthesize` and/or `hear:transcribe` scopes and set it in your server environment:

```bash
export PYAI_API_KEY=pyai_live_...
```

Keep API keys on the server; never expose a project key in browser bundles. Live API usage is billed per your plan; see [pyai.com/pricing](https://pyai.com/pricing).

## Usage

### Text-to-speech (PyAI Speak)

```ts
import { writeFile } from 'node:fs/promises';
import { generateSpeech } from 'ai';
import { pyai } from '@pyai/ai-sdk';

const { audio } = await generateSpeech({
  model: pyai.speech('pyai-speak'),
  text: 'Your appointment is confirmed for tomorrow at 2 PM.',
  voice: 'stock_emma_en_gb',
  outputFormat: 'mp3',
  providerOptions: {
    pyai: {
      sampleRate: 24000,
      emotion: 'happy',
    },
  },
});

await writeFile('reply.mp3', audio.uint8Array);
```

Supported `outputFormat` values: `wav` (default), `mp3`, `opus`, `aac`, `flac`, `pcm`, `g711_ulaw`, `g711_alaw`. Query `GET /v1/voices` for the current stock and cloned voice catalog.

### Speech-to-text (PyAI Hear)

```ts
import { readFile } from 'node:fs/promises';
import { transcribe } from 'ai';
import { pyai } from '@pyai/ai-sdk';

const audio = await readFile('call.wav');

const result = await transcribe({
  model: pyai.transcription('pyai-hear'),
  audio,
  providerOptions: {
    pyai: {
      language: 'en',
      smartFormat: true,
      numerals: true,
      vocabulary: ['PyAI', 'Hear'],
    },
  },
});

console.log(result.text);
```

Omit `providerOptions.pyai.language` for automatic language detection across Hear's 29 supported recognition languages. For asynchronous multi-speaker diarization or SRT/VTT exports, use `POST /v1/transcription/jobs` (documented at [docs.pyai.com](https://docs.pyai.com)).

### Custom provider instance

```ts
import { createPyAI } from '@pyai/ai-sdk';

const pyai = createPyAI({
  apiKey: process.env.PYAI_API_KEY,
  baseURL: 'https://api.pyai.com/v1',
  headers: { 'X-App-Name': 'my-voice-app' },
});
```

## Model Options

### `pyai.speech(modelId, settings?)`
- `modelId`: `'pyai-speak'` (default), `'tts-1'`, or `'tts-1-hd'`
- `settings` / `providerOptions.pyai`: `voice`, `responseFormat`, `sampleRate` (8000 to 48000 Hz), `emotion` (`neutral`, `happy`, `sad`, `angry`, `fearful`, `surprised`), `stream` (default `false` for buffered output), `speechSessionId`

### `pyai.transcription(modelId, settings?)`
- `modelId`: `'pyai-hear'` (default) or `'whisper-1'`
- `settings` / `providerOptions.pyai`: `language`, `responseFormat` (`verbose_json`, `json`, `text`), `redact` (`pii`, `pci`, `phi`, `numbers`, `aggressive_numbers`, or string array), `numerals`, `smartFormat`, `dictation`, `dropFillers`, `vocabulary`, `seed`, `temperature`, `filename`

## Links

- Documentation: [docs.pyai.com](https://docs.pyai.com)
- OpenAPI specification: [api.pyai.com/openapi.json](https://api.pyai.com/openapi.json)
- Issues and source: [github.com/atomsai/pyai-speech-integrations](https://github.com/atomsai/pyai-speech-integrations)

## License

Apache-2.0
