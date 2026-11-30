import { z } from "zod";
import { fill } from "@/lib/fill";
import { tpl } from "@/lib/templates";
import type { Lang } from "@/lib/types";

/**
 * Reading any paper form from a photo, explaining it and helping fill it, one box at a time.
 * Gemini reads the photo and explains each box in the person's language; the person says what
 * to write. Haq never decides what to write: every value is the person's own answer.
 */

/** write: free text; tick: pick a printed option; sign: signature or thumb mark; photo: paste a photo. */
export const FIELD_KINDS = ["write", "tick", "date", "number", "sign", "photo"] as const;
export type FieldKind = (typeof FIELD_KINDS)[number];

/** Boxes the person does by hand; Haq explains them but asks nothing. */
export const SELF_KINDS: readonly FieldKind[] = ["sign", "photo"];

export const FormFieldSchema = z.object({
  label: z.string().trim().min(1).max(200),
  explain: z.string().trim().min(1).max(400),
  kind: z.enum(FIELD_KINDS).catch("write"),
  options: z.array(z.string().trim().min(1).max(100)).max(12).optional(),
});
export type FormField = z.infer<typeof FormFieldSchema>;

export const FormReadingSchema = z.object({
  title: z.string().trim().min(1).max(200),
  summary: z.string().trim().min(1).max(800),
  fields: z.array(FormFieldSchema).min(1).max(60),
  documents: z.array(z.string().trim().min(1).max(200)).max(20).catch([]),
});
export type FormReading = z.infer<typeof FormReadingSchema>;

/** What the person said about the current box, as understood by Gemini. */
export const FormAskReplySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("answer"), value: z.string().trim().min(1).max(300) }),
  z.object({ kind: z.literal("question"), reply: z.string().trim().min(1).max(700) }),
  z.object({ kind: z.literal("skip") }),
  z.object({ kind: z.literal("back") }),
  z.object({ kind: z.literal("other") }),
]);
export type FormAskReply = z.infer<typeof FormAskReplySchema>;

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];

/** Progress through the form: the box being filled and what the person said for each. */
export interface FormFill {
  form: FormReading;
  index: number;
  /** null: left blank (or done by hand, for signature and photo boxes). */
  answers: (string | null)[];
}

export function startFill(form: FormReading): FormFill {
  return { form, index: 0, answers: form.fields.map(() => null) };
}

export function isSelfField(field: FormField): boolean {
  return SELF_KINDS.includes(field.kind);
}

/** A label as said aloud: without the printed number ("1.", "(a)") and the colon or dashes. */
export function spokenLabel(label: string): string {
  const s = label.replace(/^\s*(\(?[0-9]{1,3}[a-z]?[.):]|\(?[a-z][.)])\s*/i, "").replace(/[\s:：_\-–.]+$/, "").trim();
  return s || label.trim();
}

/** The words Haq says for one box. */
export function fieldPrompt(lang: Lang, f: FormFill, index = f.index): string {
  const field = f.form.fields[index];
  if (!field) return "";
  const vars = { n: String(index + 1), total: String(f.form.fields.length), label: spokenLabel(field.label), explain: field.explain };
  const ui = tpl(lang).ui;
  if (isSelfField(field)) return fill(ui.formSelfField, vars);
  const options = field.kind === "tick" && field.options?.length ? ` (${field.options.join(" / ")})` : "";
  return fill(ui.formFieldAsk, { ...vars, label: `${vars.label}${options}` });
}

/** Record an answer for the current box. */
export function withAnswer(f: FormFill, value: string | null): FormFill {
  const answers = f.answers.slice();
  answers[f.index] = value;
  return { ...f, answers };
}

/** Move to a box; past the last box means the form is done. */
export function goTo(f: FormFill, index: number): FormFill {
  return { ...f, index: Math.max(0, Math.min(index, f.form.fields.length)) };
}

export function isDone(f: FormFill): boolean {
  return f.index >= f.form.fields.length;
}

/** After reading the form again in another language: keep the answers when the boxes match. */
export function relabel(f: FormFill, form: FormReading): FormFill {
  if (form.fields.length !== f.form.fields.length) return f;
  return { ...f, form };
}
