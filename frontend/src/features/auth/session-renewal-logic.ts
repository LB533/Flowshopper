// When the browser last asked the site server to renew the session (see `SessionRenewal`).

/** localStorage key: the time of the last renewal asked from this device, in milliseconds. */
export const RENEWED_AT_KEY = 'store-session-renewed-at';

/**
 * At most one request an hour: the site server extends a session at most once a day, so asking
 * more often would only cost a request per page.
 */
export const RENEW_EVERY_MS = 60 * 60 * 1000;

/** Whether it is time to ask again, from the stored time (null or garbage: never asked). */
export function isRenewalDue(renewedAt: string | null, now: number): boolean {
  const last = Number(renewedAt);
  if (!renewedAt || !Number.isFinite(last)) return true;
  // A time in the future (clock changed): ask, rather than wait.
  return now - last >= RENEW_EVERY_MS || last > now;
}
