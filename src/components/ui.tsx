import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { Category } from "@/lib/types";

type Tone = "primary" | "secondary" | "quiet" | "danger";

const TONES: Record<Tone, string> = {
  primary: "bg-brand text-white hover:bg-brand-dark border-brand",
  secondary: "bg-white text-ink border-stone-400 hover:bg-stone-100",
  quiet: "bg-stone-100 text-ink border-stone-300 hover:bg-stone-200",
  danger: "bg-white text-red-800 border-red-700 hover:bg-red-50",
};

export function Button({
  tone = "secondary",
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; children: ReactNode }) {
  return (
    <button
      type="button"
      {...rest}
      className={`rounded-xl border-2 px-4 py-3 text-lg font-bold leading-tight disabled:cursor-not-allowed disabled:opacity-40 ${TONES[tone]} ${className}`}
    >
      {children}
    </button>
  );
}

/** Simple line pictures for the four problem types, so people who cannot read can choose. */
export function CategoryPicture({ category }: { category: Category }) {
  const common = {
    width: 72,
    height: 72,
    viewBox: "0 0 64 64",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 3,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (category) {
    case "pension":
      // An older person with a walking stick, and a coin.
      return (
        <svg {...common}>
          <circle cx="24" cy="12" r="6" />
          <path d="M24 18v18l-6 18M24 36l6 18M24 24l-8 8M24 24l10 4" />
          <path d="M34 28l4 26" />
          <circle cx="50" cy="44" r="8" />
          <path d="M47 41h6M47 44h6M50 44l-3 5" />
        </svg>
      );
    case "ration_card":
      // A sack of grain and a card.
      return (
        <svg {...common}>
          <path d="M14 22c0-4 4-6 4-6h16s4 2 4 6l4 30H10z" />
          <path d="M18 16l4-6h8l4 6" />
          <path d="M20 36h12M20 42h12" />
          <rect x="40" y="10" width="18" height="24" rx="3" />
          <path d="M44 18h10M44 24h10" />
        </svg>
      );
    case "scholarship":
      // A graduation cap over a book.
      return (
        <svg {...common}>
          <path d="M4 22l28-12 28 12-28 12z" />
          <path d="M16 27v10c0 4 8 7 16 7s16-3 16-7V27" />
          <path d="M60 22v14" />
          <path d="M14 52c6-3 12-3 18 0 6-3 12-3 18 0" />
        </svg>
      );
    case "certificate":
      // A paper with lines and a round seal.
      return (
        <svg {...common}>
          <rect x="10" y="6" width="36" height="48" rx="3" />
          <path d="M18 16h20M18 24h20M18 32h12" />
          <circle cx="46" cy="44" r="9" />
          <path d="M42 52l-2 8 6-3 6 3-2-8" />
        </svg>
      );
  }
}

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" }) {
  const cls = tone === "warn" ? "border-amber-600 bg-amber-50 text-amber-950" : "border-calm bg-cyan-50 text-cyan-950";
  return (
    <p role="status" className={`rounded-xl border-2 px-4 py-3 text-lg ${cls}`}>
      {children}
    </p>
  );
}
