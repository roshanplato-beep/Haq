/**
 * POST /api/stt — multipart form: `audio` (16 kHz mono WAV file) and `lang`.
 *
 * Calls Wispr Flow's REST API as documented at
 * https://api-docs.wisprflow.ai/rest_api_transcribe (read 2026-11-30):
 *   POST https://platform-api.wisprflow.ai/api/v1/dash/api
 *   Authorization: Bearer <API key>
 *   JSON { audio: base64 16 kHz WAV, language: [ISO 639-1 code], context: {...} }
 *   200 → { id, text, detected_language, total_time, generated_tokens }
 */
import { z } from "zod";
import { LANGS } from "@/lib/types";
import { providerConfig, recordProviderResult, resolveStt, wisprKey } from "@/config/providers";

export const dynamic = "force-dynamic";

const WISPR_URL = "https://platform-api.wisprflow.ai/api/v1/dash/api";
/** Our client sends at most 20 s of 16 kHz 16-bit mono (~640 KB). Wispr's own limit is 25 MB. */
const MAX_AUDIO_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 15_000;

const LangSchema = z.enum(LANGS);
const WisprResponse = z.object({ text: z.string() });

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function isWav(bytes: Uint8Array): boolean {
  if (bytes.length < 44) return false;
  const tag = (o: number): string => String.fromCharCode(bytes[o] ?? 0, bytes[o + 1] ?? 0, bytes[o + 2] ?? 0, bytes[o + 3] ?? 0);
  return tag(0) === "RIFF" && tag(8) === "WAVE";
}

export async function POST(req: Request): Promise<Response> {
  const env = process.env;
  const key = wisprKey(env);
  if (key === null) return json({ status: "key not set" }, 503);
  if (resolveStt(env, providerConfig) !== "wispr") return json({ status: "disabled" }, 503);

  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > MAX_AUDIO_BYTES + 64 * 1024) return json({ status: "bad request", reason: "audio too long" }, 413);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json({ status: "bad request", reason: "expected multipart form data" }, 400);
  }
  const lang = LangSchema.safeParse(form.get("lang"));
  if (!lang.success) return json({ status: "bad request", reason: "unknown language" }, 400);
  const audio = form.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) {
    return json({ status: "bad request", reason: "missing audio" }, 400);
  }
  if (audio.size > MAX_AUDIO_BYTES) return json({ status: "bad request", reason: "audio too long" }, 413);
  const bytes = new Uint8Array(await audio.arrayBuffer());
  if (!isWav(bytes)) return json({ status: "bad request", reason: "audio must be WAV" }, 400);

  let upstream: Response;
  try {
    upstream = await fetch(WISPR_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        audio: Buffer.from(bytes).toString("base64"),
        language: [lang.data],
        context: { app: { type: "other" } },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    recordProviderResult("wispr", false);
    return json({ status: "error", reason: "speech service did not answer" }, 502);
  }

  if (!upstream.ok) {
    recordProviderResult("wispr", false);
    const reason = upstream.status === 401 ? "speech service rejected the key" : "speech service error";
    return json({ status: "error", reason }, 502);
  }
  const parsed = WisprResponse.safeParse(await upstream.json().catch(() => null));
  if (!parsed.success) {
    recordProviderResult("wispr", false);
    return json({ status: "error", reason: "unexpected reply from speech service" }, 502);
  }
  recordProviderResult("wispr", true);
  return json({ text: parsed.data.text.trim() });
}
