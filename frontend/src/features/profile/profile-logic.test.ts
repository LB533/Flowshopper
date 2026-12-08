import { describe, expect, it } from 'vitest';
import { NOTHING_DECLARED } from '@/features/preferences/preferences.schemas';
import type { MyData, Order } from './my-data.schemas';
import { figuresOf, formatDay, logbookOf, tabOf } from './profile-logic';

function order(id: string, status: Order['status'], quantities: number[]): Order {
  return {
    id,
    status,
    totalCents: 250 * quantities.length,
    createdAt: `2026-12-0${id}T09:00:00.000Z`,
    items: quantities.map((quantity, i) => ({ productId: `P-${i}`, quantity })),
  };
}

function dataWith(orders: Order[]): MyData {
  return {
    profile: { email: 'lea@nook.test', createdAt: '2026-07-18T22:30:00.000Z' },
    preferences: NOTHING_DECLARED,
    consents: { PERSONALIZATION: false, ANALYTICS: false },
    orders,
  };
}

describe('tabOf', () => {
  it('reads the tab of the address, and the overview for anything else', () => {
    expect(tabOf('orders')).toBe('orders');
    expect(tabOf(['settings', 'orders'])).toBe('settings');
    expect(tabOf('favourites')).toBe('overview');
    expect(tabOf(undefined)).toBe('overview');
  });
});

describe('formatDay', () => {
  it('writes the UTC day, whatever the time zone of the server', () => {
    expect(formatDay('2026-07-18T22:30:00.000Z')).toBe('18 July 2026');
  });
});

describe('figuresOf', () => {
  it('counts the paid orders only, and their units', () => {
    const data = dataWith([
      order('3', 'PENDING', [1]),
      order('2', 'CONFIRMED', [2, 1]),
      order('1', 'CONFIRMED', [1]),
      order('0', 'CANCELLED', [5]),
    ]);

    expect(figuresOf(data, new Date('2026-07-20T08:00:00.000Z'))).toEqual({
      days: 1,
      orders: 2,
      items: 4,
    });
  });

  it('never counts negative days', () => {
    expect(figuresOf(dataWith([]), new Date('2026-07-01T00:00:00.000Z')).days).toBe(0);
  });
});

describe('logbookOf', () => {
  it('gives the latest orders with their status, then the arrival on the island', () => {
    const log = logbookOf(dataWith([order('2', 'PENDING', [1]), order('1', 'CONFIRMED', [2, 1])]));

    expect(log).toEqual([
      {
        kind: 'order',
        title: 'Order · Waiting for the payment',
        text: '1 item, 2.50 bells',
        date: '2026-12-02T09:00:00.000Z',
      },
      {
        kind: 'order',
        title: 'Order · Paid',
        text: '3 items, 5.00 bells',
        date: '2026-12-01T09:00:00.000Z',
      },
      expect.objectContaining({ kind: 'arrival', title: 'Arrived on the island' }),
    ]);
  });

  it('keeps four lines at most', () => {
    const orders = ['5', '4', '3', '2', '1'].map((id) => order(id, 'CONFIRMED', [1]));

    expect(logbookOf(dataWith(orders)).map((entry) => entry.kind)).toEqual([
      'order',
      'order',
      'order',
      'order',
    ]);
  });
});
