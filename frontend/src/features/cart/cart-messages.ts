import { UNREACHABLE_CODE, type ApiFailure } from '@/lib/api/response';
import { MAX_LINE_QUANTITY, type UsualSkipReason } from './cart.schemas';

// The words of the cart, kept apart from the components so they are tested on their own.

/** Id of the cart page's title: the focus goes back to it when the line that had it is gone. */
export const CART_TITLE_ID = 'cart-title';

/** What to tell the villager when a change of the cart failed. */
export function cartFailureText(failure: ApiFailure): string {
  switch (failure.code) {
    case UNREACHABLE_CODE:
      return 'The store cannot reach its server. Check your connection and try again.';
    case 401:
      return 'You are no longer logged in. Log in again to change your cart.';
    case 404:
      return 'This product is no longer sold.';
    case 409:
      // "Your cart is full", "Not enough stock for <name>": plain words from the site server.
      return `${failure.message}.`;
    default:
      return 'Something went wrong. Try again in a moment.';
  }
}

/** Shown when "Add" would go past the most units of one product. */
export const TOO_MANY_TEXT = `You can have at most ${MAX_LINE_QUANTITY} of one product in your cart.`;

/** Why a product of the usual cart was not put back, after its name. */
export const SKIP_REASON_TEXT: Record<UsualSkipReason, string> = {
  UNAVAILABLE: 'no longer sold',
  OUT_OF_STOCK: 'out of stock',
  CART_FULL: 'your cart is full',
};

/** "1 product" / "3 products". */
export function formatProductCount(count: number): string {
  return `${count} ${count === 1 ? 'product' : 'products'}`;
}

/** What became of the cart filled before logging in (see `mergeLocalCart`). */
export type MergeNotice = {
  /** Products put in the villager's cart. */
  added: number;
  /** Products the site server refused: no longer sold, not enough stock, cart full. */
  refused: number;
  /** Products not sent (server unreachable): they stay on this device for the next time. */
  kept: number;
};

/** The sentences that tell what happened to the cart filled before logging in. */
export function mergeNoticeText({ added, refused, kept }: MergeNotice): string[] {
  const sentences: string[] = [];
  if (added > 0) {
    sentences.push(
      `${formatProductCount(added)} you added before logging in ${added === 1 ? 'is' : 'are'} now in your cart.`,
    );
  }
  if (refused > 0) {
    sentences.push(
      `${formatProductCount(refused)} could not be added: no longer sold, not enough left, or your cart is full.`,
    );
  }
  if (kept > 0) {
    sentences.push(
      `${formatProductCount(kept)} could not be sent to the store. ${kept === 1 ? 'It stays' : 'They stay'} on this device and will be added the next time you open the store.`,
    );
  }
  return sentences;
}
