'use client';

import { SearchIcon } from './search-icon';
import { SEARCH_PATH } from './search-params';
import { useSearchSubmit } from './use-search-submit';

type SearchBoxProps = {
  /** "island": the glass bars of the island; "site": the header of the plain pages. */
  look: 'island' | 'site';
  /** Extra classes, to place it in its bar. */
  className?: string;
};

const LOOKS = {
  island: {
    form: 'rounded-island-button bg-white/85 shadow-island-chip',
    input: 'h-island-target font-display text-island-ui placeholder:text-island-ink-soft',
    button: 'size-island-target rounded-island-button text-island-ink hover:bg-white',
  },
  site: {
    form: 'rounded-lg border border-muted bg-surface',
    input: 'min-h-target placeholder:text-muted',
    button: 'size-target rounded-lg hover:bg-surface-raised',
  },
} as const;

/**
 * The search field of the bars (#108): words, then Enter or the magnifying glass, and the
 * results page opens (`/search?q=…`). A search landmark, so screen readers can jump to it.
 */
export function SearchBox({ look, className }: SearchBoxProps) {
  const onSubmit = useSearchSubmit();
  const styles = LOOKS[look];

  return (
    <form
      role="search"
      aria-label="Search the store"
      action={SEARCH_PATH}
      onSubmit={onSubmit}
      className={`flex items-center ${styles.form} ${className ?? ''}`}
    >
      {/* The placeholder is a hint only: the field is named by its own label. */}
      <label htmlFor={`search-box-${look}`} className="sr-only">
        Search the store
      </label>
      <input
        id={`search-box-${look}`}
        type="search"
        name="q"
        maxLength={100}
        placeholder="Search the store"
        className={`min-w-0 grow bg-transparent pl-3 ${styles.input}`}
      />
      <button
        type="submit"
        className={`flex shrink-0 cursor-pointer items-center justify-center ${styles.button}`}
      >
        <SearchIcon />
        <span className="sr-only">Search</span>
      </button>
    </form>
  );
}
