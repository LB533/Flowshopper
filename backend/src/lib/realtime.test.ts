import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.stubEnv('SITE_ORIGIN', 'http://localhost:3000');

const { realtime, publishOrderConfirmed, publishStockUpdated } = await import('./realtime.js');

describe('realtime event publishing', () => {
  const emit = vi.fn();
  const to = vi.fn((_room: string) => ({ emit }));

  beforeEach(() => {
    vi.clearAllMocks();

    vi.spyOn(realtime, 'to').mockImplementation((room) => {
      return to(Array.isArray(room) ? room.join(',') : room) as never;
    });
  });

  it('publishes order confirmation to the villager and authorized back-office rooms', () => {
    const payload = {
      orderId: 'order-123',
      status: 'CONFIRMED' as const,
      confirmedAt: new Date('2026-12-08T10:00:00.000Z'),
    };

    publishOrderConfirmed(payload, 'villager-123');

    expect(to.mock.calls.map(([room]) => room)).toEqual([
      'villager:villager-123',
      'backoffice:ADMIN',
      'backoffice:STORE_MANAGER',
    ]);

    expect(emit).toHaveBeenCalledTimes(3);
    expect(emit).toHaveBeenCalledWith('order.confirmed', payload);
  });

  it('publishes order confirmation to back-office rooms without a villager ID', () => {
    const payload = {
      orderId: 'order-456',
      status: 'CONFIRMED' as const,
      confirmedAt: new Date('2026-12-08T10:00:00.000Z'),
    };

    publishOrderConfirmed(payload, null);

    expect(to.mock.calls.map(([room]) => room)).toEqual([
      'backoffice:ADMIN',
      'backoffice:STORE_MANAGER',
    ]);

    expect(emit).toHaveBeenCalledTimes(2);
    expect(emit).toHaveBeenCalledWith('order.confirmed', payload);
  });

  it('publishes stock updates to the stock room', () => {
    const payload = {
      orderId: 'order-789',
      changes: [
        {
          productId: 'product-123',
          quantity: 4,
          updatedAt: new Date('2026-12-08T10:00:00.000Z'),
        },
      ],
      occurredAt: new Date('2026-12-08T10:00:00.000Z'),
    };

    publishStockUpdated(payload);

    expect(to).toHaveBeenCalledWith('stock');
    expect(to).toHaveBeenCalledOnce();
    expect(emit).toHaveBeenCalledOnce();
    expect(emit).toHaveBeenCalledWith('stock.updated', payload);
  });
});
