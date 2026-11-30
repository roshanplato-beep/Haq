import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as sttPOST } from "../../app/api/stt/route";
import { POST as ttsPOST } from "../../app/api/tts/route";
import { POST as llmPOST } from "../../app/api/llm-field/route";
import { encodeWav } from "@/lib/speech/wispr";
import { providersStatus, resetProviderHealth, resolveLlm, resolveSttChain, resolveTtsChain } from "@/config/providers";

const KEYS = ["WISPR_API_KEY", "GEMINI_API_KEY", "SARVAM_API_KEY", "ELEVENLABS_API_KEY", "ANTHROPIC_API_KEY", "OPENAI_API_KEY", "STT_ORDER", "GEMINI_MODEL", "SARVAM_SPEAKER"];

beforeEach(() => {
  for (const k of KEYS) vi.stubEnv(k, "");
  resetProviderHealth();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  resetProviderHealth();
});

function wavRequest(lang: string): Request {
  const form = new FormData();
  form.append("audio", new Blob([encodeWav(new Float32Array(1600), 16_000)], { type: "audio/wav" }), "speech.wav");
  form.append("lang", lang);
  return new Request("http://localhost/api/stt", { method: "POST", body: form });
}

const jsonReply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const geminiReply = (text: string) => jsonReply({ candidates: [{ content: { parts: [{ text }] } }] });
type Call = [string, RequestInit];
const calls = (spy: ReturnType<typeof vi.fn>) => spy.mock.calls as unknown as Call[];

describe("which services are used", () => {
  it("listening: Wispr, Sarvam, Gemini in that order, only with keys", () => {
    expect(resolveSttChain({})).toEqual([]);
    expect(resolveSttChain({ SARVAM_API_KEY: "s", GEMINI_API_KEY: "g" })).toEqual(["sarvam", "gemini"]);
    expect(resolveSttChain({ SARVAM_API_KEY: "s", GEMINI_API_KEY: "g", WISPR_API_KEY: "w" })).toEqual(["wispr", "sarvam", "gemini"]);
    expect(resolveSttChain({ SARVAM_API_KEY: "s", GEMINI_API_KEY: "g", STT_ORDER: "gemini, sarvam" })).toEqual(["gemini", "sarvam"]);
  });
  it("speaking: ElevenLabs, then Sarvam", () => {
    expect(resolveTtsChain({ SARVAM_API_KEY: "s" })).toEqual(["sarvam"]);
    expect(resolveTtsChain({ SARVAM_API_KEY: "s", ELEVENLABS_API_KEY: "e" })).toEqual(["elevenlabs", "sarvam"]);
  });
  it("understanding: Anthropic, then Gemini, then OpenAI", () => {
    expect(resolveLlm({ GEMINI_API_KEY: "g", OPENAI_API_KEY: "o" })).toBe("gemini");
    expect(resolveLlm({ GEMINI_API_KEY: "g", ANTHROPIC_API_KEY: "a" })).toBe("anthropic");
  });
  it("settings list every chain and never a key", () => {
    const st = providersStatus({ GEMINI_API_KEY: "secret-g", SARVAM_API_KEY: "secret-s" });
    expect(st.chains).toEqual({ stt: ["sarvam", "gemini"], tts: ["sarvam"] });
    expect(st.stt.provider).toBe("sarvam");
    expect(st.tts.provider).toBe("sarvam");
    expect(JSON.stringify(st)).not.toMatch(/secret/);
  });
});

describe("listening through Gemini and Sarvam", () => {
  it("Gemini: inline WAV, JSON answer with the detected language", async () => {
    vi.stubEnv("GEMINI_API_KEY", "g-key");
    const spy = vi.fn(async () => geminiReply('{"transcript":"என் ஓய்வூதியம் நின்றுவிட்டது","language":"ta"}'));
    vi.stubGlobal("fetch", spy);
    const res = await sttPOST(wavRequest("auto"));
    expect(await res.json()).toEqual({ text: "என் ஓய்வூதியம் நின்றுவிட்டது", language: "ta", provider: "gemini" });
    const [url, init] = calls(spy)[0] ?? ["", {}];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
    expect(new Headers(init.headers).get("x-goog-api-key")).toBe("g-key");
    const sent = JSON.parse(String(init.body));
    expect(sent.contents[0].parts[1].inline_data.mime_type).toBe("audio/wav");
    expect(sent.generation_config.response_mime_type).toBe("application/json");
  });

  it("Sarvam: saaras:v4, language detection with 'unknown', BCP-47 code mapped back", async () => {
    vi.stubEnv("SARVAM_API_KEY", "s-key");
    const spy = vi.fn(async () => jsonReply({ request_id: "r1", transcript: "मेरी पेंशन रुक गई", language_code: "hi-IN", language_probability: 0.97 }));
    vi.stubGlobal("fetch", spy);
    const res = await sttPOST(wavRequest("auto"));
    expect(await res.json()).toEqual({ text: "मेरी पेंशन रुक गई", language: "hi", provider: "sarvam" });
    const [url, init] = calls(spy)[0] ?? ["", {}];
    expect(url).toBe("https://api.sarvam.ai/speech-to-text");
    expect(new Headers(init.headers).get("api-subscription-key")).toBe("s-key");
    const form = init.body as FormData;
    expect(form.get("model")).toBe("saaras:v4");
    expect(form.get("language_code")).toBe("unknown");
    expect(form.get("file")).toBeInstanceOf(Blob);
  });

  it("Sarvam is told the language once it is known", async () => {
    vi.stubEnv("SARVAM_API_KEY", "s-key");
    const spy = vi.fn(async () => jsonReply({ transcript: "తెలంగాణ", language_code: null }));
    vi.stubGlobal("fetch", spy);
    await sttPOST(wavRequest("te"));
    expect((calls(spy)[0]?.[1].body as FormData).get("language_code")).toBe("te-IN");
  });

  it("falls back: Wispr fails, Sarvam fails, Gemini answers", async () => {
    vi.stubEnv("WISPR_API_KEY", "w");
    vi.stubEnv("GEMINI_API_KEY", "g");
    vi.stubEnv("SARVAM_API_KEY", "s");
    const spy = vi.fn(async (url: string) =>
      url.includes("generativelanguage")
        ? geminiReply('{"transcript":"Tamil Nadu","language":"en"}')
        : jsonReply({ error: "busy" }, 503),
    );
    vi.stubGlobal("fetch", spy);
    const res = await sttPOST(wavRequest("en"));
    expect(await res.json()).toEqual({ text: "Tamil Nadu", language: "en", provider: "gemini" });
    // Wispr once, Sarvam once, then Gemini's first model.
    expect(spy).toHaveBeenCalledTimes(3);
    expect(providersStatus(process.env).stt).toEqual({ provider: "wispr", status: "last request failed" });
  });

  it("silence is reported as no words, not as an error", async () => {
    vi.stubEnv("GEMINI_API_KEY", "g");
    vi.stubGlobal("fetch", vi.fn(async () => geminiReply('{"transcript":"","language":"other"}')));
    const res = await sttPOST(wavRequest("auto"));
    expect(res.status).toBe(200);
    expect((await res.json()).text).toBe("");
  });

  it("all failing gives one clear error", async () => {
    vi.stubEnv("GEMINI_API_KEY", "g");
    vi.stubEnv("SARVAM_API_KEY", "s");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    const res = await sttPOST(wavRequest("auto"));
    expect(res.status).toBe(502);
    expect((await res.json()).reason).toBe("every speech service failed");
  });
});

