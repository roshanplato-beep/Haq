import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSpeechService } from "@/lib/speech";
import type { AudioInput, ListenLanguage, ListenResult, SpeakResult, SpeechService } from "@/lib/speech/types";
import type { Lang } from "@/lib/types";

/** A stand-in for the browser's <audio>: "plays" by ending soon after play(). */
class FakeAudio {
  static played: string[] = [];
  static failNext = false;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  playbackRate = 1;
  paused = false;
  constructor(public src: string) {}
  play(): Promise<void> {
    if (FakeAudio.failNext) {
      FakeAudio.failNext = false;
      return Promise.reject(new Error("NotAllowedError"));
    }
    FakeAudio.played.push(this.src);
    setTimeout(() => {
      if (!this.paused) this.onended?.();
    }, 5);
    return Promise.resolve();
  }
  pause(): void {
    this.paused = true;
  }
}

/** A stand-in for the browser speech service, recording what it was asked to do. */
class FakeInner implements SpeechService {
  readonly provider = "browser" as const;
  log: string[] = [];
  listen(_audio: AudioInput, language: ListenLanguage): Promise<ListenResult> {
    this.log.push(`listen:${language}`);
    return Promise.resolve({ ok: true, text: "yes" });
  }
  speak(text: string, language: Lang): Promise<SpeakResult> {
    this.log.push(`browser-speak:${language}:${text}`);
    return Promise.resolve({ spoken: true });
  }
  cancel(): void {
    this.log.push("cancel");
  }
  hasVoice(): Promise<boolean> {
    return Promise.resolve(false);
  }
}

let urlCount = 0;
beforeEach(() => {
  FakeAudio.played = [];
  FakeAudio.failNext = false;
  vi.stubGlobal("window", {});
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("URL", Object.assign(Object.create(URL), { createObjectURL: () => `blob:clip-${++urlCount}`, revokeObjectURL: () => undefined }));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

function mockTts(ok: boolean) {
  const fn = vi.fn(async () =>
    ok
      ? new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { "Content-Type": "audio/mpeg" } })
      : new Response(JSON.stringify({ status: "key not set" }), { status: 503, headers: { "Content-Type": "application/json" } }),
  );
  vi.stubGlobal("fetch", fn);
  return fn;
}

/** createSpeechService builds its own inner service; swap in the fake to observe it. */
function serviceWith(inner: FakeInner): SpeechService {
  const svc = createSpeechService("browser", true) as unknown as { inner: SpeechService };
  Object.defineProperty(svc, "inner", { value: inner });
  return svc as unknown as SpeechService;
}

describe("speaking with the ElevenLabs voice", () => {
  it("plays the natural voice and does not use the computer's voice", async () => {
    const fetchSpy = mockTts(true);
    const inner = new FakeInner();
    const r = await serviceWith(inner).speak("உங்கள் பெயர் என்ன?", "ta");
    expect(r).toEqual({ spoken: true });
    expect(FakeAudio.played).toHaveLength(1);
    expect(inner.log.some((l) => l.startsWith("browser-speak"))).toBe(false);
    const call = fetchSpy.mock.calls[0] as unknown as [string, RequestInit] | undefined;
    expect(call?.[0]).toBe("/api/tts");
    expect(JSON.parse(String(call?.[1].body))).toEqual({ text: "உங்கள் பெயர் என்ன?", lang: "ta" });
  });

  it("asks the server once for a repeated question (cached clip)", async () => {
    const fetchSpy = mockTts(true);
    const svc = serviceWith(new FakeInner());
    await svc.speak("एक ही सवाल", "hi");
    await svc.speak("एक ही सवाल", "hi");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(FakeAudio.played).toHaveLength(2);
  });

  it("falls back to the computer's voice when the voice service gives nothing", async () => {
    mockTts(false);
    const inner = new FakeInner();
    const r = await serviceWith(inner).speak("What is your name?", "en");
    expect(r).toEqual({ spoken: true });
    expect(inner.log).toContain("browser-speak:en:What is your name?");
  });

  it("falls back when the browser refuses to play audio", async () => {
    mockTts(true);
    FakeAudio.failNext = true;
    const inner = new FakeInner();
    await serviceWith(inner).speak("Another question", "en");
    expect(inner.log).toContain("browser-speak:en:Another question");
  });

  it("never listens while speaking: listening stops the clip first", async () => {
    mockTts(true);
    const inner = new FakeInner();
    const svc = serviceWith(inner);
    const speaking = svc.speak("A long question that is still playing", "en");
    await new Promise((r) => setTimeout(r, 1));
    await svc.listen({ kind: "microphone" }, "en");
    expect(await speaking).toEqual({ spoken: false, reason: "interrupted" });
    expect(inner.log).toContain("listen:en");
  });
});
