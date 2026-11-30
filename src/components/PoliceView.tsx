"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ActionList } from "@/components/Actions";
import { Button, Icon, Notice, buttonClass } from "@/components/ui";
import type { ResolvedAction } from "@/lib/advice";
import { displayDate } from "@/lib/deadline";
import { buildPolice, nearestPoliceLink, ownWords, policeText, type Gps, type PoliceComplaint } from "@/lib/police";
import { tpl } from "@/lib/templates";
import { useListenForYes } from "@/lib/useListenForYes";
import type { SpeechApi } from "@/lib/speechApi";
import type { IsoDate, Lang } from "@/lib/types";

/** The last location the person allowed, for the "nearest police station" map. */
let lastGps: Gps | null = null;

/** Open a map of police stations near the person (from a tap, so the browser allows it). */
export function openNearestPolice(): void {
  window.open(nearestPoliceLink(lastGps), "_blank", "noopener,noreferrer");
}

type LocationState = "asking" | "added" | "denied" | "unavailable";

/**
 * A police complaint, by voice. Haq asks for the phone's location (the phone shows its own
 * permission question), reads the complaint back, and listens for "yes". Then it sends it the
 * only way an app can today: the complaint is copied and the official police complaint page
 * (Delhi Police, the cyber crime portal) is one tap away, or it is printed or shared for any
 * police station (Zero FIR). Haq never claims to have filed it itself.
 */
