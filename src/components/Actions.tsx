"use client";

import { useEffect, useRef } from "react";
import { Button, Icon, buttonClass } from "@/components/ui";
import type { BuiltinAction, ResolvedAction } from "@/lib/advice";
import { addDays, buildIcs } from "@/lib/deadline";
import { fill } from "@/lib/fill";
import { hostOf } from "@/lib/schemes";
import { lastLocation } from "@/lib/location";
import { nearbyLink, officeOfAction } from "@/lib/offices";
import type { Gps } from "@/lib/police";
import { tpl } from "@/lib/templates";
import type { IsoDate, Lang } from "@/lib/types";

/** "04021111111" → "040 2111 1111"; short numbers stay as they are. */
export function displayNumber(n: string): string {
  return n.length === 11 && n.startsWith("0") ? `${n.slice(0, 3)} ${n.slice(3, 7)} ${n.slice(7)}` : n;
}

/** The words for one action, in the person's language. */
export function actionLabel(a: ResolvedAction, lang: Lang): string {
  const u = tpl(lang).ui;
  switch (a.kind) {
    case "call":
      return fill(u.actCall, { number: displayNumber(a.value ?? "") });
    case "open":
      return fill(u.actOpen, { site: hostOf(a.value ?? "") });
    case "write_complaint":
      return u.actComplaint;
    case "write_police":
      return u.actPolice;
    case "nearest_police":
      return u.actNearestPolice;
    case "find_municipal":
    case "find_post":
    case "find_csc":
    case "find_electricity":
    case "find_ration":
    case "find_taluk":
    case "find_hospital": {
      const office = officeOfAction(a.kind);
      return fill(u.actFind, { office: office ? tpl(lang).offices[office] : "" });
    }
    case "write_rti":
      return u.adviseWriteRti;
    case "write_letter":
      return u.adviseWriteLetter;
    case "read_form":
      return u.readForm;
    case "remind":
      return u.actRemind;
  }
}

/** A calendar file reminding the person, in 7 days, to check whether the problem was fixed. */
export function downloadReminder(lang: Lang, today: IsoDate): void {
  const u = tpl(lang).ui;
  const ics = buildIcs({ uid: `haq-follow-up-${Date.now()}`, date: addDays(today, 7), title: u.remindTitle, description: u.remindBody, stamp: new Date() });
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "haq-follow-up.ics";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * What Haq can do now, as big buttons. Haq's own actions run on a tap; a call or an official
 * page is a link, so the person's tap is what places the call or opens the page. When the
 * person asked for one by voice, it is highlighted and scrolled into view for that tap.
 */
export function ActionList({
  actions,
  lang,
  highlight,
  onBuiltin,
  gps = null,
}: {
  actions: readonly ResolvedAction[];
  lang: Lang;
  highlight: string | null;
  onBuiltin: (kind: BuiltinAction) => void;
  /** The person's location, when they allowed it, for "near me" maps. */
  gps?: Gps | null;
}) {
  const highlighted = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (highlight) highlighted.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [highlight]);
  if (actions.length === 0) return null;
  return (
    <div className="flex flex-col gap-2" data-testid="actions">
      <h3 className="text-base font-bold text-muted">{tpl(lang).ui.actionsTitle}</h3>
      {actions.map((a, i) => {
        const lit = a.id === highlight;
        const tone = lit || (i === 0 && !highlight) ? "primary" : "secondary";
        const ring = lit ? "ring-4 ring-[#2f9e5b]" : "";
        const label = actionLabel(a, lang);
        const office = officeOfAction(a.kind);
        if (office) {
          // A map of these offices around the person; their tap opens it.
          return (
            <a
              key={a.id}
              ref={
                lit
                  ? (el) => {
                      highlighted.current = el;
                    }
                  : undefined
              }
              href={nearbyLink(office, gps ?? lastLocation())}
              target="_blank"
              rel="noreferrer noopener"
              className={`${buttonClass(tone)} ${ring} w-full flex-wrap text-left`}
              data-testid={`action-${a.id}`}
              data-lit={lit ? "yes" : "no"}
            >
              <Icon name="link" /> <span>{label}</span>
            </a>
          );
        }
        if (a.kind === "call" || a.kind === "open") {
          return (
            <a
              key={a.id}
              ref={
                lit
                  ? (el) => {
                      highlighted.current = el;
                    }
                  : undefined
              }
              href={a.kind === "call" ? `tel:${a.value ?? ""}` : (a.value ?? "")}
              target={a.kind === "open" ? "_blank" : undefined}
              rel={a.kind === "open" ? "noreferrer noopener" : undefined}
              className={`${buttonClass(tone)} ${ring} w-full flex-wrap text-left`}
              data-testid={`action-${a.id}`}
              data-lit={lit ? "yes" : "no"}
            >
              <Icon name={a.kind === "call" ? "phone" : "link"} />
              <span>
                {label}
                {a.name && <span className="block text-base font-normal">{a.name}</span>}
              </span>
            </a>
          );
        }
        const kind = a.kind;
        return (
          <Button key={a.id} tone={tone} className={`${ring} w-full`} onClick={() => onBuiltin(kind)} data-testid={`action-${a.id}`}>
            <Icon name={kind === "remind" ? "calendar" : kind === "read_form" ? "camera" : kind === "nearest_police" ? "link" : "check"} /> {label}
          </Button>
        );
      })}
    </div>
  );
}
