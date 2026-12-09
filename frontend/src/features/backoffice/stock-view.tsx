import { apiGet } from '@/lib/api/server';
import { ALERT_LABELS } from './backoffice-logic';
import { stockSchema, type StockRow } from './backoffice.schemas';
import { BarChart } from './bar-chart';
import { Failure } from './failure';
import { LiveUpdates } from './live-updates';
import { CELL, HEAD_CELL, NUMBER_CELL, PANEL, TABLE } from './styles';

/**
 * Stock (INSTRUMENTATION.md § 5): the products in alert first (missing, out, or at or below their
 * threshold), then every active product's level.
 */
export async function StockView() {
  const result = await apiGet('/backoffice/stock', stockSchema, {
    withSession: true,
    session: 'backoffice',
  });
  if (!result.success) return <Failure what="The stock" />;
  const { alerts, stockLevels } = result.data;
  return (
    <>
      <LiveUpdates />
      <section aria-labelledby="alerts-title" className={PANEL}>
        <h2 id="alerts-title" className="text-xl font-semibold">
          Alerts ({alerts.table.length})
        </h2>
        {alerts.table.length === 0 ? (
          <p>No product is in alert.</p>
        ) : (
          <>
            <BarChart
              rows={alerts.table.map((row) => ({
                label: row.name,
                value: Math.max(0, row.quantity),
                shown: `${row.quantity}`,
              }))}
            />
            <StockTable rows={alerts.table} caption="Products in alert" />
          </>
        )}
      </section>
      <section aria-labelledby="levels-title" className={PANEL}>
        <h2 id="levels-title" className="text-xl font-semibold">
          Every product ({stockLevels.table.length})
        </h2>
        <StockTable rows={stockLevels.table} caption="Stock of every active product" />
      </section>
    </>
  );
}

function StockTable({ rows, caption }: { rows: StockRow[]; caption: string }) {
  return (
    <>
      <table className={TABLE}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className={HEAD_CELL}>
              Product
            </th>
            <th scope="col" className={`${HEAD_CELL} text-right`}>
              In stock
            </th>
            <th scope="col" className={`${HEAD_CELL} text-right`}>
              Alert at
            </th>
            <th scope="col" className={HEAD_CELL}>
              Status
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.productId}>
              <th scope="row" className={`${CELL} font-normal`}>
                {row.name}
              </th>
              <td className={NUMBER_CELL}>{row.quantity}</td>
              <td className={NUMBER_CELL}>{row.alertThreshold ?? '—'}</td>
              <td className={CELL}>
                {row.alertType ? (
                  <strong className="text-danger">{ALERT_LABELS[row.alertType]}</strong>
                ) : (
                  'OK'
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
