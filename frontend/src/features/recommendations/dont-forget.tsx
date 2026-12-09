import { Suspense } from 'react';
import { readAccount } from '@/features/auth/session';
import { DontForgetCard } from './dont-forget-card';
import { readRecoList } from './read-recommendations';

/** Products in the card: a reminder, not a shelf. */
const SHOWN = 3;

/**
 * "Don't forget…" (#39, DECISIONS.md "Suggestions"): on opening the island, what a villager with
 * a history buys again and again. Read on the server without holding up the island: until it
 * comes, and when there is nothing (a visitor, a new villager, a site server in trouble), there
 * is no card at all.
 */
export function DontForget() {
  return (
    <Suspense fallback={null}>
      <DontForgetList />
    </Suspense>
  );
}

async function DontForgetList() {
  if (!(await readAccount())) return null;
  const list = await readRecoList('BUY_AGAIN');
  if (!list) return null;
  return <DontForgetCard list={{ ...list, items: list.items.slice(0, SHOWN) }} />;
}
