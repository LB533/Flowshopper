import { createHmac } from 'node:crypto';
import { hash, verify } from '@node-rs/bcrypt';
import { env } from '../config/env.js';

/**
 * bcrypt cost: 2^12 rounds, about a quarter of a second per hash. Native, on Node's worker
 * threads (#54, docs/ARCHITECTURE.md § Performance): a login never blocks the other requests.
 * The hashes made before (bcryptjs, `$2a`/`$2b`) stay valid.
 */
const BCRYPT_COST = 12;

// The pepper is a secret of the server (PASSWORD_PEPPER), never stored in the database: a stolen
// copy of the database is not enough to test passwords. The HMAC also turns any password into
// 44 characters, so bcrypt's 72-byte limit never cuts a long password.
function withPepper(password: string): string {
  return createHmac('sha256', env.PASSWORD_PEPPER).update(password).digest('base64');
}

/** Hashes a password: pepper, then bcrypt with a new random salt (stored inside the hash). */
export function hashPassword(password: string): Promise<string> {
  return hash(withPepper(password), { cost: BCRYPT_COST });
}

/** True when the password matches the hash; false for a hash in another format. */
export function verifyPassword(password: string, stored: string): Promise<boolean> {
  return verify(withPepper(password), stored);
}
