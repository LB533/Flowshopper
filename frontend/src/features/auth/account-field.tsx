import type { ComponentPropsWithRef, ReactNode } from 'react';

type AccountFieldProps = Omit<ComponentPropsWithRef<'input'>, 'id' | 'className'> & {
  id: string;
  label: string;
  /** The field's icon, on the left (decorative). */
  icon: ReactNode;
  /** A help sentence under the field, read with it. */
  hint?: ReactNode;
  /** What is wrong with the value, shown under the field and announced (CODING.md § 6). */
  error?: string;
  /** A button inside the field, on the right (the eye that shows the password). */
  action?: ReactNode;
};

/**
 * A field of the login and sign-up pages (SPEC § 8 bis): the label above, a cream box with an
 * icon, and under it the hint and the error, both linked to the input (`aria-describedby`).
 */
export function AccountField({
  id,
  label,
  icon,
  hint,
  error,
  action,
  ...inputProps
}: AccountFieldProps) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="px-1 text-island-ui font-semibold">
        {label}
      </label>
      {/* The box draws the border, so the focus ring goes around the whole box. */}
      <div
        className={`flex h-10.5 items-center gap-2.5 rounded-account-field border-2 bg-account-field pr-1.5 pl-3.5 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-focus ${
          // A wrong field gets the danger colour too, never the colour alone: the message says
          // what is wrong.
          error ? 'border-danger-on-light' : 'border-account-field-edge'
        }`}
      >
        <span className="shrink-0 text-account-field-edge">{icon}</span>
        <input
          id={id}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          // The box shows the focus; the input itself does not draw a second ring.
          className="h-full min-w-0 grow bg-transparent text-island-lead text-island-ink focus-visible:outline-none"
          {...inputProps}
        />
        {action}
      </div>
      {hint && (
        <div id={hintId} className="px-1">
          {hint}
        </div>
      )}
      {error && (
        <p
          id={errorId}
          role="alert"
          className="px-1 text-island-ui font-medium text-danger-on-light"
        >
          {error}
        </p>
      )}
    </div>
  );
}
