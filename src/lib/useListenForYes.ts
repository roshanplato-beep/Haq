"use client";

import { useEffect, useRef } from "react";
import { parseYesNo } from "@/lib/parse";
import type { SpeechApi } from "@/lib/speechApi";
import type { Lang } from "@/lib/types";

/**
 * Voice mode on screens that show a document: once `ready`, listen (twice at most) for a "yes"
 * in the person's language and call `onYes`. Does nothing when hands-free is off.
 */
export function useListenForYes(args: { enabled: boolean; ready: boolean; lang: Lang; speech: SpeechApi; onYes: () => void }): void {
  const { enabled, ready, lang, speech, onYes } = args;
  const onYesRef = useRef(onYes);
  onYesRef.current = onYes;
  useEffect(() => {
    if (!enabled || !ready) return;
    let live = true;
    void (async () => {
      for (let attempt = 0; attempt < 2 && live; attempt++) {
        const r = await speech.listen(lang);
        if (!live) return;
        if (r.ok && parseYesNo(r.text, lang) === "yes") {
          onYesRef.current();
          return;
        }
        if (r.reason === "blocked" || r.reason === "unsupported" || r.reason === "aborted") return;
      }
    })();
    return () => {
      live = false;
    };
  }, [enabled, ready, lang, speech]);
}
