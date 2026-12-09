import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password.js';

describe('hashPassword / verifyPassword', () => {
  it('accepts the right password', async () => {
    const hash = await hashPassword('correct horse battery');

    expect(await verifyPassword('correct horse battery', hash)).toBe(true);
  });

  it('refuses a wrong password', async () => {
    const hash = await hashPassword('correct horse battery');

    expect(await verifyPassword('correct horse batterz', hash)).toBe(false);
  });

  it('uses a new salt every time', async () => {
    const first = await hashPassword('same password here');
    const second = await hashPassword('same password here');

    expect(first).not.toBe(second);
  });

  it('tells apart long passwords that only differ after 72 characters', async () => {
    const start = 'a'.repeat(80);
    const hash = await hashPassword(`${start}1`);

    expect(await verifyPassword(`${start}2`, hash)).toBe(false);
  });

  it('refuses a hash in another format', async () => {
    expect(await verifyPassword('anything at all', 'not-a-bcrypt-hash')).toBe(false);
  });

  it('accepts the hashes made before by bcryptjs, so no villager has to reset a password', async () => {
    // bcryptjs, cost 4, of 'correct horse battery' with the test pepper (vitest.config.ts).
    const madeByBcryptjs = '$2b$04$FcubwRRPPNsJ7EFtkYsnVuptberzKlQNR6418rVrWol.wTjPvS9ta';

    expect(await verifyPassword('correct horse battery', madeByBcryptjs)).toBe(true);
    expect(await verifyPassword('correct horse batterz', madeByBcryptjs)).toBe(false);
  });

  it('keeps the cost of 12', async () => {
    expect(await hashPassword('correct horse battery')).toMatch(/^\$2b\$12\$/);
  });
});
