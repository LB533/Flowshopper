import type { SessionKind } from '@/lib/api/server';
import type { StaffRole } from './backoffice.schemas';

// The back-office (#45, #46, INSTRUMENTATION.md § 5): four views, each open to some roles only,
// behind one of the two back-office sessions of the site server.

export const VIEWS = [
  {
    id: 'sales',
    name: 'Sales',
    session: 'backoffice',
    roles: ['ADMIN', 'STORE_MANAGER'],
  },
  {
    id: 'stock',
    name: 'Stock',
    session: 'backoffice',
    roles: ['ADMIN', 'STORE_MANAGER'],
  },
  {
    id: 'villagers',
    name: 'Villager data',
    session: 'backoffice-data',
    roles: ['ADMIN', 'DATA_STEWARD'],
  },
  {
    id: 'flow',
    name: 'Data flow',
    session: 'backoffice-data',
    roles: ['ADMIN', 'DATA_STEWARD'],
  },
  {
    id: 'usage',
    name: 'Recommendations and usage',
    session: 'backoffice-data',
    roles: ['ADMIN', 'PRODUCT_ANALYST'],
  },
] as const satisfies readonly {
  id: string;
  name: string;
  session: Extract<SessionKind, 'backoffice' | 'backoffice-data'>;
  roles: readonly StaffRole[];
}[];

export type ViewId = (typeof VIEWS)[number]['id'];

/** The views a role may open, in the order of the menu. */
export function viewsFor(role: StaffRole) {
  return VIEWS.filter((view) => (view.roles as readonly StaffRole[]).includes(role));
}

/** Whether a role may open a view. */
export function canOpen(role: StaffRole, view: ViewId): boolean {
  return viewsFor(role).some((allowed) => allowed.id === view);
}

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export type Period = { from: string; to: string };

/**
 * The period of the sales from the address (`?from=2026-11-01&to=2026-12-01`, `to` excluded):
 * the last 30 days by default, or when the dates are wrong or in the wrong order.
 */
export function periodOf(from: unknown, to: unknown, today: Date): Period {
  const end = new Date(today.getTime() + DAY_MS).toISOString().slice(0, 10);
  const fallback = {
    from: new Date(today.getTime() - 29 * DAY_MS).toISOString().slice(0, 10),
    to: end,
  };
  if (typeof from !== 'string' || typeof to !== 'string') return fallback;
  if (!DATE.test(from) || !DATE.test(to)) return fallback;
  if (Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to)) || from >= to) return fallback;
  return { from, to };
}

/** The period as the site server reads it: ISO 8601 instants, at midnight UTC. */
export function periodQuery({ from, to }: Period): string {
  return new URLSearchParams({
    from: `${from}T00:00:00.000Z`,
    to: `${to}T00:00:00.000Z`,
  }).toString();
}

/** The share of the largest value, from 0 to 100, for the bars of a chart. */
export function barPercent(value: number, largest: number): number {
  if (largest <= 0 || value <= 0) return 0;
  return Math.max(1, Math.round((value / largest) * 100));
}

export const ALERT_LABELS = {
  MISSING_STOCK: 'No stock recorded',
  OUT_OF_STOCK: 'Out of stock',
  LOW_STOCK: 'Low stock',
} as const;

/** The first value of a search parameter. */
export function firstOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
