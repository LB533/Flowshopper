import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { BackofficeShell } from '@/features/backoffice/backoffice-shell';
import { viewsFor } from '@/features/backoffice/backoffice-logic';
import { readStaff } from '@/features/backoffice/read-backoffice';
import { StatusMessage } from '@/ui/status-message';

export const metadata: Metadata = { title: 'Back-office' };

// The back-office's first page: the views open to the staff member's role.
export default function BackofficePage() {
  return (
    <Suspense fallback={<StatusMessage>Loading…</StatusMessage>}>
      <Welcome />
    </Suspense>
  );
}

async function Welcome() {
  const staff = await readStaff();
  if (!staff) redirect('/backoffice/login');
  return (
    <BackofficeShell staff={staff}>
      <h1 className="text-3xl font-bold">Back-office</h1>
      <ul className="flex flex-col gap-2">
        {viewsFor(staff.role).map((view) => (
          <li key={view.id}>
            <Link
              href={`/backoffice/${view.id}`}
              className="inline-flex min-h-target items-center underline underline-offset-4"
            >
              {view.name}
            </Link>
          </li>
        ))}
      </ul>
    </BackofficeShell>
  );
}
