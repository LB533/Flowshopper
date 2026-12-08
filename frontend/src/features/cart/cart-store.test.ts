import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiSend } from '@/lib/api/browser';
import type { CartLine, CartView } from './cart.schemas';
import {
  addToCart,
  CART_STORAGE_KEY,
  changeLineQuantity,
  connectCart,
  resetCartStoreForTests,
  useCartCount,
  useMergeNotice,
} from './cart-store';

// The site server is replaced: each test says what it answers.
vi.mock('@/lib/api/browser', () => ({ apiSend: vi.fn() }));
const send = vi.mocked(apiSend);

function line(productId: string, quantity: number): CartLine {
  return {
    productId,
    name: `Product ${productId}`,
    imageUrl: null,
    priceCents: 100,
    quantity,
    lineTotalCents: 100 * quantity,
    stock: { status: 'IN_STOCK' },
    problem: null,
  };
}

function cart(...lines: CartLine[]): CartView {
  return {
    items: lines,
    totalCents: lines.reduce((total, item) => total + item.lineTotalCents, 0),
    canCheckout: lines.length > 0,
  };
}

// The site server sets the quantity it is sent and answers with the whole cart.
function answerLikeTheServer(start: CartView) {
  let current = start;
  send.mockImplementation(async (path, options) => {
    const productId = decodeURIComponent(path.split('/').pop() ?? '');
    const { quantity } = options.body as { quantity: number };
    const others = current.items.filter((item) => item.productId !== productId);
    current = cart(...others, line(productId, quantity));
    return { success: true, code: 200, data: current as never };
  });
}

function savedLocalCart(): unknown {
  return JSON.parse(window.localStorage.getItem(CART_STORAGE_KEY) ?? 'null');
}

beforeEach(() => {
  resetCartStoreForTests();
  window.localStorage.clear();
  send.mockReset();
});

describe('the cart of a visitor', () => {
  it('keeps the products on the device and counts them', async () => {
    const { result } = renderHook(() => useCartCount());
    act(() => connectCart(null));

    await act(() => addToCart('A'));
    await act(() => addToCart('A'));

    expect(result.current).toBe(2);
    expect(savedLocalCart()).toEqual({ A: 2 });
    expect(send).not.toHaveBeenCalled();
  });

  it('waits to know who is there before adding', async () => {
    const adding = addToCart('A');

    connectCart(null);
    await adding;

    expect(savedLocalCart()).toEqual({ A: 1 });
  });
});

describe('the cart of a logged-in villager', () => {
  it('sends one more of the product, with the list it was added from', async () => {
    answerLikeTheServer(cart(line('A', 2)));
    connectCart(cart(line('A', 2)));

    await addToCart('A', 'SIMILAR');

    expect(send).toHaveBeenCalledWith('/cart/items/A', {
      method: 'PUT',
      body: { quantity: 3, addedFrom: 'SIMILAR' },
      dataSchema: expect.anything(),
    });
  });

  it('counts two quick clicks as two', async () => {
    answerLikeTheServer(cart());
    const { result } = renderHook(() => useCartCount());
    act(() => connectCart(cart()));

    await act(() => Promise.all([addToCart('A'), addToCart('A')]));

    expect(send).toHaveBeenLastCalledWith(
      '/cart/items/A',
      expect.objectContaining({ body: { quantity: 2, addedFrom: undefined } }),
    );
    expect(result.current).toBe(2);
  });

  it('refuses a 100th unit of a product without asking the server', async () => {
    connectCart(cart(line('A', 99)));

    const change = await changeLineQuantity('A', 1);

    expect(change).toEqual({ success: false, message: expect.stringContaining('at most 99') });
    expect(send).not.toHaveBeenCalled();
  });

  it('says why the server refused', async () => {
    send.mockResolvedValue({ success: false, code: 409, message: 'Your cart is full' });
    connectCart(cart());

    const change = await addToCart('A');

    expect(change).toEqual({ success: false, message: 'Your cart is full.' });
  });
});

describe('logging in with a cart on the device', () => {
  it('adds it to the villager cart, then forgets it', async () => {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ A: 2, B: 1 }));
    answerLikeTheServer(cart(line('A', 1)));
    const { result } = renderHook(() => ({ count: useCartCount(), notice: useMergeNotice() }));

    act(() => connectCart(cart(line('A', 1))));
    // A change that sends nothing, queued after the merge: awaiting it waits for the merge.
    await act(() => changeLineQuantity('X', 0));

    expect(send).toHaveBeenCalledWith(
      '/cart/items/A',
      expect.objectContaining({ body: { quantity: 3, addedFrom: undefined } }),
    );
    expect(send).toHaveBeenCalledWith(
      '/cart/items/B',
      expect.objectContaining({ body: { quantity: 1, addedFrom: undefined } }),
    );
    expect(result.current.count).toBe(4);
    expect(result.current.notice).toEqual({ added: 2, refused: 0, kept: 0 });
    expect(savedLocalCart()).toBeNull();
  });

  it('drops what the server refuses and keeps what could not be sent', async () => {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ GONE: 1, LATER: 2 }));
    send.mockImplementation(async (path) =>
      path.endsWith('GONE')
        ? { success: false, code: 404, message: 'Product not available' }
        : { success: false, code: 0, message: 'Site server unreachable' },
    );
    const { result } = renderHook(() => useMergeNotice());

    act(() => connectCart(cart()));
    // A change that sends nothing, queued after the merge: awaiting it waits for the merge.
    await act(() => changeLineQuantity('X', 0));

    expect(result.current).toEqual({ added: 0, refused: 1, kept: 1 });
    expect(savedLocalCart()).toEqual({ LATER: 2 });
  });
});
