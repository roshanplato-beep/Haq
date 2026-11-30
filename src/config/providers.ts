/**
 * The ONE place that chooses Haq's speech and language-model providers.
 *
 * Edit `providerConfig` to force a provider. Everything else here is a pure
 * helper that takes an env object, so it can be tested without touching
 * `process.env`. Keys are only ever read on the server; nothing in this file
 * returns a key value.
 */

export type SttSetting = "auto" | "wispr" | "browser";
export type TtsSetting = "auto" | "elevenlabs" | "browser";
export type LlmSetting = "auto" | "anthropic" | "openai" | "none";

export interface ProviderConfig {
  readonly stt: SttSetting;
  readonly tts: TtsSetting;
  readonly llm: LlmSetting;
}

export const providerConfig = {
  stt: "auto", // "auto" | "wispr" | "browser"
  tts: "auto", // "auto" (ElevenLabs when its key is set, else browser) | "elevenlabs" | "browser"
  llm: "auto", // "auto" | "anthropic" | "openai" | "none"
} as const satisfies ProviderConfig;

/** Default Anthropic model; override with ANTHROPIC_MODEL. */
export const DEFAULT_ANTHROPIC_MODEL = "claude-haiku-5-5";
/**
 * Default OpenAI model; override with OPENAI_MODEL. Listed on
 * https://developers.openai.com/api/docs/models/gpt-6-luna (Chat Completions
 * supported), checked 2026-11-30.
 */
export const DEFAULT_OPENAI_MODEL = "gpt-6-luna";
/**
 * ElevenLabs text-to-speech defaults; override with ELEVENLABS_MODEL / ELEVENLABS_VOICE_ID.
 * eleven_v4 lists Hindi, Tamil, Telugu, Kannada, Malayalam and English
 * (https://elevenlabs.io/docs/overview/models, read 2026-11-30). The voice id is the one used
 * in ElevenLabs' own API reference examples; pick any voice from your ElevenLabs library.
 */
export const DEFAULT_ELEVENLABS_MODEL = "eleven_v4";
export const DEFAULT_ELEVENLABS_VOICE = "JBFqnCBsd6RMkjVDRZzb";

export type Env = Readonly<Record<string, string | undefined>>;

export type SttProvider = "wispr" | "browser";
export type LlmProvider = "anthropic" | "openai" | "none";
export type TtsProvider = "elevenlabs" | "browser";

export type ProviderStatus =
  | "connected"
  | "key set, not yet checked"
  | "last request failed"
  | "key not set"
  | "using browser speech"
  | "disabled";

export interface ProvidersResponse {
  stt: { provider: SttProvider; status: ProviderStatus };
  llm: { provider: LlmProvider; status: ProviderStatus };
  tts: { provider: TtsProvider; status: ProviderStatus };
}

/** A key counts as set only when it has non-blank content. */
export function hasKey(value: string | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function wisprKey(env: Env): string | null {
  const v = env.WISPR_API_KEY;
  return hasKey(v) ? v.trim() : null;
}

export function elevenlabsKey(env: Env): string | null {
  const v = env.ELEVENLABS_API_KEY;
  return hasKey(v) ? v.trim() : null;
}

/** Text-to-speech provider. ElevenLabs only when its key is set; otherwise the browser's voices. */
export function resolveTts(env: Env, config: ProviderConfig = providerConfig): TtsProvider {
  if (config.tts === "browser") return "browser";
  return elevenlabsKey(env) !== null ? "elevenlabs" : "browser";
}

export function resolveElevenlabsModel(env: Env): string {
  const v = env.ELEVENLABS_MODEL;
  return hasKey(v) ? v.trim() : DEFAULT_ELEVENLABS_MODEL;
}

export function resolveElevenlabsVoice(env: Env): string {
  const v = env.ELEVENLABS_VOICE_ID;
  return hasKey(v) ? v.trim() : DEFAULT_ELEVENLABS_VOICE;
}

export function anthropicKey(env: Env): string | null {
  const v = env.ANTHROPIC_API_KEY;
  return hasKey(v) ? v.trim() : null;
}

export function openaiKey(env: Env): string | null {
  const v = env.OPENAI_API_KEY;
  return hasKey(v) ? v.trim() : null;
}

/** Speech-to-text provider. Wispr only when its key is set; otherwise browser speech. */
export function resolveStt(env: Env, config: ProviderConfig = providerConfig): SttProvider {
  if (config.stt === "browser") return "browser";
  return wisprKey(env) !== null ? "wispr" : "browser";
}

/** Language model. In "auto", Anthropic is preferred over OpenAI when both keys are set. */
export function resolveLlm(env: Env, config: ProviderConfig = providerConfig): LlmProvider {
  switch (config.llm) {
    case "none":
      return "none";
    case "anthropic":
      return anthropicKey(env) !== null ? "anthropic" : "none";
    case "openai":
      return openaiKey(env) !== null ? "openai" : "none";
    case "auto":
      if (anthropicKey(env) !== null) return "anthropic";
      if (openaiKey(env) !== null) return "openai";
      return "none";
  }
}

export function resolveAnthropicModel(env: Env): string {
  const v = env.ANTHROPIC_MODEL;
  return hasKey(v) ? v.trim() : DEFAULT_ANTHROPIC_MODEL;
}

export function resolveOpenAIModel(env: Env): string {
  const v = env.OPENAI_MODEL;
  return hasKey(v) ? v.trim() : DEFAULT_OPENAI_MODEL;
}

/* ------------------------------------------------------------------ */
/* Health: "connected" only after a real request succeeded.            */
/* ------------------------------------------------------------------ */

type RemoteProvider = "wispr" | "anthropic" | "openai" | "elevenlabs";

/**
 * Outcome of the most recent real call to each provider, per server process.
 * Kept in memory only: a restart (or a new serverless instance) starts again
 * at "key set, not yet checked".
 */
const lastResult = new Map<RemoteProvider, boolean>();

export function recordProviderResult(provider: RemoteProvider, ok: boolean): void {
  lastResult.set(provider, ok);
}

export function resetProviderHealth(): void {
  lastResult.clear();
}

function remoteStatus(provider: RemoteProvider): ProviderStatus {
  const ok = lastResult.get(provider);
  if (ok === undefined) return "key set, not yet checked";
  return ok ? "connected" : "last request failed";
}

/** What the settings screen shows. Never includes key values. */
export function providersStatus(env: Env, config: ProviderConfig = providerConfig): ProvidersResponse {
  const stt = resolveStt(env, config);
  const llm = resolveLlm(env, config);
  return {
    stt:
      stt === "wispr"
        ? { provider: "wispr", status: remoteStatus("wispr") }
        : { provider: "browser", status: "using browser speech" },
    llm:
      llm === "none"
        ? { provider: "none", status: config.llm === "none" ? "disabled" : "key not set" }
        : { provider: llm, status: remoteStatus(llm) },
    tts:
      resolveTts(env, config) === "elevenlabs"
        ? { provider: "elevenlabs", status: remoteStatus("elevenlabs") }
        : { provider: "browser", status: "using browser speech" },
  };
}
