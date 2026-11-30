import en from "@data/templates/en.json";
import hi from "@data/templates/hi.json";
import ta from "@data/templates/ta.json";
import te from "@data/templates/te.json";
import kn from "@data/templates/kn.json";
import ml from "@data/templates/ml.json";
import type { Lang } from "@/lib/types";

/** The shape of every language's template file; en.json is the master. */
export type Template = typeof en;
export type UiKey = keyof Template["ui"];

export const TEMPLATES: Record<Lang, Template> = { en, hi, ta, te, kn, ml };

export function tpl(lang: Lang): Template {
  return TEMPLATES[lang];
}

export function ui(lang: Lang, key: UiKey): string {
  return TEMPLATES[lang].ui[key];
}
