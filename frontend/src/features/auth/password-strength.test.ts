import { describe, expect, it } from 'vitest';
import { passwordStrength, STRENGTH_WORDS } from './password-strength';

describe('passwordStrength', () => {
  it('is 0 before anything is typed', () => {
    expect(passwordStrength('')).toBe(0);
  });

  it('is at least weak as soon as something is typed', () => {
    expect(passwordStrength('a')).toBe(1);
    expect(STRENGTH_WORDS[passwordStrength('a')]).toBe('Weak');
  });

  it('gives a point for each kind of character, and for the length', () => {
    expect(passwordStrength('abcdefghijkl')).toBe(1);
    expect(passwordStrength('Abcdefghijkl')).toBe(2);
    expect(passwordStrength('Abcdefghijk1')).toBe(3);
    expect(passwordStrength('Abcdefghij1!')).toBe(4);
  });

  it('counts a long sentence as strong as a symbol', () => {
    expect(passwordStrength('Sunny island 2026')).toBe(4);
    expect(passwordStrength('sunnyislandmorning')).toBe(2);
  });
});
