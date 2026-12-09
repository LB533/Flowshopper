'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { WATCH_INTERVAL_MS, WATCH_MAX_TRIES } from './checkout-logic';

/**
 * While the payment waits for Stripe's webhook, reads the order again every 2 s, a few times.
 * The page says it changes by itself; after the last try it says where the order will be.
 */
export function OrderWatch() {
  const router = useRouter();
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (tries >= WATCH_MAX_TRIES) return;
    const timer = setTimeout(() => {
      router.refresh();
      setTries((n) => n + 1);
    }, WATCH_INTERVAL_MS);
    return () => clearTimeout(timer);
  }, [router, tries]);

  if (tries < WATCH_MAX_TRIES) return null;
  return (
    <p role="status" className="text-muted-on-light">
      The confirmation is taking longer than usual. Your order will appear in your account as soon
      as the payment is checked.
    </p>
  );
}
