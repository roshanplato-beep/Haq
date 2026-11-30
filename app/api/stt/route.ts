/**
 * POST /api/stt — multipart form: `audio` (16 kHz mono WAV file) and `lang` (a language code,
 * or "auto" to detect which of Haq's speaking languages was used).
 *
 * Listening services are tried in order (Wispr Flow, Gemini, Sarvam by default; STT_ORDER
 * changes it), using only those whose key is set. The first that hears words answers; a
 * service that fails or errors hands over to the next. The provider calls follow each
 * provider's official docs: see src/lib/server/speechProviders.ts.
 *   200 → { text, language?, provider }    503 → { status: "key not set" }    502 → all failed
 */
import { z } from "zod";
import { LANGS } from "@/lib/types";
import {
  providerConfig,
  recordProviderResult,
  resolveGeminiModels,
  resolveSttChain,
  sttKeyFor,
  type RemoteStt,
} from "@/config/providers";
import { transcribeGemini, transcribeSarvam, transcribeWispr, type Heard, type ListenLang } from "@/lib/server/speechProviders";

export const dynamic = "force-dynamic";

/** Our client sends at most 20 s of 16 kHz 16-bit mono (~640 KB). */
const MAX_AUDIO_BYTES = 2 * 1024 * 1024;

const LangSchema = z.union([z.enum(LANGS), z.literal("auto")]);

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function isWav(bytes: Uint8Array): boolean {
  if (bytes.length < 44) return false;
  const tag = (o: number): string => String.fromCharCode(bytes[o] ?? 0, bytes[o + 1] ?? 0, bytes[o + 2] ?? 0, bytes[o + 3] ?? 0);
  return tag(0) === "RIFF" && tag(8) === "WAVE";
}

async function transcribeWith(p: RemoteStt, key: string, wav: Uint8Array, lang: ListenLang): Promise<Heard | null> {
  switch (p) {
    case "wispr":
      return transcribeWispr(key, wav, lang);
    case "gemini":
      return transcribeGemini(key, resolveGeminiModels(process.env), wav, lang);
    case "sarvam":
      return transcribeSarvam(key, wav, lang);
  }
}

export async function POST(req: Request): Promise<Response> {
  const env = process.env;
  const chain = resolveSttChain(env, providerConfig);
  if (chain.length === 0) return json({ status: "key not set" }, 503);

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
  const wav = new Uint8Array(await audio.arrayBuffer());
  if (!isWav(wav)) return json({ status: "bad request", reason: "audio must be WAV" }, 400);

  let silence = false;
  for (const p of chain) {
    const key = sttKeyFor(env, p);
    if (key === null) continue;
    let result: Heard | null = null;
    try {
      result = await transcribeWith(p, key, wav, lang.data);
    } catch {
      result = null;
    }
    if (result === null) {
      recordProviderResult(p, false);
      continue;
    }
    recordProviderResult(p, true);
    if (result.text.length === 0) {
      // The service worked but heard nothing; another one will not hear more.
      silence = true;
      break;
    }
    return json({ ...result, provider: p });
  }
  if (silence) return json({ text: "", provider: chain[0] });
  return json({ status: "error", reason: "every speech service failed" }, 502);
}
