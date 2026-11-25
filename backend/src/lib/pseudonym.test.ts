import { describe, expect, it } from 'vitest';
import { PSEUDONYM_HEX_LENGTH, pseudonymFor } from './pseudonym.js';

const SECRET = 'a-test-secret-of-sufficient-length';

describe('pseudonymFor', () => {
  it('is stable for the same id and secret', () => {
    expect(pseudonymFor('V-0001', SECRET)).toBe(pseudonymFor('V-0001', SECRET));
  });

  it('differs for two ids', () => {
    expect(pseudonymFor('V-0001', SECRET)).not.toBe(pseudonymFor('V-0002', SECRET));
  });

  it('depends on the secret', () => {
    expect(pseudonymFor('V-0001', SECRET)).not.toBe(pseudonymFor('V-0001', `${SECRET}-other`));
  });

  it('never contains the id in clear', () => {
    const pseudonym = pseudonymFor('V-0001', SECRET);

    expect(pseudonym).not.toContain('V-0001');
    expect(pseudonym).not.toContain('0001');
  });

  it('has the expected format', () => {
    expect(pseudonymFor('V-0001', SECRET)).toMatch(
      new RegExp(`^Villager-[0-9A-F]{${PSEUDONYM_HEX_LENGTH}}$`),
    );
  });

  it('requires a secret', () => {
    expect(() => pseudonymFor('V-0001', '')).toThrow(/secret/);
  });
});
