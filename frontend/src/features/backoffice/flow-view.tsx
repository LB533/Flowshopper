import Link from 'next/link';
import { apiGet } from '@/lib/api/server';
import { dataFlowSchema, OUTBOX_STATUSES, type DataFlow } from './backoffice.schemas';
import { BarChart } from './bar-chart';
import { Failure } from './failure';
import { CELL, HEAD_CELL, NUMBER_CELL, PANEL, TABLE } from './styles';

const STATUS_LABELS = {
  PENDING: 'Waiting',
  SENT: 'Sent',
  REJECTED: 'Refused by the AI',
  FAILED: 'Failed, sent again later',
} as const;

const DATE_TIME = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});

/**
 * Data flow (INSTRUMENTATION.md § 5): what the site sent to the AI, what waits or failed, and the
 * erasures the AI has not confirmed yet. Only types, counts, dates and causes: no villager.
 */
export async function FlowView({ simulated }: { simulated: boolean }) {
  const result = await apiGet(`/backoffice-data/flow?simulated=${simulated}`, dataFlowSchema, {
    withSession: true,
    session: 'backoffice-data',
  });
  return (
    <>
      <nav aria-label="Source of the events">
        <ul className="flex flex-wrap gap-2">
          {[
            { href: '/backoffice/flow', label: 'Real visits', isCurrent: !simulated },
            {
              href: '/backoffice/flow?simulated=true',
              label: 'Traffic simulator',
              isCurrent: simulated,
            },
          ].map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={link.isCurrent ? 'page' : undefined}
                className={`flex min-h-target items-center rounded-md px-4 font-semibold ${
                  link.isCurrent ? 'bg-primary text-on-primary' : 'bg-surface-raised'
                }`}
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {result.success ? <Flow flow={result.data} /> : <Failure what="The data flow" />}
    </>
  );
}

function Flow({ flow }: { flow: DataFlow }) {
  const countOf = (status: (typeof OUTBOX_STATUSES)[number]) =>
    flow.byStatus.find((row) => row.status === status)?.count ?? 0;
  const waitingErasures = flow.erasures.find((row) => row.status === 'SITE_DONE')?.count ?? 0;
  return (
    <>
      <section aria-labelledby="status-title" className={PANEL}>
        <h2 id="status-title" className="text-xl font-semibold">
          Events for the AI
        </h2>
        <BarChart
          rows={OUTBOX_STATUSES.map((status) => ({
            label: STATUS_LABELS[status],
            value: countOf(status),
            shown: countOf(status).toLocaleString('en-GB'),
          }))}
        />
        <table className={TABLE}>
          <caption className="sr-only">Events for the AI by status</caption>
          <thead>
            <tr>
              <th scope="col" className={HEAD_CELL}>
                Status
              </th>
              <th scope="col" className={`${HEAD_CELL} text-right`}>
                Events
              </th>
            </tr>
          </thead>
          <tbody>
            {OUTBOX_STATUSES.map((status) => (
              <tr key={status}>
                <th scope="row" className={`${CELL} font-normal`}>
                  {STATUS_LABELS[status]}
                </th>
                <td className={NUMBER_CELL}>{countOf(status).toLocaleString('en-GB')}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          {flow.oldestWaitingAt
            ? `The oldest event not sent yet dates from ${DATE_TIME.format(new Date(flow.oldestWaitingAt))} (UTC).`
            : 'Every event was sent or refused.'}
        </p>
      </section>

      <section aria-labelledby="types-title" className={PANEL}>
        <h2 id="types-title" className="text-xl font-semibold">
          By type
        </h2>
        {flow.byType.length === 0 ? (
          <p>No event yet.</p>
        ) : (
          <>
            <table className={TABLE}>
              <caption className="sr-only">Events for the AI by type and status</caption>
              <thead>
                <tr>
                  <th scope="col" className={HEAD_CELL}>
                    Type
                  </th>
                  <th scope="col" className={HEAD_CELL}>
                    Status
                  </th>
                  <th scope="col" className={`${HEAD_CELL} text-right`}>
                    Events
                  </th>
                </tr>
              </thead>
              <tbody>
                {flow.byType.map((row) => (
                  <tr key={`${row.type}-${row.status}`}>
                    <th scope="row" className={`${CELL} font-normal`}>
                      {row.type}
                    </th>
                    <td className={CELL}>{STATUS_LABELS[row.status]}</td>
                    <td className={NUMBER_CELL}>{row.count.toLocaleString('en-GB')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>

      <section aria-labelledby="problems-title" className={PANEL}>
        <h2 id="problems-title" className="text-xl font-semibold">
          Latest problems
        </h2>
        {flow.recentProblems.length === 0 ? (
          <p>No event failed or was refused.</p>
        ) : (
          <>
            <table className={TABLE}>
              <caption className="sr-only">Latest events that failed or were refused</caption>
              <thead>
                <tr>
                  <th scope="col" className={HEAD_CELL}>
                    Date (UTC)
                  </th>
                  <th scope="col" className={HEAD_CELL}>
                    Type
                  </th>
                  <th scope="col" className={HEAD_CELL}>
                    Status
                  </th>
                  <th scope="col" className={`${HEAD_CELL} text-right`}>
                    Attempts
                  </th>
                  <th scope="col" className={HEAD_CELL}>
                    Cause
                  </th>
                </tr>
              </thead>
              <tbody>
                {flow.recentProblems.map((problem) => (
                  <tr key={problem.id}>
                    <td className={CELL}>{DATE_TIME.format(new Date(problem.createdAt))}</td>
                    <td className={CELL}>{problem.type}</td>
                    <td className={CELL}>{STATUS_LABELS[problem.status]}</td>
                    <td className={NUMBER_CELL}>{problem.attempts}</td>
                    <td className={CELL}>{problem.rejectReason ?? problem.lastError ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>

      <section aria-labelledby="erasures-title" className={PANEL}>
        <h2 id="erasures-title" className="text-xl font-semibold">
          Erasures
        </h2>
        <p>
          {waitingErasures === 0
            ? 'The AI confirmed every erasure.'
            : `${waitingErasures} ${waitingErasures === 1 ? 'erasure waits' : 'erasures wait'} for the AI to confirm; they are sent again at each pass.`}
        </p>
      </section>
    </>
  );
}
