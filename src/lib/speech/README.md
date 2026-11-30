# Speech and providers

One interface: `listen(audio, language)` and `speak(text, language)` (`types.ts`).
Providers are chosen in one file: `src/config/providers.ts`. With no keys the
app uses the browser's own speech recognition and speechSynthesis.

## Wispr Flow (speech-to-text, optional, `WISPR_API_KEY`)

Docs read 2026-11-30: https://api-docs.wisprflow.ai/rest_api_transcribe
(also `/request_schema`, `/rest_api_quickstart`, `/warm_up_api`).

- Endpoint: `POST https://platform-api.wisprflow.ai/api/v1/dash/api`
- Auth: `Authorization: Bearer <API key>` (server only, in `app/api/stt/route.ts`)
- Body: JSON `{ audio, language, context }`; `audio` is base64 16 kHz WAV
  (max 25 MB / 6 min), `language` is a list of ISO 639-1 codes (one code
  forces that language: we send `["hi"]`, `["ta"]`, ...).
- Reply: `{ id, text, detected_language, total_time, generated_tokens }`.
- The browser records with MediaRecorder, stops after 1.5 s of silence
  (AnalyserNode) or 20 s, converts to 16 kHz mono WAV and posts it to `/api/stt`.
- Note: the docs site banner says Wispr is not taking new API partners.

## What "connected" means

`/api/providers` reports, per provider:

- `key not set` — no key in the environment.
- `key set, not yet checked` — a key is set but no real request has been made
  in this server process yet. We do not probe: Wispr's warm-up endpoint is
  documented with no auth requirement, so it would not prove the key works.
- `connected` — the most recent real request to that provider succeeded.
- `last request failed` — the most recent real request failed (network,
  timeout, 4xx/5xx, or an unreadable reply).
- `using browser speech` — browser speech (no key needed); `disabled` — turned
  off in `providers.ts`.

The record is in memory, so a restart or a new serverless instance starts at
`key set, not yet checked` again.
