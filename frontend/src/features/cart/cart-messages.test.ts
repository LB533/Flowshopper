import { describe, expect, it } from 'vitest';
import { cartFailureText, mergeNoticeText } from './cart-messages';

describe('cartFailureText', () => {
  it('asks to check the connection when the server is out of reach', () => {
    expect(cartFailureText({ success: false, code: 0, message: 'x' })).toMatch(/connection/);
  });

  it('asks to log in again when the session has ended', () => {
    expect(cartFailureText({ success: false, code: 401, message: 'x' })).toMatch(/Log in again/);
  });

  it('gives the words of the server for a stock or a full cart', () => {
    const failure = { success: false as const, code: 409, message: 'Not enough stock for Rice' };

    expect(cartFailureText(failure)).toBe('Not enough stock for Rice.');
  });
});

describe('mergeNoticeText', () => {
  it('says what was added, refused and kept', () => {
    expect(mergeNoticeText({ added: 1, refused: 2, kept: 0 })).toEqual([
      '1 product you added before logging in is now in your cart.',
      '2 products could not be added: no longer sold, not enough left, or your cart is full.',
    ]);
  });

  it('says that products not sent stay on the device', () => {
    expect(mergeNoticeText({ added: 0, refused: 0, kept: 1 })[0]).toMatch(
      /It stays on this device/,
    );
  });
});
