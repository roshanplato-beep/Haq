import type { Gps } from "@/lib/police";

/** The last location the person allowed in this visit; never stored or sent anywhere by Haq. */
let lastGps: Gps | null = null;

export function lastLocation(): Gps | null {
  return lastGps;
}

/**
 * Ask the phone for the person's location. The phone shows its own permission question the
 * first time; null when refused, unavailable or too slow.
 */
export function requestLocation(timeoutMs = 12_000): Promise<Gps | null> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        lastGps = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        resolve(lastGps);
      },
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60_000 },
    );
  });
}
