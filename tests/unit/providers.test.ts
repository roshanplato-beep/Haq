import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_OPENAI_MODEL,
  providerConfig,
  providersStatus,
  resetProviderHealth,
  resolveAnthropicModel,
  resolveLlm,
  resolveOpenAIModel,
  resolveStt,
  type ProviderConfig,
} from "@/config/providers";
import { findVoice } from "@/lib/speech/browser";
import { encodeWav } from "@/lib/speech/wispr";
import { POST as llmFieldPOST } from "../../app/api/llm-field/route";
import { GET as providersGET } from "../../app/api/providers/route";
import { POST as sttPOST } from "../../app/api/stt/route";

const KEY_VARS = [
  "WISPR_API_KEY",
  "ANTHROPIC_API_KEY",
  "OPENAI_API_KEY",
  "ANTHROPIC_MODEL",
  "OPENAI_MODEL",
] as const;

const FAKE_KEY = "test-key-not-real-123";

beforeEach(() => {
  // Blank every provider variable so a developer's real keys never leak into tests.
  for (const name of KEY_VARS) vi.stubEnv(name, "");
  resetProviderHealth();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetProviderHealth();
});

type FetchArgs = [input: string | URL | Request, init?: RequestInit];

function mockFetch(body: unknown, status = 200) {
  const fn = vi.fn(async (..._args: FetchArgs) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }),
  );
  vi.stubGlobal("fetch", fn);
  return fn;
}

function anthropicText(text: string) {
  return {
    id: "msg_test",
    type: "message",
    role: "assistant",
    content: [{ type: "text", text }],
    stop_reason: "end_turn",
  };
}

