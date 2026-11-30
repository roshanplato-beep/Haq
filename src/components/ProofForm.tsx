"use client";

import { useState } from "react";
import { Button, Icon } from "@/components/ui";
import { isIsoDate } from "@/lib/deadline";
import { tpl } from "@/lib/templates";
import type { IsoDate, Lang } from "@/lib/types";

/** After printing: a photo of the stamped copy or speed-post receipt, and the date the office received it. */
export default function ProofForm({
  lang,
  today,
  hasPhoto,
  onPhoto,
  onReceived,
}: {
  lang: Lang;
  today: IsoDate;
  hasPhoto: boolean;
  onPhoto: (photo: Blob) => void;
  onReceived: (date: IsoDate) => void;
}) {
  const t = tpl(lang);
  const [date, setDate] = useState<string>(today);
  const valid = isIsoDate(date) && date <= today;
  return (
    <section className="no-print flex flex-col gap-3 rounded-3xl bg-accent-tint p-5" data-testid="proof-form" lang={lang}>
      <p className="text-xl font-bold">{t.ui.askProof}</p>
      <label className="press flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-ink px-5 py-3 text-lg font-bold text-white">
        <Icon name="camera" /> {t.ui.takePhoto}
        <input
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          data-testid="proof-photo"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onPhoto(file);
          }}
        />
      </label>
      {hasPhoto && (
        <p className="inline-flex items-center gap-2 text-lg font-bold text-accent-ink" data-testid="photo-saved">
          <Icon name="check" /> {t.ui.photoSaved}
        </p>
      )}
      <label className="text-xl font-bold" htmlFor="received-date">
        {t.ui.askReceivedDate}
      </label>
      <input
        id="received-date"
        type="date"
        max={today}
        value={date}
        onChange={(e) => setDate(e.target.value)}
        className="rounded-2xl bg-surface px-4 py-2 text-xl"
        data-testid="received-date"
      />
      <Button tone="primary" disabled={!valid} onClick={() => onReceived(date)} data-testid="save-received">
        <Icon name="check" /> {t.ui.send}
      </Button>
    </section>
  );
}
