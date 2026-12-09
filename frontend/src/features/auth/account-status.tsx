import { Suspense } from 'react';
import { AccountMenu } from './account-menu';
import { SessionRenewal } from './session-renewal';
import { readAccount } from './session';

type AccountStatusProps = {
  look: 'island' | 'site' | 'menu';
};

/**
 * The account button of a bar, read on the server: "Log in" or "Account" (#106). While the
 * session is read, an empty box of the button's height keeps the bar from jumping; it never
 * shows "Log in" to someone who may be logged in.
 */
export function AccountStatus({ look }: AccountStatusProps) {
  return (
    <Suspense fallback={<span aria-hidden="true" className="h-island-target w-16 shrink-0" />}>
      <AccountButton look={look} />
    </Suspense>
  );
}

async function AccountButton({ look }: AccountStatusProps) {
  const account = await readAccount();
  return (
    <>
      <AccountMenu email={account?.email ?? null} look={look} />
      {/* Only a logged-in villager has a session to keep alive. */}
      {account && <SessionRenewal />}
    </>
  );
}
