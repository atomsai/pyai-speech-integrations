# Give your agents a voice. Keep your stack.

Use PyAI Hear for speech input and Speak for spoken answers in the applications
and voice agents you already build. Keep your LLM, tools, transport and turn policy.

| Your stack | Start here | Available today |
|---|---|---|
| LiveKit Agents, Python | [LiveKit plugin](livekit-plugins-pyai/) | `pip install livekit-plugins-pyai==0.1.4` |
| Pipecat, Python | [Pipecat services](pipecat-pyai/) | `pip install pipecat-pyai==0.1.6` |
| AI SDK 7, Node.js (provider package) | [`@pyai/ai-sdk` community provider](pyai-ai-sdk/) | Native `SpeechModelV4` & `TranscriptionModelV4` provider source (pending npm publication) |
| AI SDK 7, Node.js (example app) | [Speech and transcription example](ai-sdk/) | Direct PyAI API integration; offline contracts and live Speak → Hear round trip passed |

## Try it live, then build your own

- [Add a voice assistant to a website](demos/README.md#add-a-voice-assistant-to-a-website) with an origin-limited managed widget.
- [Transcribe a private Hindi-English call into Latin letters](demos/README.md#transcribe-hindi-english-calls-into-latin-letters) with word timings and supported speaker labels.

[Open the Hear + Speak voice demo](https://pyai-voice-demo-wfls74alya-uc.a.run.app/?source=direct).
Record a question about PyAI, read Hear's transcript, and listen to Speak's reply.
You can also type. Answers are scripted; transcription and speech use real PyAI
APIs. Three free questions, no signup required; daily demo limits apply.

The hosted app is a standalone speech reference, not a hosted LiveKit room or
Pipecat pipeline. [Get a free API key](https://console.pyai.com/playground?signup=1&path=api&utm_source=github&utm_medium=readme&utm_campaign=speech-activation)
to use the integrations below, or sign up directly from the demo.

## Reach people in their language

Hear supports 38 sync/async and 39 streaming recognition languages (including Russian) with automatic detection. Speak's live
catalog contains 200 stock voices across 17 language groups (checked October 25,
2026). Choose the voice that fits your audience and test your accents, audio
conditions and terminology. See the [language table](https://docs.pyai.com/reference/language-support)
and query `GET /v1/voices` for the current catalog.

## Pricing

See the [PyAI pricing page](https://pyai.com/pricing) for current Hear and Speak
rates and billing details. LLM, framework, telephony and hosting costs are separate.

Customer inputs and outputs are not used for shared/general model training by
default. This is separate from retention; [read the privacy policy](https://pyai.com/legal/privacy).

## Try a complete app

- [Browser voice chatbot and activation report](ai-sdk/web/README.md) — microphone/text input, spoken answers, private event logs and bounded demo usage.
- [Runnable LiveKit and Pipecat demos](demos/README.md) — pinned framework versions and a repeatable conversation/interruption checklist.

## Start building

Get a key at [PyAI Console](https://console.pyai.com), select a voice, and follow
the example for your framework. Keep API keys on the server. For complete
managed speech-to-speech conversations, see [PyAI Omni](https://docs.pyai.com/guides/omni-overview).

Maintained by PyAI, operated by AtomsAI, Inc. Contact: gaurav@pyai.com.
These are PyAI-maintained integrations; no upstream endorsement or native
Vercel AI Gateway/Hugging Face provider approval is implied.

## Source and verification

The Python directories originate from the public Apache-2.0 PyPI source releases.
Their archive URLs and verified SHA-256 hashes are in [SOURCE-PROVENANCE.json](SOURCE-PROVENANCE.json).
LiveKit adapter 0.1.4 and Pipecat adapter 0.1.6 are the latest PyPI releases (with earlier 0.1.3 / 0.1.5 source provenance tracked in SOURCE-PROVENANCE.json); Pipecat 0.1.5+ closes owned TTS HTTP sessions during cleanup and includes a complete WebRTC example. Install the local source using the demo requirements when running these examples. Newer demo framework pins have separate non-audio startup checks; they do not inherit the earlier live audio qualification.
Each package retains its license and release history. The AI SDK example is
Apache-2.0 under the adjacent LICENSE file.

AI SDK and reference-app tests cover the actual SDK interface, request/response contracts and
failure handling using controlled HTTP responses. These are not live acoustic
tests. Existing Python release checks are distinct from a fresh end-to-end
conversation test on a new framework version. We do not claim a latency SLA,
language-wide accuracy score or production capacity from a short smoke test.

On October 25, 2026, the AI SDK helper completed a live round trip with exactly
two requests and no retries: a 2.48-second WAV was transcribed correctly as
“Hello, your voice integration is ready.” Full-response times were 1,954 ms for
Speak and 1,464 ms for Hear. This single English sample verifies integration;
it does not establish first-audio latency, percentiles or capacity.
