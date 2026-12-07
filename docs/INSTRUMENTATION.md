# Instrumentation

## Back-office sales indicators

Sales indicators are calculated from confirmed orders only.

### Reporting period

The reporting period is defined by two ISO 8601 dates:

- `from`: inclusive start date.
- `to`: exclusive end date.

The order's `confirmedAt` timestamp determines whether it belongs to the period.

### Units sold

For each product:

`Units sold = SUM(OrderItem.quantity)`

### Revenue

For each product:

`Revenue = SUM(OrderItem.quantity × OrderItem.unitPriceCents)`

Revenue is expressed in cents to avoid floating-point currency calculations.

### Best-selling products

Products are sorted by units sold in descending order.

Products with no sales during the selected period are excluded.

Ties are resolved alphabetically by product name.

### Worst-selling products

Active catalog products are sorted by units sold in ascending order.

Products with no sales during the selected period are included.

Ties are resolved alphabetically by product name.

### Total sales indicators

- Total units sold: sum of quantities across confirmed order items in the period.
- Total revenue: sum of item quantities multiplied by their recorded unit prices.

Both historical and site orders are included.

## Back-office stock indicators

Stock information is read from the `Stock` table.

### Stock level

The stock level is the current value of `Stock.quantity`.

### Alert threshold

The alert threshold is `Stock.alertThreshold`.

### Alert conditions

A product requires an alert when:

`Stock.quantity <= Stock.alertThreshold`

Products with no stock record are also reported as missing stock.

Alert types:

- `MISSING_STOCK`: no stock record exists.
- `OUT_OF_STOCK`: quantity is zero or lower.
- `LOW_STOCK`: quantity is positive but at or below the threshold.

### Chart and table consistency

Every chart dataset has an equivalent table dataset.

Both representations are derived from the same service result to ensure that displayed values remain consistent.
