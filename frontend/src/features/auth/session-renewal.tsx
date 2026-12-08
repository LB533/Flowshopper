'use client';

import { useEffect } from 'react';
import { z } from 'zod';
import { apiSend } from '@/lib/api/browser';
import { isRenewalDue, RENEWED_AT_KEY } from './session-renewal-logic';

/**
 * Keeps a logged-in villager's session alive (issue #117, DECISIONS.md "Session renewal"). The
 * store's server reads the account without renewing it, since a new cookie would never reach the
 * browser from there; so the browser asks the site server itself, at most once an hour. The site
 * server extends the session if it was last extended more than a day ago and sends the new
 * cookie in its answer. Renders nothing; a failure is silent and retried at the next page.
 */
export function SessionRenewal() {
  useEffect(() => {
    if (!isRenewalDue(window.localStorage.getItem(RENEWED_AT_KEY), Date.now())) return;
    void renew();
  }, []);
  return null;
}

async function renew() {
  const result = await apiSend('/auth/renew', { method: 'POST', dataSchema: z.null() });
  // Remembered only once it worked, so a server that did not answer is asked again next time.
  if (result.success) window.localStorage.setItem(RENEWED_AT_KEY, String(Date.now()));
}
