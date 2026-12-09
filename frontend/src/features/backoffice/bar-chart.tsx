import { barPercent } from './backoffice-logic';

type BarChartProps = {
  /** One bar per row, in the order of the table under it. */
  rows: readonly { label: string; value: number; shown: string }[];
};

/**
 * A chart of horizontal bars, for the eye only (`aria-hidden`): the table that always comes with
 * it holds the same values, from the same result (ACCESSIBILITY.md § 5). Each bar also writes
 * its value, so the length is never the only clue.
 */
export function BarChart({ rows }: BarChartProps) {
  const largest = Math.max(0, ...rows.map((row) => row.value));
  return (
    <div aria-hidden="true" className="flex flex-col gap-1.5">
      {rows.map((row) => (
        <div key={row.label} className="grid grid-cols-[minmax(0,12rem)_1fr] items-center gap-3">
          <span className="truncate text-sm">{row.label}</span>
          <span className="flex items-center gap-2">
            <span
              className="h-4 rounded-sm bg-primary"
              style={{ width: `${barPercent(row.value, largest)}%` }}
            />
            <span className="text-sm tabular-nums">{row.shown}</span>
          </span>
        </div>
      ))}
    </div>
  );
}
