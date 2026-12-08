type Choice<T extends string> = { value: T; label: string; hint?: string };

type ChoiceGroupProps<T extends string> = {
  /** The question, read first by screen readers. */
  legend: string;
  /** A sentence under the question (why it is asked, what it changes). */
  hint?: string;
  choices: readonly Choice<T>[];
  selected: readonly T[];
  onChange: (selected: T[]) => void;
};

/**
 * Big checkboxes under one question (#32): a fieldset and its legend, one label per choice, the
 * whole label can be pressed (at least 48 px high). Ticked choices get a border and a tick, never
 * the colour alone.
 */
export function ChoiceGroup<T extends string>({
  legend,
  hint,
  choices,
  selected,
  onChange,
}: ChoiceGroupProps<T>) {
  const hintId = hint ? `${legend}-hint`.replace(/\W+/g, '-') : undefined;

  function toggle(value: T, isTicked: boolean) {
    onChange(isTicked ? [...selected, value] : selected.filter((item) => item !== value));
  }

  return (
    <fieldset aria-describedby={hintId} className="flex flex-col gap-3">
      <legend className="mb-1 font-display text-island-brand font-semibold">{legend}</legend>
      {hint && (
        <p id={hintId} className="text-island-ui text-island-ink-soft">
          {hint}
        </p>
      )}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-2.5">
        {choices.map((choice) => (
          <label
            key={choice.value}
            className="flex min-h-12 cursor-pointer items-center gap-3 rounded-account-field border-2 border-account-field-edge bg-account-field px-3.5 py-2 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-focus has-checked:border-account-green has-checked:bg-white"
          >
            <input
              type="checkbox"
              checked={selected.includes(choice.value)}
              onChange={(event) => toggle(choice.value, event.target.checked)}
              className="size-6 shrink-0 accent-account-green"
            />
            <span className="flex flex-col">
              <span className="text-island-lead font-medium">{choice.label}</span>
              {choice.hint && (
                <span className="text-island-label text-island-ink-soft">{choice.hint}</span>
              )}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
