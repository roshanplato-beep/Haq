/** Strict placeholder filling for fixed templates. A missing value is an error, never a blank. */

const PLACEHOLDER = /\{\{(\w+)\}\}/g;

export class MissingPlaceholderError extends Error {
  constructor(public readonly placeholder: string, public readonly template: string) {
    super(`Missing value for {{${placeholder}}}`);
    this.name = "MissingPlaceholderError";
  }
}

/** Placeholder names in a template string, sorted and de-duplicated. */
export function placeholders(template: string): string[] {
  const found = new Set<string>();
  for (const match of template.matchAll(PLACEHOLDER)) {
    const name = match[1];
    if (name) found.add(name);
  }
  return [...found].sort();
}

export function fill(template: string, params: Readonly<Record<string, string>>): string {
  const out = template.replace(PLACEHOLDER, (_whole, name: string) => {
    const value = params[name];
    if (value === undefined || value.trim() === "") {
      throw new MissingPlaceholderError(name, template);
    }
    return value;
  });
  if (out.includes("{{") || out.includes("}}")) {
    throw new MissingPlaceholderError("(malformed)", template);
  }
  return out;
}
