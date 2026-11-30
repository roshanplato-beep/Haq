/**
 * The ONE place that chooses Haq's speech and language-model providers.
 *
 * Edit `providerConfig` to force a provider. Everything else here is a pure
 * helper that takes an env object, so it can be tested without touching
 * `process.env`. Keys are only ever read on the server; nothing in this file
 * returns a key value.
 */

export type SttSetting = "auto" | "wispr" | "browser";
export type TtsSetting = "browser";
export type LlmSetting = "auto" | "anthropic" | "openai" | "none";

export interface ProviderConfig {
  readonly stt: SttSetting;
  readonly tts: TtsSetting;
  readonly llm: LlmSetting;
}

export const providerConfig = {
  stt: "auto", // "auto" | "wispr" | "browser"
  tts: "browser", // browser speechSynthesis only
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

export type Env = Readonly<Record<string, string | undefined>>;

export type SttProvider = "wispr" | "browser";
export type LlmProvider = "anthropic" | "openai" | "none";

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
  tts: { provider: "browser"; status: "using browser speech" };
}

/** A key counts as set only when it has non-blank content. */
export function hasKey(value: string | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function wisprKey(env: Env): string | null {
  const v = env.WISPR_API_KEY;
  return hasKey(v) ? v.trim() : null;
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

type RemoteProvider = "wispr" | "anthropic" | "openai";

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
    tts: { provider: "browser", status: "using browser speech" },
  };
}
