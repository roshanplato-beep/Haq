"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ActionList, downloadReminder } from "@/components/Actions";
import { Button, Icon, Notice } from "@/components/ui";
import type { BuiltinAction, ResolvedAction } from "@/lib/advice";
import { buildComplaint, complaintText, type Complaint } from "@/lib/complaint";
import { displayDate } from "@/lib/deadline";
import { tpl } from "@/lib/templates";
import type { SpeechApi } from "@/lib/speechApi";
import type { IsoDate, Lang } from "@/lib/types";

/**
 * The complaint letter, ready to act on: in the person's language with an English copy for the
 * office, a photo of the problem with its GPS location, and the actions: share (WhatsApp, SMS,
 * email through the phone's share sheet), print, call the verified helpline, open the official
 * complaint page, and a reminder in 7 days to check whether it was fixed.
 */
export default function ComplaintView({
  complaint,
  lang,
  actions,
  speech,
  today,
  onBack,
}: {
  complaint: Complaint;
  lang: Lang;
  /** The plan's calls, pages and reminder, shown again next to the letter. */
  actions: readonly ResolvedAction[];
  speech: SpeechApi;
  today: IsoDate;
  onBack: () => void;
}) {
  const t = tpl(lang);
  const [name, setName] = useState(complaint.name ?? "");
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [reminded, setReminded] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const filled: Complaint = { ...complaint, name: name.trim() || null };
  const extras = { date: displayDate(today), photo: photo !== null, gps };
  const blocks = buildComplaint(filled, lang, extras);
  const english = lang === "en" ? null : buildComplaint(filled, "en", extras);
  const followUps = useMemo(() => actions.filter((a) => a.kind === "call" || a.kind === "open" || a.kind === "remind"), [actions]);

  useEffect(() => {
    void speech.speak(tpl(lang).ui.complaintReady, lang);
    return () => speech.cancel();
  }, [lang, speech]);

  useEffect(
    () => () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    },
    [photoUrl],
  );

  const onPhoto = (file: File) => {
    setPhoto(file);
    setPhotoUrl(URL.createObjectURL(file));
    // The place of the problem: where the photo is taken (the phone asks permission first).
    if (!("geolocation" in navigator)) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGps({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  };

  const shareText = [complaintText(blocks), english ? complaintText(english) : "", t.disclaimer].filter(Boolean).join("\n\n----------\n\n");

  const share = async () => {
    const title = t.complaint.heading;
    try {
      if (typeof navigator.share === "function") {
        const withPhoto = photo && navigator.canShare?.({ files: [photo] });
        await navigator.share(withPhoto && photo ? { title, text: shareText, files: [photo] } : { title, text: shareText });
        return;
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return; // the person closed the share sheet
    }
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const onBuiltin = (kind: BuiltinAction) => {
    if (kind === "remind") {
      downloadReminder(lang, today);
      setReminded(true);
    }
  };

  return (
    <section className="flex flex-col gap-4" lang={lang} data-testid="complaint-view">
      <Notice>{t.ui.complaintReady}</Notice>

      {!complaint.name && (
        <label className="no-print flex flex-col gap-1 text-base font-semibold text-muted">
          {t.ui.complaintName}
          <input
            className="min-h-14 rounded-2xl bg-sunk px-4 text-xl text-ink outline-none focus:ring-2 focus:ring-accent"
            value={name}
            onChange={(e) => setName(e.target.value)}
            data-testid="complaint-name"
          />
        </label>
      )}

      <article className="flex flex-col gap-3 rounded-3xl bg-surface p-5 text-lg" data-testid="complaint-letter" data-lang={lang}>
        {blocks.map((b) => (
          <p key={b.key} className={`whitespace-pre-line ${b.key === "heading" ? "font-serif text-2xl font-medium" : ""}`}>
            {b.text}
          </p>
        ))}
        {photoUrl && <img src={photoUrl} alt={t.ui.complaintPhotoAdded} className="max-h-72 w-full rounded-2xl object-cover" data-testid="complaint-photo" />}
        <p className="text-base font-semibold">{t.disclaimer}</p>
      </article>

      {english && (
        <details className="rounded-3xl bg-surface p-5 text-lg print:block" open>
          <summary className="no-print cursor-pointer text-base font-bold text-muted">{t.ui.complaintEnglish}</summary>
          <div className="mt-3 flex flex-col gap-3" lang="en" data-testid="complaint-english">
            {english.map((b) => (
              <p key={b.key} className={`whitespace-pre-line ${b.key === "heading" ? "font-serif text-2xl font-medium" : ""}`}>
                {b.text}
              </p>
            ))}
            <p className="text-base font-semibold">{tpl("en").disclaimer}</p>
          </div>
        </details>
      )}

      <div className="no-print flex flex-col gap-2">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          data-testid="complaint-photo-input"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) onPhoto(file);
          }}
        />
        <Button tone={photo ? "secondary" : "primary"} className="w-full" onClick={() => fileRef.current?.click()} data-testid="complaint-add-photo">
          <Icon name="camera" /> {photo ? t.ui.complaintPhotoAdded : t.ui.complaintPhoto}
        </Button>
        {locating && <p className="text-base text-muted">{t.ui.complaintLocating}</p>}
        {gps && <p className="text-base text-muted" data-testid="complaint-gps">{t.ui.complaintLocation}</p>}
        <Button tone="primary" className="w-full" onClick={() => void share()} data-testid="complaint-share">
          <Icon name="share" /> {t.ui.complaintShare}
        </Button>
        {copied && <Notice>{t.ui.complaintCopied}</Notice>}
        <Button className="w-full" onClick={() => window.print()} data-testid="complaint-print">
          <Icon name="print" /> {t.ui.complaintPrint}
        </Button>
        <ActionList actions={followUps} lang={lang} highlight={null} onBuiltin={onBuiltin} />
        {reminded && <Notice>{t.ui.saved}</Notice>}
        <Button tone="quiet" className="w-full" onClick={onBack} data-testid="complaint-back">
          <Icon name="back" /> {t.ui.back}
        </Button>
      </div>
    </section>
  );
}
