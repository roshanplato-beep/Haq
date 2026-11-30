import { FormAskReplySchema, FormReadingSchema, IMAGE_TYPES, type FormAskReply, type FormField, type FormReading, type ImageType } from "@/lib/form";
import type { Lang } from "@/lib/types";

export type ReadResult =
  | { kind: "form"; form: FormReading }
  | { kind: "notForm" }
  | { kind: "keyNotSet" }
  | { kind: "failed" };

/** The longest side of the photo sent for reading: enough for printed text, small to send. */
const MAX_SIDE = 1600;
const JPEG_QUALITY = 0.85;

export interface PhotoData {
  data: string;
  mime: ImageType;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(binary);
}

function isImageType(type: string): type is ImageType {
  return (IMAGE_TYPES as readonly string[]).includes(type);
}

/** Shrink a phone photo to a JPEG of at most 1600 px; the original if the browser cannot. */
export async function preparePhoto(file: Blob): Promise<PhotoData | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
    if (!blob) throw new Error("no jpeg");
    return { data: toBase64(new Uint8Array(await blob.arrayBuffer())), mime: "image/jpeg" };
  } catch {
    if (!isImageType(file.type) || file.size > 6_000_000) return null;
    return { data: toBase64(new Uint8Array(await file.arrayBuffer())), mime: file.type };
  }
}

/** Ask Gemini (server side) to read the form and explain it in `lang`. */
export async function readFormPhoto(lang: Lang, photo: PhotoData): Promise<ReadResult> {
  try {
    const res = await fetch("/api/form", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "read", lang, image: photo.data, mime: photo.mime }),
    });
    if (res.status === 503) return { kind: "keyNotSet" };
    if (!res.ok) return { kind: "failed" };
    const body = (await res.json()) as { kind?: unknown; form?: unknown };
    if (body.kind === "notForm") return { kind: "notForm" };
    const form = FormReadingSchema.safeParse(body.form);
    return body.kind === "form" && form.success ? { kind: "form", form: form.data } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

/** What the person meant for the current box. Null when the brain cannot be reached. */
export async function askForm(lang: Lang, title: string, field: FormField, said: string): Promise<FormAskReply | null> {
  try {
    const res = await fetch("/api/form", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "ask", lang, title, field, said }),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { status?: unknown };
    if (body.status === "brain unavailable") return null;
    const parsed = FormAskReplySchema.safeParse(body);
    return parsed.success ? parsed.data : { kind: "other" };
  } catch {
    return null;
  }
}
