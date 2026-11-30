/**
 * React hook for speech. Use only from client components ("use client").
 * It asks /api/providers once whether Wispr is configured; otherwise it uses
 * the browser's own speech recognition. Speaking is always the browser's.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/types";
import { detectMicState } from "./browser";
import { createSpeechService } from "./index";
import type { ListenResult, MicState, SpeakResult, SpeechService, ListenLanguage } from "./types";

export type SpeechState = "idle" | "listening" | "speaking";
type SttProvider = "wispr" | "browser";

export interface UseSpeech {
  state: SpeechState;
  micState: MicState;
  provider: SttProvider;
  speak(text: string, lang: Lang, rate?: number): Promise<SpeakResult>;
  listen(lang: ListenLanguage): Promise<ListenResult>;
  cancel(): void;
  hasVoice(lang: Lang): Promise<boolean>;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

function wisprUsable(body: unknown): boolean {
  if (!isRecord(body) || !isRecord(body.stt)) return false;
  return body.stt.provider === "wispr" && body.stt.status !== "key not set";
}

/** Shared by every component on the page: /api/providers is fetched once. */
let providerPromise: Promise<SttProvider> | null = null;

function loadSttProvider(): Promise<SttProvider> {
  if (providerPromise === null) {
    providerPromise = fetch("/api/providers", { cache: "no-store" })
      .then(async (res): Promise<unknown> => (res.ok ? await res.json() : null))
      .then((body): SttProvider => (wisprUsable(body) ? "wispr" : "browser"))
      .catch((): SttProvider => "browser");
  }
  return providerPromise;
}

export function useSpeech(): UseSpeech {
  const [state, setState] = useState<SpeechState>("idle");
  const [micState, setMicState] = useState<MicState>("unknown");
  const [provider, setProvider] = useState<SttProvider>("browser");
  const serviceRef = useRef<SpeechService | null>(null);
  const opRef = useRef(0);

  useEffect(() => {
    let alive = true;
    void loadSttProvider().then((p) => {
      if (alive) setProvider(p);
    });
    void detectMicState().then((m) => {
      if (alive) setMicState(m);
    });
    return () => {
      alive = false;
      serviceRef.current?.cancel();
    };
  }, []);

  const getService = useCallback((): SpeechService => {
    const current = serviceRef.current;
    if (current !== null && current.provider === provider) return current;
    current?.cancel();
    const next = createSpeechService(provider);
    serviceRef.current = next;
    return next;
  }, [provider]);

  const speak = useCallback(
    async (text: string, lang: Lang, rate?: number): Promise<SpeakResult> => {
      const op = ++opRef.current;
      setState("speaking");
      try {
        // The service stops any listening before it speaks.
        return await getService().speak(text, lang, { rate });
      } finally {
        if (opRef.current === op) setState("idle");
      }
    },
    [getService],
  );

  const listen = useCallback(
    async (lang: ListenLanguage): Promise<ListenResult> => {
      const op = ++opRef.current;
      setState("listening");
      try {
        const service = getService();
        // The service cancels and waits out any speech before it listens.
        const result = await service.listen({ kind: "microphone" }, lang);
        if (result.ok) {
          setMicState("granted");
        } else if (result.reason === "blocked") {
          setMicState("blocked");
        } else if (result.reason === "key not set" && service.provider === "wispr") {
          providerPromise = Promise.resolve("browser");
          setProvider("browser");
        } else if (result.reason === "error" || result.reason === "unsupported") {
          void detectMicState().then(setMicState);
        }
        return result;
      } finally {
        if (opRef.current === op) setState("idle");
      }
    },
    [getService],
  );

  const cancel = useCallback((): void => {
    opRef.current++;
    serviceRef.current?.cancel();
    setState("idle");
  }, []);

  const hasVoice = useCallback((lang: Lang): Promise<boolean> => getService().hasVoice(lang), [getService]);

  return { state, micState, provider, speak, listen, cancel, hasVoice };
}