it("a busy Gemini model hands over to the backup model", async () => {
  vi.stubEnv("GEMINI_API_KEY", "g");
  const spy = vi.fn(async (url: string) =>
    url.includes("gemini-3.5-flash-lite") ? jsonReply({ error: { status: "UNAVAILABLE" } }, 503) : geminiReply('{"transcript":"हाँ","language":"hi"}'),
  );
  vi.stubGlobal("fetch", spy);
  const res = await sttPOST(wavRequest("hi"));
  expect(await res.json()).toEqual({ text: "हाँ", language: "hi", provider: "gemini" });
  expect(calls(spy)[1]?.[0]).toContain("/models/gemini-flash-lite-latest:generateContent");
});

describe("speaking through Sarvam Bulbul", () => {
  it("bulbul:v3, the recommended voice for the language, MP3 decoded from base64", async () => {
    vi.stubEnv("SARVAM_API_KEY", "s-key");
    const mp3 = Buffer.from([0x49, 0x44, 0x33, 1, 2, 3]);
    const spy = vi.fn(async () => jsonReply({ request_id: "r", audios: [mp3.toString("base64")] }));
    vi.stubGlobal("fetch", spy);
    const res = await ttsPOST(new Request("http://x/api/tts", { method: "POST", body: JSON.stringify({ text: "வணக்கம்", lang: "ta" }) }));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("audio/mpeg");
    expect(res.headers.get("X-Voice-Provider")).toBe("sarvam");
    expect(Buffer.from(await res.arrayBuffer())).toEqual(mp3);
    const [url, init] = calls(spy)[0] ?? ["", {}];
    expect(url).toBe("https://api.sarvam.ai/text-to-speech");
    expect(JSON.parse(String(init.body))).toEqual({
      text: "வணக்கம்",
      language_code: "ta-IN",
      model: "bulbul:v3",
      speaker: "ishita",
      output_audio_codec: "mp3",
    });
  });

  it("ElevenLabs failing hands the line to Sarvam", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", "e");
    vi.stubEnv("SARVAM_API_KEY", "s");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.includes("elevenlabs") ? new Response("{}", { status: 429 }) : jsonReply({ audios: [Buffer.from([1, 2]).toString("base64")] }),
      ),
    );
    const res = await ttsPOST(new Request("http://x/api/tts", { method: "POST", body: JSON.stringify({ text: "नमस्ते", lang: "hi" }) }));
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Voice-Provider")).toBe("sarvam");
  });
});

describe("understanding one field through Gemini", () => {
  it("returns the checked value", async () => {
    vi.stubEnv("GEMINI_API_KEY", "g-key");
    const spy = vi.fn(async () => geminiReply('{"value":"TN"}'));
    vi.stubGlobal("fetch", spy);
    const res = await llmPOST(new Request("http://x/api/llm-field", { method: "POST", body: JSON.stringify({ field: "state", text: "naan Madurai la irukken", lang: "ta" }) }));
    expect(await res.json()).toEqual({ value: "TN" });
    expect(calls(spy)[0]?.[0]).toContain(":generateContent");
  });
  it("an invalid answer is rejected", async () => {
    vi.stubEnv("GEMINI_API_KEY", "g-key");
    vi.stubGlobal("fetch", vi.fn(async () => geminiReply('{"value":"Atlantis"}')));
    const res = await llmPOST(new Request("http://x/api/llm-field", { method: "POST", body: JSON.stringify({ field: "state", text: "somewhere", lang: "en" }) }));
    expect(await res.json()).toEqual({ value: null });
  });
});
