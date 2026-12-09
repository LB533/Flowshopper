'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { z } from 'zod';
import { apiSend } from '@/lib/api/browser';

/** Closes both back-office sessions (only one may be open: its 401 is what was asked). */
export function LogoutButton() {
  const router = useRouter();
  const [isSending, setIsSending] = useState(false);

  async function logOut() {
    setIsSending(true);
    await Promise.all(
      ['/backoffice-auth/logout', '/backoffice-data-auth/logout'].map((path) =>
        apiSend(path, { method: 'POST', dataSchema: z.null() }),
      ),
    );
    router.replace('/backoffice/login');
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={logOut}
      disabled={isSending}
      className="min-h-target cursor-pointer rounded-md px-3 font-semibold underline underline-offset-4 disabled:cursor-wait"
    >
      {isSending ? 'Logging out…' : 'Log out'}
    </button>
  );
}
