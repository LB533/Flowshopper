import { formatBells } from '@/lib/format';
import { apiGet } from '@/lib/api/server';
import { BarChart } from './bar-chart';
import { periodQuery, type Period } from './backoffice-logic';
import { salesSchema, type RankedProduct } from './backoffice.schemas';
import { Failure } from './failure';
import { LiveUpdates } from './live-updates';
import { BUTTON, CELL, FIELD, HEAD_CELL, NUMBER_CELL, PANEL, TABLE } from './styles';

/**
 * Sales (INSTRUMENTATION.md § 5): the confirmed orders of a period, its totals, the best and the
 * worst sellers. The period is in the address (a form without JavaScript), `to` excluded.
 */
export async function SalesView({ period }: { period: Period }) {
  const result = await apiGet(`/backoffice/sales?${periodQuery(period)}`, salesSchema, {
    withSession: true,
    session: 'backoffice',
  });
  return (
    <>
      <LiveUpdates />
      <form method="get" className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1">
          <span className="font-semibold">From</span>
          <input type="date" name="from" defaultValue={period.from} className={FIELD} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-semibold">To (not included)</span>
          <input type="date" name="to" defaultValue={period.to} className={FIELD} />
        </label>
        <button type="submit" className={BUTTON}>
          Show
        </button>
      </form>
      {result.success ? (
        <>
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(12rem,1fr))] gap-4">
            <div className={PANEL}>
              <dt className="text-muted">Units sold</dt>
              <dd className="text-3xl font-bold tabular-nums">
                {result.data.totalUnitsSold.toLocaleString('en-GB')}
              </dd>
            </div>
            <div className={PANEL}>
              <dt className="text-muted">Revenue</dt>
              <dd className="text-3xl font-bold tabular-nums">
                {formatBells(result.data.totalRevenueCents)}
              </dd>
            </div>
          </dl>
          <Ranking
            id="best"
            title="Best sellers"
            empty="No product was sold in this period."
            products={result.data.bestSellers.table}
          />
          <Ranking
            id="worst"
            title="Worst sellers"
            empty="No active product."
            products={result.data.worstSellers.table}
          />
        </>
      ) : (
        <Failure what="The sales" />
      )}
    </>
  );
}

type RankingProps = { id: string; title: string; empty: string; products: RankedProduct[] };

// A chart of the units sold, then the same values in a table.
function Ranking({ id, title, empty, products }: RankingProps) {
  return (
    <section aria-labelledby={`${id}-title`} className={PANEL}>
      <h2 id={`${id}-title`} className="text-xl font-semibold">
        {title}
      </h2>
      {products.length === 0 ? (
        <p>{empty}</p>
      ) : (
        <>
          <BarChart
            rows={products.map((product) => ({
              label: product.name,
              value: product.unitsSold,
              shown: `${product.unitsSold}`,
            }))}
          />
          <>
            <table className={TABLE}>
              <caption className="sr-only">{title}: units sold and revenue</caption>
              <thead>
                <tr>
                  <th scope="col" className={HEAD_CELL}>
                    Product
                  </th>
                  <th scope="col" className={`${HEAD_CELL} text-right`}>
                    Units sold
                  </th>
                  <th scope="col" className={`${HEAD_CELL} text-right`}>
                    Revenue
                  </th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.productId}>
                    <th scope="row" className={`${CELL} font-normal`}>
                      {product.name}
                      {product.brand && <span className="text-muted"> · {product.brand}</span>}
                    </th>
                    <td className={NUMBER_CELL}>{product.unitsSold}</td>
                    <td className={NUMBER_CELL}>{formatBells(product.revenueCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        </>
      )}
    </section>
  );
}
