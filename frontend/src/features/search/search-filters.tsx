'use client';

import Link from 'next/link';
import { useId, useState, type ReactNode } from 'react';
import type { CatalogFilters, CategoryNode } from '@/features/catalog/catalog.schemas';
import { labelText } from '@/features/catalog/product-text';
import { filterCount, NUTRI_SCORES, searchHref, SORTS, type SearchCriteria } from './search-params';

/** Id of the search form: the filters, outside of it, are linked to it by their `form` attribute. */
export const SEARCH_FORM_ID = 'search-form';

type SearchFiltersProps = {
  criteria: SearchCriteria;
  /** The values the filters can take, or null when the site server did not give them. */
  filters: CatalogFilters | null;
};

const SELECT =
  'h-island-target w-full cursor-pointer rounded-island-control border border-island-ink/25 bg-white px-3 font-display text-island-ui';
const LEGEND = 'mb-1 font-display text-island-ui font-semibold';

/**
 * The filters and the sort of the results (#108). Nothing changes until "Show results": the page
 * never moves under the keyboard (WCAG 3.2.2), and without JavaScript the form still works. On a
 * phone they are folded under "Filters and sort"; on a wider screen they stand beside the results.
 *
 * Each field gets a `key` made of its value: when the address changes (Back, "Clear the
 * filters"), the fields whose value changed are drawn again with it, while the others, and the
 * button that has the focus, stay as they are.
 */
export function SearchFilters({ criteria, filters }: SearchFiltersProps) {
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();
  const count = filterCount(criteria);

  return (
    <div className="flex flex-col gap-2">
      {/* Phone only: the panel is always shown on a wider screen. */}
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((open) => !open)}
        className="hidden h-island-target cursor-pointer items-center justify-between rounded-island-card px-4 font-display text-island-ui font-semibold island-glass phone:flex"
      >
        <span>Filters and sort{count > 0 && ` (${count} chosen)`}</span>
        <span aria-hidden="true">{isOpen ? '▴' : '▾'}</span>
      </button>

      <div
        id={panelId}
        className={`flex flex-col gap-4 rounded-island-card bg-white px-4 py-4 shadow-island-card ${isOpen ? '' : 'phone:hidden'}`}
      >
        <h2 className="font-display text-island-lead font-semibold phone:sr-only">
          Filters and sort
        </h2>

        <Field label="Sort by">
          {(id) => (
            <select
              key={criteria.sort ?? ''}
              id={id}
              name="sort"
              form={SEARCH_FORM_ID}
              defaultValue={criteria.sort ?? ''}
              className={SELECT}
            >
              <option value="">Best match</option>
              {SORTS.map((sort) => (
                <option key={sort.value} value={sort.value}>
                  {sort.text}
                </option>
              ))}
            </select>
          )}
        </Field>

        {filters ? (
          <>
            <Field label="Category">
              {(id) => (
                <select
                  key={criteria.categoryId ?? ''}
                  id={id}
                  name="categoryId"
                  form={SEARCH_FORM_ID}
                  defaultValue={criteria.categoryId ?? ''}
                  className={SELECT}
                >
                  <option value="">All categories</option>
                  {categoryOptions(filters.categories).map(({ id: value, text }) => (
                    <option key={value} value={value}>
                      {text}
                    </option>
                  ))}
                </select>
              )}
            </Field>

            <CheckboxGroup
              legend="Labels"
              name="labels"
              options={filters.labels.map((label) => ({ value: label, text: labelText(label) }))}
              checked={criteria.labels}
            />
            <CheckboxGroup
              legend="Without these allergens"
              hint="Products whose allergens are not known are left out too."
              name="withoutAllergens"
              options={filters.allergens.map((allergen) => ({ value: allergen, text: allergen }))}
              checked={criteria.withoutAllergens}
            />
            <CheckboxGroup
              legend="Nutri-Score"
              name="nutriScore"
              options={NUTRI_SCORES.map((score) => ({ value: score, text: score }))}
              checked={criteria.nutriScore}
              inline
            />
          </>
        ) : (
          // The words, the sort and the stock still work without the list of filters.
          <p role="status" className="text-island-label text-danger-on-light">
            The other filters cannot be shown right now.
          </p>
        )}

        <Checkbox
          key={`in-stock-${criteria.inStock}`}
          name="inStock"
          value="true"
          text="In stock only"
          isChecked={criteria.inStock}
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            form={SEARCH_FORM_ID}
            className="flex h-island-target cursor-pointer items-center rounded-island-button bg-island-action px-4 font-display text-island-ui font-medium text-island-on-action"
          >
            Show results
          </button>
          {count > 0 && (
            // Keeps the words and the sort; only the filters go.
            <Link
              href={searchHref({ ...criteria, ...NO_FILTERS, page: 1 })}
              className="flex h-island-target items-center rounded-island-button px-3 font-display text-island-ui font-medium underline underline-offset-2"
            >
              Clear the filters
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

const NO_FILTERS = {
  categoryId: null,
  labels: [],
  withoutAllergens: [],
  nutriScore: [],
  inStock: false,
} satisfies Partial<SearchCriteria>;

// A label above its field; the id links them.
function Field({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={LEGEND}>
        {label}
      </label>
      {children(id)}
    </div>
  );
}

type CheckboxGroupProps = {
  legend: string;
  hint?: string;
  name: string;
  options: { value: string; text: string }[];
  checked: string[];
  /** Side by side (short values like the Nutri-Score), instead of one under the other. */
  inline?: boolean;
};

// Boxes of one filter, in a fieldset named by its legend. Nothing to choose: no group at all.
function CheckboxGroup({ legend, hint, name, options, checked, inline }: CheckboxGroupProps) {
  const hintId = useId();
  if (options.length === 0) return null;
  return (
    <fieldset aria-describedby={hint ? hintId : undefined}>
      <legend className={LEGEND}>{legend}</legend>
      {hint && (
        <p id={hintId} className="mb-1 text-island-label text-island-ink-soft">
          {hint}
        </p>
      )}
      <div className={inline ? 'flex flex-wrap gap-x-2.5' : 'flex flex-col'}>
        {options.map(({ value, text }) => {
          const isChecked = checked.includes(value);
          return (
            <Checkbox
              key={`${value}-${isChecked}`}
              name={name}
              value={value}
              text={text}
              isChecked={isChecked}
            />
          );
        })}
      </div>
    </fieldset>
  );
}

type CheckboxProps = { name: string; value: string; text: string; isChecked: boolean };

// One box; the whole line is its label, a target of 44 px high.
function Checkbox({ name, value, text, isChecked }: CheckboxProps) {
  return (
    <label className="flex min-h-island-target cursor-pointer items-center gap-2 text-island-ui">
      <input
        type="checkbox"
        name={name}
        value={value}
        form={SEARCH_FORM_ID}
        defaultChecked={isChecked}
        className="size-5 shrink-0 cursor-pointer accent-island-action"
      />
      <span className="block first-letter:uppercase">{text}</span>
    </label>
  );
}

// Every category of the tree, each under its parent: "Food", "Food › Bakery".
function categoryOptions(nodes: CategoryNode[], parent = ''): { id: string; text: string }[] {
  return nodes.flatMap((node) => {
    const text = parent ? `${parent} › ${node.name}` : node.name;
    return [{ id: node.id, text }, ...categoryOptions(node.children, text)];
  });
}
