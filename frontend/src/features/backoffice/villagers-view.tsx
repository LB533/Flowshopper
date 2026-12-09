import Link from 'next/link';
import { formatBells } from '@/lib/format';
import { apiGet } from '@/lib/api/server';
import { customerDetailsSchema, customerListSchema } from './backoffice.schemas';
import { Failure } from './failure';
import { BUTTON, CELL, FIELD, HEAD_CELL, NUMBER_CELL, PANEL, TABLE } from './styles';

const DATA_SESSION = { withSession: true, session: 'backoffice-data' } as const;

const DATE = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });

/**
 * Villager data (INSTRUMENTATION.md § 5, PRIVACY.md § 2): found by pseudonym only, never by email,
 * and shown without the account. A villager's declared preferences, consent history, purchases.
 */
export async function VillagersView({ q, pseudonym }: { q?: string; pseudonym?: string }) {
  return (
    <>
      <form method="get" role="search" className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1">
          <span className="font-semibold">Pseudonym</span>
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Villager-7F3A"
            className={FIELD}
          />
        </label>
        <button type="submit" className={BUTTON}>
          Search
        </button>
      </form>
      {q && <Results q={q} />}
      {pseudonym && <Details pseudonym={pseudonym} />}
    </>
  );
}

async function Results({ q }: { q: string }) {
  const result = await apiGet(
    `/backoffice-data/customers?${new URLSearchParams({ q })}`,
    customerListSchema,
    DATA_SESSION,
  );
  if (!result.success) return <Failure what="The villagers" />;
  return (
    <section aria-labelledby="results-title" className={PANEL}>
      <h2 id="results-title" className="text-xl font-semibold">
        {result.data.length} {result.data.length === 1 ? 'villager' : 'villagers'} found
      </h2>
      <ul className="flex flex-col gap-1">
        {result.data.map((villager) => (
          <li key={villager.pseudonym}>
            <Link
              href={`/backoffice/villagers?${new URLSearchParams({ q, pseudonym: villager.pseudonym })}`}
              className="inline-flex min-h-target items-center underline underline-offset-4"
            >
              {villager.pseudonym}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function Details({ pseudonym }: { pseudonym: string }) {
  const result = await apiGet(
    `/backoffice-data/customers/${encodeURIComponent(pseudonym)}`,
    customerDetailsSchema,
    DATA_SESSION,
  );
  if (!result.success && result.code === 404) {
    return <p role="status">No villager has this pseudonym.</p>;
  }
  if (!result.success) return <Failure what="This villager" />;
  const { customer, preferences, consents, purchases } = result.data;
  return (
    <section aria-labelledby="villager-title" className={PANEL}>
      <h2 id="villager-title" className="text-xl font-semibold">
        {customer.pseudonym}
      </h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted">Since</dt>
        <dd>{DATE.format(new Date(customer.createdAt))}</dd>
        <dt className="text-muted">Diets</dt>
        <dd>{preferences.diets.join(', ') || 'None declared'}</dd>
        <dt className="text-muted">Allergens</dt>
        <dd>{preferences.allergens.join(', ') || 'None declared'}</dd>
        <dt className="text-muted">Favourite aisles</dt>
        <dd>{preferences.favoriteCategoryIds.length || 'None chosen'}</dd>
      </dl>

      <h3 className="text-lg font-semibold">Consent history</h3>
      {consents.length === 0 ? (
        <p>Never answered: no consent.</p>
      ) : (
        <table className={TABLE}>
          <caption className="sr-only">Consent history, newest first</caption>
          <thead>
            <tr>
              <th scope="col" className={HEAD_CELL}>
                Date
              </th>
              <th scope="col" className={HEAD_CELL}>
                Purpose
              </th>
              <th scope="col" className={HEAD_CELL}>
                Choice
              </th>
              <th scope="col" className={HEAD_CELL}>
                Text version
              </th>
            </tr>
          </thead>
          <tbody>
            {consents.map((consent) => (
              <tr key={`${consent.purpose}-${consent.createdAt}`}>
                <td className={CELL}>{DATE.format(new Date(consent.createdAt))}</td>
                <td className={CELL}>{consent.purpose.toLowerCase()}</td>
                <td className={CELL}>{consent.granted ? 'Given' : 'Refused'}</td>
                <td className={CELL}>{consent.textVersion}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h3 className="text-lg font-semibold">Paid orders ({purchases.length})</h3>
      {purchases.length === 0 ? (
        <p>No paid order.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className={TABLE}>
            <caption className="sr-only">Paid orders, newest first</caption>
            <thead>
              <tr>
                <th scope="col" className={HEAD_CELL}>
                  Date
                </th>
                <th scope="col" className={`${HEAD_CELL} text-right`}>
                  Items
                </th>
                <th scope="col" className={`${HEAD_CELL} text-right`}>
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {purchases.map((order) => (
                <tr key={order.id}>
                  <td className={CELL}>{DATE.format(new Date(order.createdAt))}</td>
                  <td className={NUMBER_CELL}>
                    {order.items.reduce((sum, item) => sum + item.quantity, 0)}
                  </td>
                  <td className={NUMBER_CELL}>{formatBells(order.totalCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
