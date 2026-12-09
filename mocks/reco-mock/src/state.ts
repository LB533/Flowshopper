// What the events and the erasures change in the mock's answers (CONTRACT.md § 4.5, § 5). Kept in
// memory: a restart starts from the provided data again, which is what a mock is for.

import type { Product } from './data.ts';

export class MockState {
  // The newest stock of each product and when it was set: batches are not sorted, so an older
  // event changes nothing (§ 4.5).
  #stock = new Map<string, { quantity: number; at: number }>();
  #dismissed = new Map<string, Set<string>>();
  #erased = new Set<string>();
  #seenEvents = new Set<string>();

  stockOf(product: Product): number {
    return this.#stock.get(product.id)?.quantity ?? product.stock;
  }

  setStock(productId: string, quantity: number, at: string): void {
    // Compared as instants: two events may write their time with different offsets.
    const time = Date.parse(at);
    const current = this.#stock.get(productId);
    if (current && current.at > time) return;
    this.#stock.set(productId, { quantity, at: time });
  }

  /** § 4.5: a dismissed product is never suggested again to that villager. */
  dismiss(villagerId: string, productId: string): void {
    const set = this.#dismissed.get(villagerId) ?? new Set<string>();
    set.add(productId);
    this.#dismissed.set(villagerId, set);
  }

  isDismissed(villagerId: string, productId: string): boolean {
    return this.#dismissed.get(villagerId)?.has(productId) ?? false;
  }

  /** § 5: everything about the villager goes, and their data is never used again. */
  erase(villagerId: string): void {
    this.#dismissed.delete(villagerId);
    this.#erased.add(villagerId);
  }

  isErased(villagerId: string): boolean {
    return this.#erased.has(villagerId);
  }

  /** § 4.1: true the first time an event id is seen; an event received twice counts once. */
  firstTime(eventId: string): boolean {
    if (this.#seenEvents.has(eventId)) return false;
    this.#seenEvents.add(eventId);
    return true;
  }
}
