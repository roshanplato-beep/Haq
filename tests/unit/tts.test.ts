import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as ttsPOST } from "../../app/api/tts/route";
import { providersStatus, resetProviderHealth, resolveTts } from "@/config/providers";

const FAKE_KEY = "test-elevenlabs-key-not-real";
const MP3 = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00, 0x00]); // "ID3" header bytes

function ttsRequest(body: unknown): Request {
  return new Request("http://localhost/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.stubEnv("ELEVENLABS_API_KEY", "");
  vi.stubEnv("ELEVENLABS_VOICE_ID", "");
  vi.stubEnv("ELEVENLABS_MODEL", "");
  resetProviderHealth();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  resetProviderHealth();
});

describe("ElevenLabs voice: provider choice", () => {
  it("uses the browser's voices when no key is set", () => {
    expect(resolveTts({})).toBe("browser");
    expect(providersStatus({}).tts).toEqual({ provider: "browser", status: "using browser speech" });
  });
  it("uses ElevenLabs when its key is set, reported honestly until a request succeeds", () => {
    expect(resolveTts({ ELEVENLABS_API_KEY: FAKE_KEY })).toBe("elevenlabs");
    expect(providersStatus({ ELEVENLABS_API_KEY: FAKE_KEY }).tts).toEqual({ provider: "elevenlabs", status: "key set, not yet checked" });
  });
  it("a blank key counts as not set", () => {
    expect(resolveTts({ ELEVENLABS_API_KEY: "   " })).toBe("browser");
  });
});

describe("POST /api/tts", () => {
  it("without a key says so and calls nothing", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const res = await ttsPOST(ttsRequest({ text: "வணக்கம்", lang: "ta" }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "key not set" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("sends the text, model and language to ElevenLabs and returns the audio", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", FAKE_KEY);
    const fetchSpy = vi.fn(async () => new Response(MP3, { status: 200, headers: { "Content-Type": "audio/mpeg" } }));
    vi.stubGlobal("fetch", fetchSpy);
    const res = await ttsPOST(ttsRequest({ text: "நீங்கள் எந்த மாநிலத்தில் இருக்கிறீர்கள்?", lang: "ta" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("audio/mpeg");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(MP3);

    const call = fetchSpy.mock.calls[0] as unknown as [string, RequestInit] | undefined;
    expect(call?.[0]).toBe("https://api.elevenlabs.io/v1/text-to-speech/JBFqnCBsd6RMkjVDRZzb/stream?output_format=mp3_44100_128");
    const headers = new Headers(call?.[1].headers);
    expect(headers.get("xi-api-key")).toBe(FAKE_KEY);
    expect(JSON.parse(String(call?.[1].body))).toEqual({
      text: "நீங்கள் எந்த மாநிலத்தில் இருக்கிறீர்கள்?",
      model_id: "eleven_v4",
      language_code: "ta",
    });
    expect(providersStatus(process.env).tts).toEqual({ provider: "elevenlabs", status: "connected" });
  });

  it("uses the voice and model chosen in the environment", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", FAKE_KEY);
    vi.stubEnv("ELEVENLABS_VOICE_ID", "myVoice123");
    vi.stubEnv("ELEVENLABS_MODEL", "eleven_v3");
    const fetchSpy = vi.fn(async () => new Response(MP3, { status: 200, headers: { "Content-Type": "audio/mpeg" } }));
    vi.stubGlobal("fetch", fetchSpy);
    await ttsPOST(ttsRequest({ text: "नमस्ते", lang: "hi" }));
    const call = fetchSpy.mock.calls[0] as unknown as [string, RequestInit] | undefined;
    expect(call?.[0]).toContain("/v1/text-to-speech/myVoice123/stream");
    expect(JSON.parse(String(call?.[1].body)).model_id).toBe("eleven_v3");
  });

  it("a rejected key is reported, and the key never appears in the reply", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", FAKE_KEY);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })));
    const res = await ttsPOST(ttsRequest({ text: "Hello", lang: "en" }));
    expect(res.status).toBe(502);
    const text = await res.text();
    expect(text).toContain("voice service rejected the key");
    expect(text).not.toContain(FAKE_KEY);
    expect(providersStatus(process.env).tts.status).toBe("last request failed");
  });

  it("rejects bad input without calling ElevenLabs", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", FAKE_KEY);
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    for (const body of [{ text: "", lang: "ta" }, { text: "hi", lang: "xx" }, { text: "x".repeat(3000), lang: "en" }]) {
      expect((await ttsPOST(ttsRequest(body))).status).toBe(400);
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("an unreachable service is reported as an error", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", FAKE_KEY);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("network down"); }));
    const res = await ttsPOST(ttsRequest({ text: "Hello", lang: "en" }));
    expect(res.status).toBe(502);
    expect((await res.json()).reason).toBe("voice service unreachable");
  });
});
