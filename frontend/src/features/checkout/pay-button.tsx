'use client';

import { useState } from 'react';
import { apiSend } from '@/lib/api/browser';
import { formatBells } from '@/lib/format';
import { checkoutFailureText } from './checkout-logic';
import { newCheckoutSchema } from './checkout.schemas';

type PayButtonProps = {
  totalCents: number;
  className: string;
};

/**
 * Opens the payment of the cart (#33): the site server creates the order and a Stripe test
 * page, where the browser goes. The order is confirmed only by Stripe's webhook, never here.
 */
export function PayButton({ totalCents, className }: PayButtonProps) {
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handlePay() {
    if (isSending) return;
    setIsSending(true);
    setError(null);
    const result = await apiSend('/checkout', { method: 'POST', dataSchema: newCheckoutSchema });
    if (result.success) {
      window.location.assign(result.data.checkoutUrl);
      return; // the page is leaving: the button stays busy
    }
    setError(checkoutFailureText(result.code, result.message));
    setIsSending(false);
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={handlePay}
        aria-disabled={isSending || undefined}
        className={className}
      >
        {isSending ? 'Opening the payment…' : `Pay ${formatBells(totalCents)}`}
      </button>
      {error && (
        <p role="alert" className="text-island-ui font-medium text-danger-on-light">
          {error}
        </p>
      )}
    </div>
  );
}
