import Link from 'next/link';
import { readAccount } from '@/features/auth/session';
import { ProductPanel } from '@/features/catalog/product-details';
import { readRecoList } from './read-recommendations';
import { RecoList } from './reco-list';
import type { RecoList as List } from './reco.schemas';

/** The page's lists, in the order of the page, each with its title (#39). */
type Shelf = { list: List; title: string };

/**
 * "For you" (#39, DECISIONS.md "Suggestions"): the suggestions, one list under the other. A
 * villager with a history gets their usual products and the ones picked for them; a new one,
 * their first picks from the categories they like; everyone, the island's best sellers. A list
 * the site server cannot give is left out, without an error.
 */
export async function ForYouPage() {
  const account = await readAccount();
  const [usual, forYou, coldStart, popular] = await Promise.all([
    account ? readRecoList('USUAL') : null,
    account ? readRecoList('FOR_YOU') : null,
    account ? readRecoList('COLD_START') : null,
    readRecoList('POPULAR'),
  ]);
  const hasHistory = usual !== null || forYou !== null;
  const shelves: Shelf[] = [
    usual && { list: usual, title: 'Your usual products' },
    forYou && { list: forYou, title: 'Picked for you' },
    // A new villager: the AI has nothing of theirs yet, but knows what they like.
    !hasHistory && coldStart && { list: coldStart, title: 'To get you started' },
    popular && { list: popular, title: 'Popular on the island' },
  ].filter((shelf): shelf is Shelf => Boolean(shelf));

  return (
    <ProductPanel>
      <div className="flex flex-col gap-1 rounded-island-card bg-white px-5 py-4 shadow-island-card">
        <h1 className="font-display text-island-title-sm font-semibold">For you</h1>
        <p className="text-island-label text-island-ink-soft">
          {account
            ? 'Suggestions from your orders and from the island. Nothing goes in your cart unless you add it.'
            : 'The island’s favourites. Nothing goes in your cart unless you add it.'}
        </p>
        {!account && (
          <Link
            href="/login?next=%2Ffor-you"
            className="flex min-h-island-target items-center self-start font-medium underline underline-offset-2"
          >
            Log in for suggestions from your own orders
          </Link>
        )}
      </div>
      {shelves.length === 0 ? (
        <p role="status" className="rounded-island-card bg-white px-5 py-4 shadow-island-card">
          No suggestion right now. Come back a little later.
        </p>
      ) : (
        shelves.map(({ list, title }) => (
          <div key={list.type} className="rounded-island-card bg-island-room px-4 py-4">
            <RecoList list={list} title={title} />
          </div>
        ))
      )}
    </ProductPanel>
  );
}
