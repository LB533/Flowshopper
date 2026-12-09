import { MIN_PASSWORD_LENGTH } from './auth.schemas';

/** Levels of the strength meter of the sign-up form (SPEC § 8 bis): 0 = nothing typed yet. */
export type StrengthLevel = 0 | 1 | 2 | 3 | 4;

export const STRENGTH_WORDS: Record<StrengthLevel, string> = {
  0: 'Weak',
  1: 'Weak',
  2: 'Fair',
  3: 'Strong',
  4: 'Very strong',
};

/** Length that earns the last point without a symbol: a long sentence is strong too. */
const LONG_PASSWORD = 16;

/**
 * How strong a password looks, from 1 to 4, like the kit's meter but with the server's minimum
 * (12 characters instead of 8): one point for the length, one for upper and lower case, one for
 * a digit, one for a symbol or a long password. Only a hint: the server only asks for 12
 * characters.
 */
export function passwordStrength(password: string): StrengthLevel {
  if (password.length === 0) return 0;
  let score = 0;
  if (password.length >= MIN_PASSWORD_LENGTH) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password) || password.length >= LONG_PASSWORD) score += 1;
  // Something typed is at least "Weak", even with no point yet.
  return Math.max(1, score) as StrengthLevel;
}
