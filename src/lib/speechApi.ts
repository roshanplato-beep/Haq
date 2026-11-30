"use client";

import { useMemo, useRef } from "react";
import { useSpeech, type SpeechState } from "@/lib/speech/useSpeech";
import type { ListenLanguage, ListenResult, SpeakResult } from "@/lib/speech/types";
import type { ProvidersResponse } from "@/config/providers";
import type { Lang } from "@/lib/types";

/**
 * Screens get speech functions that never change identity (so effects that speak a prompt do not
 * re-run every time the speaking state flips), plus the status as a separate value.
 */
export interface SpeechApi {
  speak(text: string, lang: Lang, rate?: number): Promise<SpeakResult>;
  listen(lang: ListenLanguage): Promise<ListenResult>;
  cancel(): void;
}

export interface SpeechStatus {
  state: SpeechState;
  micState: "granted" | "blocked" | "unsupported" | "unknown";
}

export function useStableSpeech(): { api: SpeechApi; status: SpeechStatus } {
  const s = useSpeech();
  const ref = useRef(s);
  ref.current = s;
  const api = useMemo<SpeechApi>(
    () => ({
      speak: (text, lang, rate) => ref.current.speak(text, lang, rate),
      listen: (lang) => ref.current.listen(lang),
      cancel: () => ref.current.cancel(),
    }),
    [],
  );
  return { api, status: { state: s.state, micState: s.micState } };
}

export interface ProviderRow {
  key: "stt" | "llm" | "tts";
  label: string;
  status: string;
}

/** Settings rows: each provider shows "connected", "key not set" or "using browser speech". */
export async function fetchProviders(): Promise<{ rows: ProviderRow[]; llmAvailable: boolean }> {
  try {
    const res = await fetch("/api/providers", { cache: "no-store" });
    const body = (await res.json()) as ProvidersResponse;
    const stt =
      body.stt.provider === "browser"
        ? `using browser speech (Wispr Flow: key not set)`
        : `Wispr Flow: ${body.stt.status}`;
    const llm = body.llm.provider === "none" ? "key not set" : `${body.llm.provider}: ${body.llm.status}`;
    return {
      rows: [
        { key: "stt", label: "Speech to text", status: stt },
        {
          key: "tts",
          label: "Voice",
          status: body.tts.provider === "elevenlabs" ? `ElevenLabs: ${body.tts.status}` : "using browser speech (ElevenLabs: key not set)",
        },
        { key: "llm", label: "Language model (optional, one field at a time)", status: llm },
      ],
      llmAvailable: body.llm.provider !== "none" && body.llm.status !== "key not set",
    };
  } catch {
    return {
      rows: [
        { key: "stt", label: "Speech to text", status: "using browser speech" },
        { key: "tts", label: "Text to speech", status: "using browser speech" },
        { key: "llm", label: "Language model", status: "not reachable" },
      ],
      llmAvailable: false,
    };
  }
}
