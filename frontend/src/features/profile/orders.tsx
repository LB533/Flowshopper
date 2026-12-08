import Link from 'next/link';
import { formatBells } from '@/lib/format';
import type { Order } from './my-data.schemas';
import { BOX, CARD, CARD_TITLE } from './card';
import { ParcelIcon } from './profile-icons';
import { formatDay, itemCount, plural, STATUS_TEXT } from './profile-logic';

/**
 * "Your orders": every order the site server holds, newest first, with its status. A new
 * villager has none yet, and the page says so.
 */
export function Orders({ orders }: { orders: Order[] }) {
  return (
    <section aria-labelledby="orders-title" className={`flex flex-col gap-3.5 p-5.5 ${CARD}`}>
      <h2 id="orders-title" className={CARD_TITLE}>
        Your orders
      </h2>
      {orders.length === 0 ? (
        <div className="flex flex-col items-start gap-2">
          <p>You have no order yet.</p>
          <Link
            href="/"
            className="flex min-h-island-target items-center font-semibold text-account-green underline underline-offset-2"
          >
            Visit the island
          </Link>
        </div>
      ) : (
        <ol className="flex flex-col gap-2.5">
          {orders.map((order) => (
            <li key={order.id} className={`flex flex-wrap items-center gap-3.5 px-3.5 py-3 ${BOX}`}>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-account-medal">
                <ParcelIcon />
              </span>
              <div className="min-w-0 grow">
                <p className="text-island-label font-bold">
                  <time dateTime={order.createdAt}>{formatDay(order.createdAt)}</time>
                </p>
                <p className="text-island-note text-island-ink-soft">
                  {plural(itemCount(order), 'item')}, {formatBells(order.totalCents)}
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-island-caption font-bold ${
                  order.status === 'CONFIRMED'
                    ? 'bg-account-green text-white'
                    : 'border-2 border-account-card-edge bg-account-card'
                }`}
              >
                {STATUS_TEXT[order.status]}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
