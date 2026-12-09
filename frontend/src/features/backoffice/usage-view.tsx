import Link from 'next/link';
import { apiGet } from '@/lib/api/server';
import { usageSchema } from './backoffice.schemas';
import { BarChart } from './bar-chart';
import { Failure } from './failure';
import { CELL, HEAD_CELL, NUMBER_CELL, PANEL, TABLE } from './styles';

/**
 * Recommendations and usage (INSTRUMENTATION.md § 5): how many usage events each store feature
 * got, from real visits by default, or from the traffic simulator's.
 */
export async function UsageView({ simulated }: { simulated: boolean }) {
  const result = await apiGet(`/backoffice-data/usage?simulated=${simulated}`, usageSchema, {
    withSession: true,
    session: 'backoffice-data',
  });
  const source = simulated ? 'the traffic simulator' : 'real visits';
  return (
    <>
      <nav aria-label="Source of the visits">
        <ul className="flex flex-wrap gap-2">
          {[
            { href: '/backoffice/usage', label: 'Real visits', isCurrent: !simulated },
            {
              href: '/backoffice/usage?simulated=true',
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
      {result.success ? (
        <section aria-labelledby="usage-title" className={PANEL}>
          <h2 id="usage-title" className="text-xl font-semibold">
            Use of the features, {source}
          </h2>
          {result.data.used.length === 0 ? (
            <p>No usage event from {source} yet.</p>
          ) : (
            <>
              <BarChart
                rows={result.data.used.map((row) => ({
                  label: row.feature,
                  value: row.eventCount,
                  shown: `${row.eventCount}`,
                }))}
              />
              <table className={TABLE}>
                <caption className="sr-only">Usage events per feature, {source}</caption>
                <thead>
                  <tr>
                    <th scope="col" className={HEAD_CELL}>
                      Feature
                    </th>
                    <th scope="col" className={`${HEAD_CELL} text-right`}>
                      Events
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {result.data.used.map((row) => (
                    <tr key={row.feature}>
                      <th scope="row" className={`${CELL} font-normal`}>
                        {row.feature}
                      </th>
                      <td className={NUMBER_CELL}>{row.eventCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </section>
      ) : (
        <Failure what="The usage" />
      )}
    </>
  );
}
