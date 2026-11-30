"use client";

import { tpl } from "@/lib/templates";
import type { CaseRecord } from "@/lib/db";
import type { SpeechApi } from "@/lib/speechApi";
import type { IsoDate } from "@/lib/types";

export default function CaseList({
  cases,
}: {
  cases: CaseRecord[];
  today: IsoDate;
  speech: SpeechApi;
  openId: string | null;
  onOpen: (id: string | null) => void;
  onChanged: () => void;
}) {
  const saved = cases.filter((c) => c.status !== "interview");
  if (saved.length === 0) return null;
  return (
    <section className="flex flex-col gap-3" data-testid="case-list">
      <h2 className="text-2xl font-bold">My cases</h2>
      {saved.map((c) => {
        const t = tpl(c.lang);
        const d = c.interview.details;
        return (
          <article key={c.id} lang={c.lang} className="rounded-xl border-2 border-stone-300 bg-white p-4 text-lg" data-testid="case-card">
            <p className="font-bold">
              {d.name ?? ""} · {d.scheme ? t.schemes[d.scheme] : ""}
            </p>
            <p>{d.district ?? ""}{d.state ? `, ${t.states[d.state]}` : ""}</p>
            <p className="text-base text-stone-600">{t.ui.saved}</p>
          </article>
        );
      })}
    </section>
  );
}
