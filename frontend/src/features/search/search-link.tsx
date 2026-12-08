import Link from 'next/link';
import { SearchIcon } from './search-icon';
import { SEARCH_PATH } from './search-params';

/**
 * The phone's way to search from the island bar, where a field has no room (#108): a magnifying
 * glass that opens the results page, whose field then has the focus.
 */
export function SearchLink({ className }: { className?: string }) {
  return (
    <Link
      href={SEARCH_PATH}
      className={`size-island-target items-center justify-center rounded-island-button text-island-ink hover:bg-white/70 ${className ?? ''}`}
    >
      <SearchIcon />
      <span className="sr-only">Search the store</span>
    </Link>
  );
}
