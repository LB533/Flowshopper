// Live updates of the back-office (#44): what the site server pushes, and what the view says.

/** The events of the site server's Socket.IO server (backend `lib/realtime.ts`) a view listens to. */
export const LIVE_EVENTS = ['order.confirmed', 'stock.updated', 'state.sync.required'] as const;

export type LiveEvent = (typeof LIVE_EVENTS)[number];

/** The polite announcement after the view was read again. */
export function announcementOf(event: LiveEvent): string {
  switch (event) {
    case 'order.confirmed':
      return 'A new order was paid: the figures are updated.';
    case 'stock.updated':
      return 'The stock changed: the figures are updated.';
    case 'state.sync.required':
      return 'The connection came back: the figures are updated.';
  }
}

export type LiveState = 'connecting' | 'on' | 'off';

/** What the view says about its live updates. */
export const LIVE_STATE_TEXTS: Record<LiveState, string> = {
  connecting: 'Live updates: connecting…',
  on: 'Live updates: on',
  off: 'Live updates: off. Reload the page to see the latest figures.',
};
