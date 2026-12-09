'use client';

import Link from 'next/link';
import { useState } from 'react';
import { productPath } from '@/features/catalog/product-card';
import { MIN_ORDER_CENTS, MIN_ORDER_TEXT } from '@/features/checkout/checkout-logic';
import { PayButton } from '@/features/checkout/pay-button';
import { formatBells } from '@/lib/format';
import {
  CART_TITLE_ID,
  cartFailureText,
  formatProductCount,
  mergeNoticeText,
  SKIP_REASON_TEXT,
} from './cart-messages';
import { MAX_LINE_QUANTITY, type CartLine, type CartView, type UsualCart } from './cart.schemas';
import {
  changeLineQuantity,
  dismissMergeNotice,
  emptyCart,
  redoUsualCart,
  removeLine,
  useCartView,
  useMergeNotice,
  type CartChange,
} from './cart-store';

type CartContentsProps = {
  /** The cart read on the server for this page view. */
  initialView: CartView;
};

// What the last action did, said in words: announced (status) or, when it failed, as an alert.
type Feedback = { tone: 'done' | 'error'; text: string } | null;

const PRIMARY =
  'flex h-island-target cursor-pointer items-center justify-center rounded-island-button bg-island-action px-4 font-display text-island-ui font-medium text-island-on-action aria-disabled:cursor-wait';
const SECONDARY =
  'flex h-island-target cursor-pointer items-center justify-center rounded-island-button px-4 font-display text-island-ui font-medium island-soft-button aria-disabled:cursor-not-allowed';
const CARD = 'rounded-island-card bg-white shadow-island-card';

/**
 * The logged-in villager's cart (#107): its lines with their quantity and total, what prevents
 * ordering, "Redo my usual cart" and "Empty the cart". Every change is sent to the site server and
 * its answer, the whole new cart, is shown at once (cart-store).
 */
