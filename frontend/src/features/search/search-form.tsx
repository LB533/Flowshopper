'use client';

import { SEARCH_FORM_ID } from './search-filters';
import { SearchIcon } from './search-icon';
import { SEARCH_PATH } from './search-params';
import { useSearchSubmit } from './use-search-submit';

type SearchFormProps = {
  /** The words of the search shown now. */
  q: string;
};

/**
 * The search field of the results page. The filters, beside the results, belong to this form
 * through their `form` attribute: "Search" sends them too, and "Show results" sends the words.
 */
export function SearchForm({ q }: SearchFormProps) {
  const onSubmit = useSearchSubmit();

  return (
    <form
      id={SEARCH_FORM_ID}
      role="search"
      aria-label="Search the store"
      action={SEARCH_PATH}
      onSubmit={onSubmit}
      className="flex flex-col gap-1"
    >
      <label htmlFor="search-words" className="font-display text-island-ui font-medium">
        What are you looking for?
      </label>
      <div className="flex gap-2">
        <input
          // Drawn again when the words of the address change (Back, a link).
          key={q}
          id="search-words"
          type="search"
          name="q"
          maxLength={100}
          defaultValue={q}
          // Coming from the phone's magnifying glass, or with nothing yet: the page has nothing
          // else to do, so the field is ready to type (chosen by the store owner for #108).
          // eslint-disable-next-line jsx-a11y/no-autofocus -- only on an empty search page
          autoFocus={q === ''}
          className="h-island-target min-w-0 grow rounded-island-control border border-island-ink/25 bg-white px-3 font-display text-island-ui"
        />
        <button
          type="submit"
          className="flex h-island-target shrink-0 cursor-pointer items-center gap-2 rounded-island-button bg-island-action px-4 font-display text-island-ui font-medium text-island-on-action"
        >
          <SearchIcon />
          Search
        </button>
      </div>
    </form>
  );
}