function llmRequest(body: unknown): Request {
  return new Request("http://localhost/api/llm-field", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function wavRequest(lang: string): Request {
  const wav = encodeWav(new Float32Array(1600), 16_000);
  const form = new FormData();
  form.append("audio", new Blob([wav], { type: "audio/wav" }), "speech.wav");
  form.append("lang", lang);
  return new Request("http://localhost/api/stt", { method: "POST", body: form });
}

function headerOf(init: RequestInit | undefined, name: string): string | null {
  return new Headers(init?.headers).get(name);
}

describe("provider resolution from env", () => {
  it("with no keys uses browser speech, no language model, and reports key not set", () => {
    expect(resolveStt({})).toBe("browser");
    expect(resolveLlm({})).toBe("none");
    expect(providersStatus({})).toEqual({
      stt: { provider: "browser", status: "using browser speech" },
      llm: { provider: "none", status: "key not set" },
      tts: { provider: "browser", status: "using browser speech" },
      chains: { stt: [], tts: [] },
    });
  });

  it("treats blank keys as not set", () => {
    expect(resolveStt({ WISPR_API_KEY: "   " })).toBe("browser");
    expect(resolveLlm({ ANTHROPIC_API_KEY: "", OPENAI_API_KEY: " " })).toBe("none");
  });

  it("uses Wispr when WISPR_API_KEY is set, unverified until a call succeeds", () => {
    expect(resolveStt({ WISPR_API_KEY: FAKE_KEY })).toBe("wispr");
    expect(providersStatus({ WISPR_API_KEY: FAKE_KEY }).stt).toEqual({
      provider: "wispr",
      status: "key set, not yet checked",
    });
  });

  it("config stt: browser overrides a set Wispr key", () => {
    const cfg: ProviderConfig = { ...providerConfig, stt: "browser" };
    expect(resolveStt({ WISPR_API_KEY: FAKE_KEY }, cfg)).toBe("browser");
  });

  it("prefers Anthropic over OpenAI when both are set, unless config says otherwise", () => {
    const both = { ANTHROPIC_API_KEY: FAKE_KEY, OPENAI_API_KEY: FAKE_KEY };
    expect(resolveLlm(both)).toBe("anthropic");
    expect(resolveLlm(both, { ...providerConfig, llm: "openai" })).toBe("openai");
    expect(resolveLlm(both, { ...providerConfig, llm: "none" })).toBe("none");
    expect(resolveLlm({ OPENAI_API_KEY: FAKE_KEY })).toBe("openai");
    expect(resolveLlm({ OPENAI_API_KEY: FAKE_KEY }, { ...providerConfig, llm: "anthropic" })).toBe("none");
    expect(providersStatus(both, { ...providerConfig, llm: "none" }).llm).toEqual({
      provider: "none",
      status: "disabled",
    });
  });

  it("resolves model ids with env overrides", () => {
    expect(resolveAnthropicModel({})).toBe(DEFAULT_ANTHROPIC_MODEL);
    expect(DEFAULT_ANTHROPIC_MODEL).toBe("claude-haiku-5-5");
    expect(resolveAnthropicModel({ ANTHROPIC_MODEL: "claude-other" })).toBe("claude-other");
    expect(resolveOpenAIModel({})).toBe(DEFAULT_OPENAI_MODEL);
    expect(resolveOpenAIModel({ OPENAI_MODEL: "gpt-other" })).toBe("gpt-other");
  });
});

describe("findVoice", () => {
  const voices = [{ lang: "en-US" }, { lang: "hi_IN" }, { lang: "ta-LK" }, { lang: "TA-IN" }];
  it("matches the exact tag case-insensitively, then the base language", () => {
    expect(findVoice(voices, "ta")).toEqual({ lang: "TA-IN" });
    expect(findVoice(voices, "hi")).toEqual({ lang: "hi_IN" });
    expect(findVoice([{ lang: "ta" }], "ta")).toEqual({ lang: "ta" });
  });
  it("never falls back to another language's voice", () => {
    expect(findVoice(voices, "ml")).toBeNull();
    expect(findVoice(voices, "en")).toEqual({ lang: "en-US" });
    expect(findVoice([{ lang: "en-IN" }], "kn")).toBeNull();
  });
});

describe("GET /api/providers", () => {
  it("returns statuses without key values", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", FAKE_KEY);
    const res = providersGET();
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toContain(FAKE_KEY);
    expect(JSON.parse(text)).toEqual({
      stt: { provider: "browser", status: "using browser speech" },
      llm: { provider: "anthropic", status: "key set, not yet checked" },
      tts: { provider: "browser", status: "using browser speech" },
      chains: { stt: [], tts: [] },
    });
  });
});

describe("POST /api/llm-field", () => {
  it("returns 503 key not set with no env", async () => {
    const fetchSpy = mockFetch({});
    const res = await llmFieldPOST(llmRequest({ field: "state", text: "Tamil Nadu", lang: "en" }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "key not set" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns the validated value from a valid Anthropic reply and marks it connected", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", FAKE_KEY);
    const fetchSpy = mockFetch(anthropicText('{"value":"TN"}'));
    const res = await llmFieldPOST(llmRequest({ field: "state", text: "நான் தமிழ்நாட்டில் இருக்கிறேன்", lang: "ta" }));
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ value: "TN" });
    expect(text).not.toContain(FAKE_KEY);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(String(url)).toBe("https://api.anthropic.com/v1/messages");
    expect(headerOf(init, "anthropic-version")).toBe("2026-10-21");
    expect(headerOf(init, "authorization")).toBe(`Bearer ${FAKE_KEY}`);
    const sent: unknown = JSON.parse(String(init?.body));
    expect(sent).toMatchObject({ model: "claude-haiku-5-5", max_tokens: 256 });

    expect(providersStatus(process.env).llm).toEqual({ provider: "anthropic", status: "connected" });
  });

  it("validates month and year", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", FAKE_KEY);
    mockFetch(anthropicText('```json\n{"value":{"month":3,"year":2024}}\n```'));
    const res = await llmFieldPOST(llmRequest({ field: "monthYear", text: "मार्च 2024 में", lang: "hi" }));
    expect(await res.json()).toEqual({ value: { month: 3, year: 2024 } });
  });

  it("returns { value: null } for a value outside the fixed list", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", FAKE_KEY);
    mockFetch(anthropicText('{"value":"MH"}'));
    const res = await llmFieldPOST(llmRequest({ field: "state", text: "Maharashtra", lang: "en" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ value: null });
  });

  it("returns { value: null } for prose, extra keys, or a broken reply", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", FAKE_KEY);
    for (const reply of [
      anthropicText("The state is Tamil Nadu."),
      anthropicText('{"value":"TN","note":"sure"}'),
      { unexpected: true },
    ]) {
      mockFetch(reply);
      const res = await llmFieldPOST(llmRequest({ field: "state", text: "Tamil Nadu", lang: "en" }));
      expect(await res.json()).toEqual({ value: null });
    }
    expect(providersStatus(process.env).llm.status).toBe("last request failed");
  });

  it("returns { value: null } when the provider fails or times out", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", FAKE_KEY);
    mockFetch({ error: { type: "authentication_error" } }, 401);
    let res = await llmFieldPOST(llmRequest({ field: "yesNo", text: "haan", lang: "hi" }));
    expect(await res.json()).toEqual({ value: null });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new DOMException("timed out", "TimeoutError");
      }),
    );
    res = await llmFieldPOST(llmRequest({ field: "yesNo", text: "haan", lang: "hi" }));
    expect(await res.json()).toEqual({ value: null });
    expect(providersStatus(process.env).llm.status).toBe("last request failed");
  });

  it("rejects a name the person did not say", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", FAKE_KEY);
    mockFetch(anthropicText('{"value":"Suresh Kumar"}'));
    let res = await llmFieldPOST(llmRequest({ field: "name", text: "my name is Ramesh Kumar", lang: "en" }));
    expect(await res.json()).toEqual({ value: null });

    mockFetch(anthropicText('{"value":"Ramesh Kumar"}'));
    res = await llmFieldPOST(llmRequest({ field: "name", text: "my name is Ramesh Kumar", lang: "en" }));
    expect(await res.json()).toEqual({ value: "Ramesh Kumar" });
  });

  it("caps input length and rejects bad requests", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", FAKE_KEY);
    const fetchSpy = mockFetch(anthropicText('{"value":true}'));
    let res = await llmFieldPOST(llmRequest({ field: "yesNo", text: "a".repeat(501), lang: "en" }));
    expect(res.status).toBe(400);
    res = await llmFieldPOST(llmRequest({ field: "legalText", text: "x", lang: "en" }));
    expect(res.status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("uses OpenAI Chat Completions when only OPENAI_API_KEY is set", async () => {
    vi.stubEnv("OPENAI_API_KEY", FAKE_KEY);
    const fetchSpy = mockFetch({
      id: "chatcmpl-test",
      object: "chat.completion",
      choices: [{ index: 0, message: { role: "assistant", content: '{"value":false}', refusal: null }, finish_reason: "stop" }],
    });
    const res = await llmFieldPOST(llmRequest({ field: "bpl", text: "illai", lang: "ta" }));
    expect(await res.json()).toEqual({ value: false });
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(String(url)).toBe("https://api.openai.com/v1/chat/completions");
    expect(JSON.parse(String(init?.body))).toMatchObject({
      model: "gpt-6-luna",
      response_format: { type: "json_object" },
    });
  });
});

