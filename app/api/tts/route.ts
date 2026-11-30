/**
 * POST /api/tts — JSON { text, lang } → audio/mpeg in a natural voice.
 *
 * Voices are tried in order, using only those whose key is set: ElevenLabs (eleven_v4), then
 * Sarvam Bulbul v3 (a voice made for Indian languages). The first that returns audio answers;
 * a failure hands over to the next. Only Haq's own fixed text is sent (questions, the
 * read-back, reminders). Keys never leave the server. Provider calls follow the official docs:
 * see src/lib/server/speechProviders.ts.
 *   200 → audio/mpeg (header X-Voice-Provider)   503 → { status: "key not set" }   502 → all failed
 */
import { z } from "zod";
import { LANGS } from "@/lib/types";
import {
  elevenlabsKey,
  providerConfig,
  recordProviderResult,
  resolveElevenlabsModel,
  resolveElevenlabsVoice,
  resolveSarvamSpeaker,
  resolveTtsChain,
  sarvamKey,
} from "@/config/providers";
import { speakElevenlabs, speakSarvam } from "@/lib/server/speechProviders";

export const dynamic = "force-dynamic";

const MAX_TEXT_CHARS = 2500;

const RequestSchema = z.object({
  text: z.string().trim().min(1).max(MAX_TEXT_CHARS),
  lang: z.enum(LANGS),
});

function json(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request): Promise<Response> {
  const env = process.env;
  const chain = resolveTtsChain(env, providerConfig);
  if (chain.length === 0) return json({ status: "key not set" }, 503);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ status: "bad request" }, 400);
  }
  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) return json({ status: "bad request" }, 400);
  const { text, lang } = parsed.data;

  let allUnreachable = true;
  for (const p of chain) {
    let unreachable = false;
    let audio: ArrayBuffer | null = null;
    try {
      if (p === "elevenlabs") {
        const key = elevenlabsKey(env);
        if (key) audio = await speakElevenlabs(key, resolveElevenlabsVoice(env), resolveElevenlabsModel(env), text, lang);
      } else {
        const key = sarvamKey(env);
        if (key) audio = await speakSarvam(key, resolveSarvamSpeaker(env, lang), text, lang);
      }
    } catch {
      unreachable = true;
      audio = null;
    }
    if (audio) {
      recordProviderResult(p, true);
      return new Response(audio, {
        status: 200,
        headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store", "X-Voice-Provider": p },
      });
    }
    recordProviderResult(p, false);
    if (!unreachable) allUnreachable = false;
  }
  const reason = allUnreachable ? "voice service unreachable" : "every voice service failed";
  return json({ status: "error", reason }, 502);
}
