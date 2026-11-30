import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { Category } from "@/lib/types";

type Tone = "primary" | "accent" | "secondary" | "quiet" | "danger";

/** Fully round, flat buttons. Ink for the main action, white or a tone step for the rest. */
const TONES: Record<Tone, string> = {
  primary: "bg-ink text-white hover:bg-black",
  accent: "bg-accent text-white hover:bg-accent-ink",
  secondary: "bg-surface text-ink hover:bg-sunk",
  quiet: "bg-sunk text-ink hover:bg-[#dededa]",
  danger: "bg-surface text-danger hover:bg-danger-tint",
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
      className={`press inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-lg font-bold leading-tight disabled:cursor-not-allowed disabled:opacity-35 ${TONES[tone]} ${className}`}
    >
      {children}
    </button>
  );
}

export type IconName =
  | "mic"
  | "speaker"
  | "repeat"
  | "slower"
  | "back"
  | "restart"
  | "print"
  | "home"
  | "keyboard"
  | "camera"
  | "calendar"
  | "play"
  | "check"
  | "close";

const PATHS: Record<IconName, ReactNode> = {
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </>
  ),
  speaker: (
    <>
      <path d="M4 9h4l5-4v14l-5-4H4z" />
      <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
    </>
  ),
  repeat: <path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5" />,
  slower: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  back: <path d="M19 12H5M11 6l-6 6 6 6" />,
  restart: <path d="M4 5v5h5M4.6 14.5A8 8 0 1 0 6 7.2L4 10" />,
  print: (
    <>
      <path d="M7 9V3h10v6" />
      <rect x="3" y="9" width="18" height="8" rx="2" />
      <path d="M7 14h10v7H7z" />
    </>
  ),
  home: <path d="M4 11l8-7 8 7M6 9.5V20h12V9.5" />,
  keyboard: (
    <>
      <rect x="2.5" y="6" width="19" height="12" rx="2" />
      <path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" />
    </>
  ),
  camera: (
    <>
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15" rx="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  play: <path d="M8 5v14l11-7z" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
};

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      {PATHS[name]}
    </svg>
  );
}

export type OrbState = "idle" | "listening" | "speaking";

/**
 * The one control people need: tap the orb to talk. It breathes in the accent while it listens
 * and pulses in ink while Haq is speaking, so the person can see whose turn it is.
 */
export function VoiceOrb({
  state,
  label,
  onClick,
  disabled,
  testId,
  size = 148,
}: {
  state: OrbState;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  testId?: string;
  size?: number;
}) {
  const ring = state === "listening" ? "bg-accent" : "bg-ink";
  return (
    <div className="flex flex-col items-center gap-4 py-2">
      <div className="relative grid place-items-center" style={{ width: size, height: size }}>
        {state !== "idle" && (
          <>
            <span aria-hidden="true" className={`orb-ring absolute inset-0 rounded-full ${ring}`} />
            <span aria-hidden="true" className={`orb-ring orb-ring-late absolute inset-0 rounded-full ${ring}`} />
          </>
        )}
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          data-testid={testId}
          data-state={state}
          aria-label={label}
          className={`press relative grid place-items-center rounded-full text-white disabled:opacity-60 ${
            state === "listening" ? "orb-breathe bg-accent" : "bg-ink hover:bg-black"
          }`}
          style={{ width: size, height: size }}
        >
          <Icon name={state === "speaking" ? "speaker" : "mic"} size={Math.round(size * 0.3)} />
        </button>
      </div>
      <p className="text-center text-lg font-bold" aria-hidden="true">
        {label}
      </p>
    </div>
  );
}

/** Simple line pictures for the four problem types, so people who cannot read can choose. */
export function CategoryPicture({ category }: { category: Category }) {
  const common = {
    width: 64,
    height: 64,
    viewBox: "0 0 64 64",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2.5,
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
  const cls = tone === "warn" ? "bg-sunk text-ink" : "bg-accent-tint text-ink";
  return (
    <p role="status" className={`rounded-2xl px-4 py-3 text-lg ${cls}`}>
      {children}
    </p>
  );
}
