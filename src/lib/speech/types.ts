import type { Lang } from "@/lib/types";

export type AudioInput = { kind: "microphone" } | { kind: "blob"; blob: Blob };

export interface ListenResult {
  ok: boolean;
  text: string;
  reason?: "no-speech" | "blocked" | "unsupported" | "aborted" | "error" | "key not set";
}

export interface SpeakResult {
  spoken: boolean;
  reason?: "no-voice" | "unsupported" | "interrupted";
}

export interface SpeechService {
  listen(audio: AudioInput, language: Lang): Promise<ListenResult>;
  speak(text: string, language: Lang, opts?: { rate?: number }): Promise<SpeakResult>;
  cancel(): void;
  hasVoice(language: Lang): Promise<boolean>;
  readonly provider: "wispr" | "browser";
}

export type MicState = "granted" | "blocked" | "unsupported" | "unknown";
