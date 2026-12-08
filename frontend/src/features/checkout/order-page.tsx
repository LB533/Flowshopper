import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { formatBells } from '@/lib/format';
import { RetryButton } from '@/ui/retry-button';
import { StatusMessage } from '@/ui/status-message';
import { ORDER_TEXTS } from './checkout-logic';
import type { Order } from './checkout.schemas';
import { OrderWatch } from './order-watch';
import { readOrder } from './read-order';

const CARD = 'rounded-island-card bg-white px-5 py-4 shadow-island-card';
const LINK =
  'flex h-island-target items-center justify-center rounded-island-button bg-island-action px-4 font-display text-island-ui font-medium text-island-on-action';

/**
 * The page Stripe sends the villager back to after paying (#33): the state of the order, read on
 * the server. While the webhook has not confirmed it, the page reads it again by itself.
 */
export function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="flex flex-col gap-3 rounded-island-panel px-5 pt-5 pb-5 island-glass-clear phone:rounded-island-sheet phone:px-2.25 phone:pt-2.25">
      <Suspense
        fallback={
          <div className={CARD}>
            <StatusMessage surface="light">Loading your order…</StatusMessage>
          </div>
        }
      >
        <OrderFromServer params={params} />
      </Suspense>
    </div>
  );
}

async function OrderFromServer({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await readOrder(id);
  if (!result.success && result.code === 401) {
    redirect(`/login?next=${encodeURIComponent(`/orders/${id}`)}`);
  }
  if (!result.success && result.code === 404) {
    return (
      <OrderHeader title="We cannot find this order">
        <p className="text-island-lead">
          It may belong to another account. Your orders are listed in your account.
        </p>
        <Link href="/account?tab=orders" className={`${LINK} self-start`}>
          See my orders
        </Link>
      </OrderHeader>
    );
  }
  if (!result.success) {
    return (
      <OrderHeader title="Your order">
        <StatusMessage surface="light" tone="danger">
          Your order cannot be shown right now. The store is having trouble reaching its server.
        </StatusMessage>
        <RetryButton className={`${LINK} self-start`} />
      </OrderHeader>
    );
  }
  return <OrderDetails order={result.data} />;
}

function OrderDetails({ order }: { order: Order }) {
  const { title, text } = ORDER_TEXTS[order.status];
  const isPaid = order.status === 'CONFIRMED';
  const isFailed = order.status === 'CANCELLED' || order.status === 'EXPIRED';

  return (
    <>
      <OrderHeader title={title}>
        <p role="status" className="text-island-lead">
          {text}
        </p>
        {order.status === 'PENDING' && <OrderWatch />}
        {isFailed && (
          <Link href="/cart" className={`${LINK} self-start`}>
            Back to my cart
          </Link>
        )}
      </OrderHeader>
      <section aria-labelledby="order-lines" className={`${CARD} flex flex-col gap-3`}>
        <h2 id="order-lines" className="font-display text-island-lead font-semibold">
          {isPaid ? 'Your order' : 'The order'}
        </h2>
        <ul className="flex flex-col gap-2">
          {order.items.map((item) => (
            <li key={item.productId} className="flex flex-wrap justify-between gap-x-4">
              <span>
                {item.quantity} × {item.name}
              </span>
              <span>{formatBells(item.unitPriceCents * item.quantity)}</span>
            </li>
          ))}
        </ul>
        <p className="flex items-baseline justify-between gap-3 border-t border-island-ink/20 pt-3 font-display text-island-lead font-semibold">
          <span>Total</span>
          <span>{formatBells(order.totalCents)}</span>
        </p>
      </section>
      {isPaid && (
        <Link href="/" className={`${LINK} self-start`}>
          Back to the island
        </Link>
      )}
    </>
  );
}

function OrderHeader({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <header className={`${CARD} flex flex-col gap-3`}>
      <h1 className="font-display text-island-title font-semibold tracking-tight phone:text-island-title-sm">
        {title}
      </h1>
      {children}
    </header>
  );
}
