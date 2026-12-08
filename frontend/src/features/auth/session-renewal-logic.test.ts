import { describe, expect, it } from 'vitest';
import { isRenewalDue, RENEW_EVERY_MS } from './session-renewal-logic';

const NOW = 1_800_000_000_000;

describe('isRenewalDue', () => {
  it('asks when this device never asked, or kept something unreadable', () => {
    expect(isRenewalDue(null, NOW)).toBe(true);
    expect(isRenewalDue('', NOW)).toBe(true);
    expect(isRenewalDue('not a time', NOW)).toBe(true);
  });

  it('asks again only after an hour', () => {
    expect(isRenewalDue(String(NOW - RENEW_EVERY_MS + 1), NOW)).toBe(false);
    expect(isRenewalDue(String(NOW - RENEW_EVERY_MS), NOW)).toBe(true);
  });

  it('asks when the stored time is in the future', () => {
    expect(isRenewalDue(String(NOW + 1000), NOW)).toBe(true);
  });
});