export function CartContents({ initialView }: CartContentsProps) {
  // The cart of the store once it has one: it holds the answers of the changes made here.
  const view = useCartView() ?? initialView;
  const mergeNotice = useMergeNotice();
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [usualResult, setUsualResult] = useState<UsualCart | null>(null);
  const [isConfirmingEmpty, setIsConfirmingEmpty] = useState(false);
  const [isSending, setIsSending] = useState(false);

  // Runs a change; says what it did, or why it failed.
  async function run(change: Promise<CartChange>, doneText: string) {
    const result = await change;
    // The list of "Redo my usual cart" belongs to its own message only.
    setUsualResult(null);
    setFeedback(
      result.success ? { tone: 'done', text: doneText } : { tone: 'error', text: result.message },
    );
    return result.success;
  }

  // The line that had the focus is gone: the focus goes to the title, never to nowhere.
  function focusTitle() {
    document.getElementById(CART_TITLE_ID)?.focus();
  }

  async function handleRemove(line: CartLine) {
    if (await run(removeLine(line.productId), `${line.name} was taken out of your cart.`)) {
      focusTitle();
    }
  }

  async function handleEmpty() {
    setIsConfirmingEmpty(false);
    if (await run(emptyCart(), 'Your cart is now empty.')) {
      setUsualResult(null);
      focusTitle();
    }
  }

  async function handleUsual() {
    if (isSending) return;
    setIsSending(true);
    setUsualResult(null);
    const result = await redoUsualCart();
    setIsSending(false);
    if (result.success) {
      setUsualResult(result.data);
      setFeedback({ tone: 'done', text: usualText(result.data) });
    } else if (result.code === 404) {
      setFeedback({ tone: 'done', text: 'You have no previous order to repeat yet.' });
    } else {
      setFeedback({ tone: 'error', text: cartFailureText(result) });
    }
  }

  const hasItems = view.items.length > 0;

  return (
    <>
      {mergeNotice && (
        <div className={`${CARD} flex flex-col items-start gap-2 px-5 py-4`}>
          {mergeNoticeText(mergeNotice).map((sentence) => (
            <p key={sentence} className="text-island-ui leading-relaxed">
              {sentence}
            </p>
          ))}
          <button type="button" onClick={dismissMergeNotice} className={SECONDARY}>
            Close this message
          </button>
        </div>
      )}

      {/* Always in the page, so screen readers announce what is written in it. */}
      <div role="status" className={feedback?.tone === 'done' ? `${CARD} px-5 py-3` : 'sr-only'}>
        {feedback?.tone === 'done' && (
          <>
            <p className="text-island-ui font-medium">{feedback.text}</p>
            {usualResult && usualResult.skipped.length > 0 && (
              <ul className="mt-1 list-disc pl-5 text-island-ui">
                {usualResult.skipped.map((skipped) => (
                  <li key={skipped.productId}>
                    {skipped.name}: {SKIP_REASON_TEXT[skipped.reason]}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
      {feedback?.tone === 'error' && (
        <p
          role="alert"
          className={`${CARD} px-5 py-3 text-island-ui font-medium text-danger-on-light`}
        >
          {feedback.text}
        </p>
      )}

      {hasItems ? (
        <ul aria-label="Products in your cart" className="flex flex-col gap-2">
          {view.items.map((line) => (
            <CartLineItem
              key={line.productId}
              line={line}
              onChange={(delta, doneText) =>
                run(changeLineQuantity(line.productId, delta), doneText)
              }
              onRemove={() => handleRemove(line)}
            />
          ))}
        </ul>
      ) : (
        <div className={`${CARD} flex flex-col items-start gap-2 px-5 py-4`}>
          <p className="text-island-ui">Your cart is empty. Browse the products of the island.</p>
          <Link href="/" className={PRIMARY}>
            Browse the island
          </Link>
        </div>
      )}

      <div className={`${CARD} flex flex-col gap-3 px-5 py-4`}>
        {hasItems && (
          <>
            <p className="flex items-baseline justify-between gap-3 font-display text-island-lead font-semibold">
              <span>Total</span>
              <span>{formatBells(view.totalCents)}</span>
            </p>
            {view.canCheckout && view.totalCents < MIN_ORDER_CENTS && (
              <p className="text-island-ui font-medium">{MIN_ORDER_TEXT}</p>
            )}
            {view.canCheckout && view.totalCents >= MIN_ORDER_CENTS && (
              // The payment, on Stripe's test page (#33).
              <PayButton totalCents={view.totalCents} className={PRIMARY} />
            )}
            {!view.canCheckout && (
              <p className="text-island-ui font-medium text-danger-on-light">
                Some products cannot be ordered as they are. Change or remove the lines marked
                above.
              </p>
            )}
          </>
        )}
        <div className="flex flex-wrap gap-2">
          {/* Never without the villager's click (CODING.md § 7). */}
          <button
            type="button"
            onClick={handleUsual}
            aria-disabled={isSending || undefined}
            // Paying is the main action once the cart has products.
            className={hasItems ? SECONDARY : PRIMARY}
          >
            {isSending ? 'Adding your usual products…' : 'Redo my usual cart'}
          </button>
          {hasItems && !isConfirmingEmpty && (
            <button type="button" onClick={() => setIsConfirmingEmpty(true)} className={SECONDARY}>
              Empty the cart
            </button>
          )}
        </div>
        {/* Emptying cannot be undone: a second, plain question first. */}
        {hasItems && isConfirmingEmpty && (
          <div
            role="group"
            aria-labelledby="empty-question"
            className="flex flex-wrap items-center gap-2"
          >
            <p id="empty-question" className="text-island-ui font-medium">
              Take every product out of your cart?
            </p>
            <button type="button" onClick={handleEmpty} className={PRIMARY}>
              Yes, empty it
            </button>
            <button type="button" onClick={() => setIsConfirmingEmpty(false)} className={SECONDARY}>
              No, keep it
            </button>
          </div>
        )}
      </div>
    </>
  );
}

type CartLineItemProps = {
  line: CartLine;
  onChange: (delta: number, doneText: string) => Promise<boolean>;
  onRemove: () => void;
};

// One product of the cart: its name (a link to its page), its price, its quantity with − and +,
// its total, and what prevents ordering it.
function CartLineItem({ line, onChange, onRemove }: CartLineItemProps) {
  const isAtMin = line.quantity <= 1;
  const isAtMax = line.quantity >= MAX_LINE_QUANTITY;
  const problem = problemText(line);
  const problemId = `problem-${line.productId}`;

  return (
    <li
      aria-describedby={problem ? problemId : undefined}
      className={`${CARD} flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3`}
    >
      <div className="flex min-w-0 grow basis-56 flex-col">
        <Link
          href={productPath(line.productId)}
          className="flex min-h-island-target items-center font-display text-island-lead font-medium underline-offset-2 hover:underline"
        >
          {line.name}
        </Link>
        <p className="text-island-label text-island-ink-soft">
          {formatBells(line.priceCents)} each
        </p>
        {problem && (
          <p id={problemId} className="text-island-label font-medium text-danger-on-light">
            {problem}
          </p>
        )}
      </div>

      {/* − and + never become `disabled`, which would drop the focus: at the limit, they say so. */}
      <div role="group" aria-label={`Quantity of ${line.name}`} className="flex items-center gap-1">
        <button
          type="button"
          aria-label={`One less ${line.name}`}
          aria-disabled={isAtMin || undefined}
          onClick={() => {
            if (!isAtMin) void onChange(-1, `${line.name}: ${line.quantity - 1} in your cart.`);
          }}
          className={`${SECONDARY} w-island-target px-0 aria-disabled:opacity-60`}
        >
          <span aria-hidden="true">−</span>
        </button>
        <span className="min-w-8 text-center font-display text-island-lead font-semibold">
          {line.quantity}
        </span>
        <button
          type="button"
          aria-label={`One more ${line.name}`}
          aria-disabled={isAtMax || undefined}
          onClick={() => {
            if (!isAtMax) void onChange(1, `${line.name}: ${line.quantity + 1} in your cart.`);
          }}
          className={`${SECONDARY} w-island-target px-0 aria-disabled:opacity-60`}
        >
          <span aria-hidden="true">+</span>
        </button>
      </div>

      <p className="min-w-24 text-right font-display text-island-lead font-semibold">
        <span className="sr-only">Total for {line.name}: </span>
        {formatBells(line.lineTotalCents)}
      </p>

      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${line.name} from the cart`}
        className={SECONDARY}
      >
        Remove
      </button>
    </li>
  );
}

// What prevents ordering a line, and what to do.
function problemText(line: CartLine): string | null {
  if (line.problem === 'UNAVAILABLE') return 'No longer sold. Remove it to order.';
  if (line.problem !== 'NOT_ENOUGH_STOCK') return null;
  if (line.stock.status === 'LOW') {
    return `Only ${line.stock.remaining} left. Lower the quantity to order.`;
  }
  return 'Out of stock. Remove it to order.';
}

// What "Redo my usual cart" did; the products left out are listed under it.
function usualText({ added, skipped }: UsualCart): string {
  const addedText =
    added > 0
      ? `${formatProductCount(added)} of your usual cart ${added === 1 ? 'was' : 'were'} added.`
      : 'No product was added: your usual products are already in your cart.';
  if (skipped.length === 0) return addedText;
  if (added === 0) return 'No product of your usual cart could be added:';
  return `${addedText} Not added:`;
}
