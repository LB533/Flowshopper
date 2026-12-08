import { describe, expect, it } from 'vitest';
import { hasSimulatorKey } from './simulated-traffic.js';

const KEY = 'a-simulator-key-of-at-least-32-characters';

describe('hasSimulatorKey', () => {
  it('accepts the simulator key', () => {
    expect(hasSimulatorKey(KEY, KEY)).toBe(true);
  });

  it('refuses another key, even one that starts like it', () => {
    expect(hasSimulatorKey(`${KEY}-x`, KEY)).toBe(false);
    expect(hasSimulatorKey(KEY.slice(0, -1), KEY)).toBe(false);
  });

  it('refuses a request without the header', () => {
    expect(hasSimulatorKey(undefined, KEY)).toBe(false);
  });

  it('marks nothing when no key is set (production), whatever the header', () => {
    expect(hasSimulatorKey(KEY, undefined)).toBe(false);
    expect(hasSimulatorKey('', '')).toBe(false);
  });
});