export default function PoliceView({
  complaint,
  words,
  lang,
  actions,
  speech,
  handsFree,
  today,
  onBack,
}: {
  complaint: PoliceComplaint;
  /** What the person said in the conversation, quoted as their own words. */
  words: readonly string[];
  lang: Lang;
  actions: readonly ResolvedAction[];
  speech: SpeechApi;
  handsFree: boolean;
  today: IsoDate;
  onBack: () => void;
}) {
  const t = tpl(lang);
  const [gps, setGps] = useState<Gps | null>(lastGps);
  const [location, setLocation] = useState<LocationState>(lastGps ? "added" : "asking");
  const [name, setName] = useState(complaint.name ?? "");
  const [phone, setPhone] = useState(complaint.phone ?? "");
  const [readBackDone, setReadBackDone] = useState(false);
  const [sent, setSent] = useState(false);
  const [copied, setCopied] = useState(false);
  const opRef = useRef(0);

  const filled: PoliceComplaint = { ...complaint, name: name.trim() || null, phone: phone.trim() || null };
  const extras = { date: displayDate(today), gps, words: ownWords(words) };
  const blocks = buildPolice(filled, lang, extras);
  const english = lang === "en" ? null : buildPolice(filled, "en", extras);
  const text = [policeText(blocks), english ? policeText(english) : "", t.disclaimer].filter(Boolean).join("\n\n----------\n\n");
  const portals = actions.filter((a) => a.kind === "call" || a.kind === "open");
  const hasPortal = portals.some((a) => a.kind === "open");

  const askLocation = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setLocation("unavailable");
      return;
    }
    setLocation("asking");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const g = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        lastGps = g;
        setGps(g);
        setLocation("added");
      },
      () => setLocation("denied"),
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    );
  }, []);

  // Open: say why the location is needed, ask the phone for it, then read the complaint back.
  useEffect(() => {
    const op = ++opRef.current;
    const u = tpl(lang).ui;
    void (async () => {
      if (!lastGps) {
        await speech.speak(u.policeLocationAsk, lang);
        if (op !== opRef.current) return;
        askLocation();
      }
      const spoken = buildPolice(complaint, lang, { date: "", gps: null, words: "" })
        .filter((b) => b.key === "subject" || b.key === "body")
        .map((b) => b.text)
        .join(" ");
      await speech.speak(`${spoken} ${u.policeReadBack}`, lang);
      if (op === opRef.current) setReadBackDone(true);
    })();
    return () => {
      opRef.current++;
      speech.cancel();
    };
  }, [askLocation, complaint, lang, speech]);

  const send = useCallback(async () => {
    opRef.current++;
    speech.cancel();
    setSent(true);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
    void speech.speak(hasPortal ? tpl(lang).ui.policeSent : tpl(lang).ui.policeNoPortal, lang);
  }, [hasPortal, lang, speech, text]);

  // Voice: "yes" after the read-back sends it.
  useListenForYes({ enabled: handsFree && !sent, ready: readBackDone, lang, speech, onYes: () => void send() });

  const share = async () => {
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: t.police.heading, text });
        return;
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section className="flex flex-col gap-4" lang={lang} data-testid="police-view">
      <a href="tel:112" className={`${buttonClass("danger")} no-print w-full`} data-testid="police-112">
        <Icon name="phone" /> {t.ui.policeEmergency}
      </a>

      <div className="no-print flex flex-col gap-2 rounded-3xl bg-surface p-4">
        {location !== "added" && <p className="text-lg">{t.ui.policeLocationAsk}</p>}
        {location === "added" && (
          <p className="font-semibold" data-testid="police-location">
            {t.ui.complaintLocation}
          </p>
        )}
        {(location === "denied" || location === "unavailable") && <p className="text-base text-muted">{t.ui.policeLocationDenied}</p>}
        {location !== "added" && (
          <Button onClick={askLocation} data-testid="police-add-location">
            <Icon name="link" /> {t.ui.policeLocationButton}
          </Button>
        )}
      </div>

      {(!complaint.name || !complaint.phone) && (
        <div className="no-print flex flex-col gap-3">
          {!complaint.name && (
            <label className="flex flex-col gap-1 text-base font-semibold text-muted">
              {t.ui.complaintName}
              <input className="min-h-14 rounded-2xl bg-sunk px-4 text-xl text-ink" value={name} onChange={(e) => setName(e.target.value)} data-testid="police-name" />
            </label>
          )}
          {!complaint.phone && (
            <label className="flex flex-col gap-1 text-base font-semibold text-muted">
              {t.ui.policePhone}
              <input
                className="min-h-14 rounded-2xl bg-sunk px-4 text-xl text-ink"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                data-testid="police-phone"
              />
            </label>
          )}
        </div>
      )}

      <article className="flex flex-col gap-3 rounded-3xl bg-surface p-5 text-lg" data-testid="police-letter" data-lang={lang}>
        {blocks.map((b) => (
          <p key={b.key} className={`whitespace-pre-line ${b.key === "heading" ? "font-serif text-2xl font-medium" : ""}`}>
            {b.text}
          </p>
        ))}
        <p className="text-base font-semibold">{t.disclaimer}</p>
      </article>
      {english && (
        <details className="rounded-3xl bg-surface p-5 text-lg" open>
          <summary className="no-print cursor-pointer text-base font-bold text-muted">{t.ui.complaintEnglish}</summary>
          <div className="mt-3 flex flex-col gap-3" lang="en" data-testid="police-english">
            {english.map((b) => (
              <p key={b.key} className="whitespace-pre-line">
                {b.text}
              </p>
            ))}
          </div>
        </details>
      )}

      {!sent ? (
        <div className="no-print flex flex-col gap-2">
          <Notice>{t.ui.policeReadBack}</Notice>
          <Button tone="primary" className="min-h-16 w-full text-xl" onClick={() => void send()} data-testid="police-confirm">
            <Icon name="check" /> {t.ui.policeConfirm}
          </Button>
          <Button tone="quiet" className="w-full" onClick={onBack} data-testid="police-back">
            <Icon name="back" /> {t.ui.back}
          </Button>
        </div>
      ) : (
        <div className="no-print flex flex-col gap-2" data-testid="police-sent">
          <Notice>{hasPortal ? t.ui.policeSent : t.ui.policeNoPortal}</Notice>
          {copied && <p className="text-base text-muted" data-testid="police-copied">{t.ui.complaintCopied}</p>}
          <ActionList actions={portals} lang={lang} highlight={portals.find((a) => a.kind === "open")?.id ?? null} onBuiltin={() => undefined} />
          <a href={nearestPoliceLink(gps)} target="_blank" rel="noreferrer noopener" className={`${buttonClass("secondary")} w-full`} data-testid="police-nearest">
            <Icon name="link" /> {t.ui.actNearestPolice}
          </a>
          <Button className="w-full" onClick={() => void share()} data-testid="police-share">
            <Icon name="share" /> {t.ui.complaintShare}
          </Button>
          <Button className="w-full" onClick={() => window.print()} data-testid="police-print">
            <Icon name="print" /> {t.ui.complaintPrint}
          </Button>
          <p className="text-base text-muted" data-testid="police-not-direct">{t.ui.policeNotDirect}</p>
          <Button tone="quiet" className="w-full" onClick={onBack} data-testid="police-back">
            <Icon name="back" /> {t.ui.back}
          </Button>
        </div>
      )}
    </section>
  );
}
