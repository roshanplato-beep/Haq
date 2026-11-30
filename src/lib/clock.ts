import { addDays, localIsoDate } from "@/lib/deadline";
import type { IsoDate } from "@/lib/types";

/**
 * "Today" for the app. The testing panel's "Demo: move time forward" adds whole days so
 * judges can see the reminder and the appeal without waiting a month.
 */
export function todayWithOffset(offsetDays: number, now: Date = new Date()): IsoDate {
  return addDays(localIsoDate(now), offsetDays);
}
