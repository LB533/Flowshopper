import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { BackofficeShell } from './backoffice-shell';
import { canOpen, VIEWS, type ViewId } from './backoffice-logic';
import { readStaff } from './read-backoffice';

type ViewPageProps = {
  view: ViewId;
  /** The view itself, only built for a role that may open it. */
  children: () => ReactNode;
};

/**
 * A back-office view: the login first, then the view if the role may open it, or a message. The
 * site server checks the role again on each route: this only spares a useless request.
 */
export async function ViewPage({ view, children }: ViewPageProps) {
  const staff = await readStaff();
  if (!staff) redirect(`/backoffice/login?next=${encodeURIComponent(`/backoffice/${view}`)}`);
  const name = VIEWS.find((candidate) => candidate.id === view)?.name ?? view;
  return (
    <BackofficeShell staff={staff} current={view}>
      <h1 className="text-3xl font-bold">{name}</h1>
      {canOpen(staff.role, view) ? (
        children()
      ) : (
        <p role="status">This view is not open to your role.</p>
      )}
    </BackofficeShell>
  );
}
