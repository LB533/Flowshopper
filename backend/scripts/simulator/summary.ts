// What a run prints at the end: the sessions, the time of each route (for #54), the errors and
// the allergen violations (docs/SIMULATOR.md § Summary).
import type { Violation } from './checks.js';
import type { Timing } from './client.js';

const ROUTE_WIDTH = 36;
const COLUMN_WIDTH = 7;
// Answers that are part of a normal visit, not errors: an account still to create, no order yet.
const EXPECTED = new Map([
  ['POST /auth/login', 401],
  ['POST /cart/usual', 404],
]);

/** Percentile p (0 to 100) of the times, by nearest rank; 0 when there is none. */
export function percentile(times: number[], p: number): number {
  if (times.length === 0) return 0;
  const sorted = [...times].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.max(rank, 1) - 1] ?? 0;
}

function row(route: string, columns: (string | number)[]): string {
  const cells = columns.map((cell) => String(cell).padStart(COLUMN_WIDTH));
  return `${route.padEnd(ROUTE_WIDTH)} ${cells.join(' ')}`;
}

/** One line per route: calls, p50, p95, and the answers that are errors (4xx/5xx). */
export function routeTable(timings: Timing[]): string[] {
  const byRoute = new Map<string, Timing[]>();
  for (const timing of timings) {
    byRoute.set(timing.route, [...(byRoute.get(timing.route) ?? []), timing]);
  }
  const lines = [...byRoute]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([route, calls]) => {
      const times = calls.map((call) => call.ms);
      const errors = calls.filter(
        (c) => c.status >= 400 && EXPECTED.get(route) !== c.status,
      ).length;
      const p50 = percentile(times, 50).toFixed(0);
      const p95 = percentile(times, 95).toFixed(0);
      return row(route, [calls.length, p50, p95, errors]);
    });
  return [row('Route', ['calls', 'p50 ms', 'p95 ms', 'errors']), ...lines];
}

/** The violations, one per line, or the line that says there is none. */
export function violationLines(violations: Violation[]): string[] {
  if (violations.length === 0) return ['✓ no product shown against a declared allergen'];
  return [
    `✗ ${violations.length} product(s) shown against a declared allergen:`,
    ...violations.map((v) => `    ${v.villager}  ${v.list}  ${v.productId}  ${v.reason}`),
  ];
}
