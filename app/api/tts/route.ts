/**
 * POST /api/tts — JSON { text, lang } → audio/mpeg, spoken by ElevenLabs.
 *
 * As documented in ElevenLabs' API reference (read 2026-11-30):
 *   POST https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/stream?output_format=mp3_44100_128
 *   Header xi-api-key: <key>
 *   JSON { text, model_id, language_code }  (language_code is ISO 639-1)
 * Only Haq's own fixed text is sent (questions, the read-back of the document, reminders).
 * The key never leaves the server. Without a key: 503 { status: "key not set" }.
 */
import { z } from "zod";
import { LANGS } from "@/lib/types";
import {
  elevenlabsKey,
  providerConfig,
  recordProviderResult,
  resolveElevenlabsModel,
  resolveElevenlabsVoice,
  resolveTts,
} from "@/config/providers";

export const dynamic = "force-dynamic";

const MAX_TEXT_CHARS = 2500;
const TIMEOUT_MS = 25_000;

const RequestSchema = z.object({
  text: z.string().trim().min(1).max(MAX_TEXT_CHARS),
  lang: z.enum(LANGS),
});

function json(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request): Promise<Response> {
  const env = process.env;
  const key = elevenlabsKey(env);
  if (key === null) return json({ status: "key not set" }, 503);
  if (resolveTts(env, providerConfig) !== "elevenlabs") return json({ status: "disabled" }, 503);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ status: "bad request" }, 400);
  }
  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) return json({ status: "bad request" }, 400);
  const { text, lang } = parsed.data;

  const voice = encodeURIComponent(resolveElevenlabsVoice(env));
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${voice}/stream?output_format=mp3_44100_128`;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({ text, model_id: resolveElevenlabsModel(env), language_code: lang }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      recordProviderResult("elevenlabs", false);
      const reason = res.status === 401 ? "voice service rejected the key" : "voice service error";
      return json({ status: "error", reason, code: res.status }, 502);
    }
    const audio = await res.arrayBuffer();
    if (audio.byteLength === 0) {
      recordProviderResult("elevenlabs", false);
      return json({ status: "error", reason: "empty audio" }, 502);
    }
    recordProviderResult("elevenlabs", true);
    return new Response(audio, { status: 200, headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
  } catch {
    recordProviderResult("elevenlabs", false);
    return json({ status: "error", reason: "voice service unreachable" }, 502);
  }
}
