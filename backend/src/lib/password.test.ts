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
});
