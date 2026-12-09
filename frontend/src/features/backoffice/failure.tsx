import { RetryButton } from '@/ui/retry-button';
import { StatusMessage } from '@/ui/status-message';

/** What a view says when the site server does not answer it. */
export function Failure({ what }: { what: string }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <StatusMessage tone="danger">
        {what} cannot be shown right now. The back-office is having trouble reaching its server.
      </StatusMessage>
      <RetryButton className="min-h-target rounded-md bg-primary px-4 font-semibold text-on-primary" />
    </div>
  );
}
