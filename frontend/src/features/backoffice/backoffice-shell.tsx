import Link from 'next/link';
import type { ReactNode } from 'react';
import { viewsFor, type ViewId } from './backoffice-logic';
import type { Staff } from './backoffice.schemas';
import { LogoutButton } from './logout-button';
import { STORE_NAME } from '@/lib/store-name';

type BackofficeShellProps = {
  staff: Staff;
  /** The view shown, marked in the menu; none on the welcome page. */
  current?: ViewId;
  children: ReactNode;
};

/** The frame of every back-office page: who is logged in, the views of their role, logging out. */
export function BackofficeShell({ staff, current, children }: BackofficeShellProps) {
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-muted pb-3">
        <Link href="/backoffice" className="min-h-target content-center text-lg font-bold">
          {STORE_NAME} back-office
        </Link>
        <p className="flex flex-wrap items-center gap-3 text-muted">
          <span>
            {staff.email} · {staff.role.replaceAll('_', ' ').toLowerCase()}
          </span>
          <LogoutButton />
        </p>
      </header>
      <nav aria-label="Back-office">
        <ul className="flex flex-wrap gap-2">
          {viewsFor(staff.role).map((view) => (
            <li key={view.id}>
              <Link
                href={`/backoffice/${view.id}`}
                aria-current={view.id === current ? 'page' : undefined}
                className={`flex min-h-target items-center rounded-md px-4 font-semibold ${
                  view.id === current ? 'bg-primary text-on-primary' : 'bg-surface-raised'
                }`}
              >
                {view.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {children}
    </>
  );
}
