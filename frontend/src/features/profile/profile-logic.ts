import { formatBells } from '@/lib/format';
import type { MyData, Order, OrderStatus } from './my-data.schemas';

// What the profile page says about the villager, from the site server's data only (DECISIONS.md
// "Profile page"): nothing here is invented, so a new villager simply has less to show.

/** The tabs of the page, in the URL (`?tab=`), so they work without JavaScript. */
export const TABS = [
  { id: 'overview', name: 'Overview & passport' },
  { id: 'orders', name: 'Your orders' },
  { id: 'settings', name: 'Settings' },
] as const;

export type TabId = (typeof TABS)[number]['id'];

/** The tab of the URL; anything unknown is the overview. */
export function tabOf(value: string | string[] | undefined): TabId {
  const tab = Array.isArray(value) ? value[0] : value;
  return TABS.find((t) => t.id === tab)?.id ?? 'overview';
}

const DATE = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "18 July 2026": the day of an ISO date, the same on the server and in every time zone. */
export function formatDay(iso: string): string {
  return DATE.format(new Date(iso));
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days between two instants, never negative. */
export function daysBetween(fromIso: string, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(fromIso).getTime()) / DAY_MS));
}

/** "1 day", "12 days". */
export function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

/** What each order status means for the villager (backend OrderStatus). */
export const STATUS_TEXT: Record<OrderStatus, string> = {
  CONFIRMED: 'Paid',
  PENDING: 'Waiting for the payment',
  CANCELLED: 'Payment refused',
  EXPIRED: 'Not finished',
};

/** Units of every product of the order. */
export function itemCount(order: Order): number {
  return order.items.reduce((sum, item) => sum + item.quantity, 0);
}

export type Figures = {
  /** Days since the account was created. */
  days: number;
  /** Paid orders only: the others were never bought. */
  orders: number;
  /** Units of the paid orders. */
  items: number;
};

export function figuresOf(data: MyData, now: Date): Figures {
  const paid = data.orders.filter((order) => order.status === 'CONFIRMED');
  return {
    days: daysBetween(data.profile.createdAt, now),
    orders: paid.length,
    items: paid.reduce((sum, order) => sum + itemCount(order), 0),
  };
}

export type LogEntry = {
  kind: 'order' | 'arrival';
  title: string;
  text: string;
  date: string;
};

/** Most recent entries of the logbook. */
const LOG_SIZE = 4;

/**
 * The logbook: the latest orders, newest first, and the arrival on the island when there is room.
 * Every line comes from the data: an order and its status, or the account's creation.
 */
export function logbookOf(data: MyData): LogEntry[] {
  const orders: LogEntry[] = data.orders.slice(0, LOG_SIZE).map((order) => ({
    kind: 'order',
    title: `Order · ${STATUS_TEXT[order.status]}`,
    text: `${plural(itemCount(order), 'item')}, ${formatBells(order.totalCents)}`,
    date: order.createdAt,
  }));
  const arrival: LogEntry = {
    kind: 'arrival',
    title: 'Arrived on the island',
    text: 'Your passport was created.',
    date: data.profile.createdAt,
  };
  return orders.length < LOG_SIZE ? [...orders, arrival] : orders;
}