describe("POST /api/stt", () => {
  it("returns 503 key not set without WISPR_API_KEY", async () => {
    const fetchSpy = mockFetch({});
    const res = await sttPOST(wavRequest("ta"));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "key not set" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("sends base64 WAV with the language to Wispr and returns the text", async () => {
    vi.stubEnv("WISPR_API_KEY", FAKE_KEY);
    const fetchSpy = mockFetch({ id: "550e8400-e29b-41d4-a716-446655440000", text: " வணக்கம் ", detected_language: "ta" });
    const res = await sttPOST(wavRequest("ta"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ text: "வணக்கம்", language: "ta", provider: "wispr" });

    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(String(url)).toBe("https://platform-api.wisprflow.ai/api/v1/dash/api");
    expect(headerOf(init, "authorization")).toBe(`Bearer ${FAKE_KEY}`);
    const sent = JSON.parse(String(init?.body)) as { audio: string; language: string[] };
    expect(sent.language).toEqual(["ta"]);
    expect(Buffer.from(sent.audio, "base64").subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(providersStatus(process.env).stt).toEqual({ provider: "wispr", status: "connected" });
  });

  it('with lang "auto" asks Wispr to detect among the four speaking languages', async () => {
    vi.stubEnv("WISPR_API_KEY", FAKE_KEY);
    const fetchSpy = mockFetch({ id: "550e8400-e29b-41d4-a716-446655440001", text: "मेरी पेंशन रुक गई", detected_language: "hi" });
    const res = await sttPOST(wavRequest("auto"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ text: "मेरी पेंशन रुक गई", language: "hi", provider: "wispr" });
    const [, init] = fetchSpy.mock.calls[0] ?? [];
    const sent = JSON.parse(String(init?.body)) as { language: string[] };
    expect(sent.language).toEqual(["ta", "hi", "te", "en"]);
  });

  it("rejects non-WAV audio and unknown languages", async () => {
    vi.stubEnv("WISPR_API_KEY", FAKE_KEY);
    const fetchSpy = mockFetch({ text: "x" });
    const form = new FormData();
    form.append("audio", new Blob([new Uint8Array(100)], { type: "audio/webm" }), "a.webm");
    form.append("lang", "ta");
    let res = await sttPOST(new Request("http://localhost/api/stt", { method: "POST", body: form }));
    expect(res.status).toBe(400);
    res = await sttPOST(wavRequest("fr"));
    expect(res.status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("reports a Wispr failure without passing details through", async () => {
    vi.stubEnv("WISPR_API_KEY", FAKE_KEY);
    mockFetch({ detail: "Error running inference" }, 500);
    const res = await sttPOST(wavRequest("hi"));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ status: "error", reason: "every speech service failed" });
    expect(providersStatus(process.env).stt.status).toBe("last request failed");
  });
});
