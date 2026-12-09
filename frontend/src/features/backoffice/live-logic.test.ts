import { describe, expect, it } from 'vitest';
import { announcementOf, LIVE_EVENTS } from './live-logic';

describe('announcementOf', () => {
  it('says what changed for each event the views listen to', () => {
    expect(LIVE_EVENTS.map(announcementOf)).toEqual([
      'A new order was paid: the figures are updated.',
      'The stock changed: the figures are updated.',
      'The connection came back: the figures are updated.',
    ]);
  });
});
