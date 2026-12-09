// The back-office's look: the plain theme of the store (`globals.css`), light or dark, no island.

/** A main action. */
export const BUTTON =
  'flex min-h-target cursor-pointer items-center justify-center self-start rounded-md bg-primary px-5 font-semibold text-on-primary disabled:cursor-wait';

/** A text field. */
export const FIELD = 'min-h-target rounded-md border-2 border-muted bg-surface px-3 text-text';

/** A block of a view: a figure, a table and its chart. */
export const PANEL = 'flex flex-col gap-3 rounded-lg bg-surface-raised p-5';

/** A table: headers in bold, one line per row. */
export const TABLE = 'w-full border-collapse text-left [overflow-wrap:anywhere]';
export const HEAD_CELL = 'border-b-2 border-muted py-2 pr-4 font-semibold';
export const CELL = 'border-b border-muted py-2 pr-4 align-top';
export const NUMBER_CELL = 'border-b border-muted py-2 pr-4 text-right tabular-nums';
