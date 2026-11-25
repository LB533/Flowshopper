import { createHmac } from 'node:crypto';

/** Hex characters kept from the HMAC. 8 characters keep collisions below 0.01 % for 1,000 villagers. */
export const PSEUDONYM_HEX_LENGTH = 8;

/**
 * Pseudonym shown in the back-office instead of the villager id, e.g. "Villager-7F3A9C1B".
 * HMAC-SHA256 of the id with a secret key: stable for an id, and the id cannot be read from it.
 * Used by the seed and by the signup, so both always produce the same pseudonym.
 */
export function pseudonymFor(villagerId: string, secret: string): string {
  if (!secret) {
    throw new Error('A pseudonym secret is required');
  }
  const digest = createHmac('sha256', secret).update(villagerId).digest('hex');
  return `Villager-${digest.slice(0, PSEUDONYM_HEX_LENGTH).toUpperCase()}`;
}
