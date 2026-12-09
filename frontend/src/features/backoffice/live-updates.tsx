'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { announcementOf, LIVE_EVENTS, LIVE_STATE_TEXTS, type LiveState } from './live-logic';

// The site server's address as the browser sees it, like `lib/api/browser.ts`.
const PUBLIC_API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
// Several events in a row (one per product of an order) read the view once.
const REFRESH_DELAY_MS = 500;

/**
 * Live updates of a view (#44): the site server pushes paid orders and stock changes to the
 * back-office's session (cookie sent with the connection); the view is then read again and the
 * change announced politely, never moving the focus (ACCESSIBILITY.md § 5).
 */
export function LiveUpdates() {
  const router = useRouter();
  const [state, setState] = useState<LiveState>('connecting');
  const [announcement, setAnnouncement] = useState('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const socket = io(PUBLIC_API_URL, { withCredentials: true, reconnectionAttempts: 5 });
    socket.on('connect', () => setState('on'));
    socket.on('disconnect', () => setState('off'));
    socket.on('connect_error', () => setState('off'));
    for (const event of LIVE_EVENTS) {
      socket.on(event, () => {
        clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
          router.refresh();
          setAnnouncement(announcementOf(event));
        }, REFRESH_DELAY_MS);
      });
    }
    return () => {
      clearTimeout(timerRef.current);
      socket.disconnect();
    };
  }, [router]);

  return (
    <div className="flex flex-col gap-1 text-muted">
      <p>{LIVE_STATE_TEXTS[state]}</p>
      {/* Always in the page, so each change is announced. */}
      <p role="status" aria-live="polite" className="font-medium text-text">
        {announcement}
      </p>
    </div>
  );
}
