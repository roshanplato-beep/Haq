"use client";

import { useEffect, useState } from "react";
import { Button, Icon } from "@/components/ui";
import { DEMO_PEOPLE, type DemoPerson } from "@/lib/demo";
import { displayDate } from "@/lib/deadline";
import type { ProviderRow } from "@/lib/speechApi";
import type { IsoDate } from "@/lib/types";

const DEMO_LABELS: Record<DemoPerson["id"], string> = {
  "widow-ta": "Demo person 1: Tamil-speaking widow in Tamil Nadu, pension stopped, no application number",
  "worker-hi": "Demo person 2: Hindi-speaking worker in Chennai, ration card stuck (Tamil + English, read back in Hindi)",
  "mother-te": "Demo person 3: Telugu-speaking mother in Telangana, scholarship not paid, letter to the officer",
};

/** Clearly labelled aids for judges and testers. Nothing here is needed by a real user. */
export default function TestingPanel({
  textMode,
  onTextMode,
  onDemo,
  today,
  offsetDays,
  onOffset,
  providers,
}: {
  textMode: boolean;
  onTextMode: (on: boolean) => void;
  onDemo: (person: DemoPerson) => void;
  today: IsoDate;
  offsetDays: number;
  onOffset: (days: number) => void;
  providers: ProviderRow[] | null;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("testing")) setOpen(true);
  }, []);
  return (
    <details
      className="no-print mt-10 rounded-3xl bg-sunk p-5 [&_summary::-webkit-details-marker]:hidden"
      data-testid="testing-panel"
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="flex min-h-12 cursor-pointer items-center justify-between font-serif text-xl font-medium">
        Testing aids (for judges and testers) <span aria-hidden="true">{open ? "−" : "+"}</span>
      </summary>
      <div className="mt-3 flex flex-col gap-3">

      <Button tone={textMode ? "primary" : "secondary"} onClick={() => onTextMode(!textMode)} data-testid="toggle-text-mode">
        <Icon name="keyboard" /> Try without a microphone {textMode ? "(on)" : ""}
      </Button>
      <p className="text-base text-muted">Opens a text box on every question. Typed answers go through the same steps as speech.</p>

      {DEMO_PEOPLE.map((p, i) => (
        <Button key={p.id} className="justify-start rounded-3xl! text-left text-base" onClick={() => onDemo(p)} data-testid={`demo-${i + 1}`}>
          <Icon name="play" /> {DEMO_LABELS[p.id]}
        </Button>
      ))}

      <div className="flex flex-col gap-2" data-testid="demo-clock">
        <p className="text-lg font-bold">
          Demo: move time forward. Today is <span data-testid="demo-today">{displayDate(today)}</span>
          {offsetDays !== 0 ? ` (+${offsetDays} days)` : ""}
        </p>
        <div className="grid grid-cols-3 gap-2">
          <Button onClick={() => onOffset(offsetDays + 1)} data-testid="clock-plus-1">+1 day</Button>
          <Button onClick={() => onOffset(offsetDays + 5)} data-testid="clock-plus-5">+5 days</Button>
          <Button onClick={() => onOffset(offsetDays + 25)} data-testid="clock-plus-25">+25 days</Button>
          <Button onClick={() => onOffset(offsetDays + 31)} data-testid="clock-plus-31">+31 days</Button>
          <Button tone="danger" className="col-span-2" onClick={() => onOffset(0)} data-testid="clock-reset">Reset clock</Button>
        </div>
      </div>

      <div className="flex flex-col gap-1" data-testid="providers">
        <h3 className="text-lg font-bold">Settings: providers</h3>
        {providers === null ? (
          <p>Checking…</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {providers.map((p) => (
              <li key={p.label} className="text-lg">
                {p.label}: <strong data-testid={`provider-${p.key}`}>{p.status}</strong>
              </li>
            ))}
          </ul>
        )}
      </div>
      </div>
    </details>
  );
}
