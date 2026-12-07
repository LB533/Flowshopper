import type { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/db.js';
import { stockStatusOf } from '../products/products.service.js';
import type { SalesQuery } from './backoffice.schemas.js';

const SALES_ITEM_FIELDS = {
  productId: true,
  quantity: true,
  unitPriceCents: true,
  product: {
    select: {
      id: true,
      name: true,
      brand: true,
    },
  },
} satisfies Prisma.OrderItemSelect;

type SalesItem = Prisma.OrderItemGetPayload<{ select: typeof SALES_ITEM_FIELDS }>;

type SalesProduct = {
  productId: string;
  name: string;
  brand: string | null;
  unitsSold: number;
  revenueCents: number;
};

type RankedProduct = SalesProduct;

type SalesData = {
  items: SalesItem[];
  activeProducts: { id: string; name: string; brand: string | null }[];
};

type SalesRankings = {
  best: RankedProduct[];
  worst: RankedProduct[];
};

/** Adds an order item's quantity and revenue to its product totals. */
function aggregateSales(items: SalesItem[]): Map<string, SalesProduct> {
  const totals = new Map<string, SalesProduct>();

  for (const item of items) {
    const current = totals.get(item.productId) ?? {
      productId: item.productId,
      name: item.product.name,
      brand: item.product.brand,
      unitsSold: 0,
      revenueCents: 0,
    };

    current.unitsSold += item.quantity;
    current.revenueCents += item.quantity * item.unitPriceCents;
    totals.set(item.productId, current);
  }

  return totals;
}

/** Orders products by units sold, then by name for deterministic ties. */
function rankProducts(
  products: SalesProduct[],
  direction: 'asc' | 'desc',
  limit: number,
): RankedProduct[] {
  return [...products]
    .sort((a, b) => {
      const difference = a.unitsSold - b.unitsSold;

      return direction === 'asc'
        ? difference || a.name.localeCompare(b.name)
        : -difference || a.name.localeCompare(b.name);
    })
    .slice(0, limit);
}

/** Retrieves sales items and active products for the selected period. */
async function getSalesData(from: Date, to: Date): Promise<SalesData> {
  const [items, activeProducts] = await Promise.all([
    prisma.orderItem.findMany({
      where: {
        order: {
          is: {
            status: 'CONFIRMED',
            confirmedAt: { gte: from, lt: to },
          },
        },
      },
      select: SALES_ITEM_FIELDS,
    }),
    prisma.product.findMany({
      where: { active: true },
      select: { id: true, name: true, brand: true },
    }),
  ]);

  return { items, activeProducts };
}

/** Adds active products without sales to the ranking data. */
function addUnsoldProducts(
  totals: Map<string, SalesProduct>,
  products: SalesData['activeProducts'],
): void {
  for (const product of products) {
    if (totals.has(product.id)) continue;

    totals.set(product.id, {
      productId: product.id,
      name: product.name,
      brand: product.brand,
      unitsSold: 0,
      revenueCents: 0,
    });
  }
}

/** Builds the best- and worst-selling product rankings. */
function buildSalesRankings(totals: Map<string, SalesProduct>, limit: number): SalesRankings {
  const products = [...totals.values()];

  return {
    best: rankProducts(
      products.filter((product) => product.unitsSold > 0),
      'desc',
      limit,
    ),
    worst: rankProducts(products, 'asc', limit),
  };
}

/** Returns best and worst sellers and the totals for a confirmed-order period. */
export async function getSalesDashboard(query: SalesQuery): Promise<{
  period: { from: string; to: string };
  totalUnitsSold: number;
  totalRevenueCents: number;
  bestSellers: { chart: RankedProduct[]; table: RankedProduct[] };
  worstSellers: { chart: RankedProduct[]; table: RankedProduct[] };
}> {
  const data = await getSalesData(new Date(query.from), new Date(query.to));
  const totals = aggregateSales(data.items);

  addUnsoldProducts(totals, data.activeProducts);

  const rankings = buildSalesRankings(totals, query.limit);

  return {
    period: { from: query.from, to: query.to },
    totalUnitsSold: data.items.reduce((sum, item) => sum + item.quantity, 0),
    totalRevenueCents: data.items.reduce(
      (sum, item) => sum + item.quantity * item.unitPriceCents,
      0,
    ),
    bestSellers: { chart: rankings.best, table: rankings.best },
    worstSellers: { chart: rankings.worst, table: rankings.worst },
  };
}

const STOCK_FIELDS = {
  id: true,
  name: true,
  brand: true,
  stock: {
    select: {
      quantity: true,
      alertThreshold: true,
      updatedAt: true,
    },
  },
} satisfies Prisma.ProductSelect;

type StockProduct = Prisma.ProductGetPayload<{ select: typeof STOCK_FIELDS }>;

type StockRow = {
  productId: string;
  name: string;
  brand: string | null;
  quantity: number;
  alertThreshold: number | null;
  status: ReturnType<typeof stockStatusOf>;
  updatedAt: Date | null;
  alert: boolean;
  alertType: 'MISSING_STOCK' | 'OUT_OF_STOCK' | 'LOW_STOCK' | null;
};

/** Converts a product and its optional stock record into a dashboard row. */
function toStockRow(product: StockProduct): StockRow {
  const stock = product.stock;
  const alertType = !stock
    ? 'MISSING_STOCK'
    : stock.quantity <= 0
      ? 'OUT_OF_STOCK'
      : stock.quantity <= stock.alertThreshold
        ? 'LOW_STOCK'
        : null;

  return {
    productId: product.id,
    name: product.name,
    brand: product.brand,
    quantity: stock?.quantity ?? 0,
    alertThreshold: stock?.alertThreshold ?? null,
    status: stockStatusOf(stock),
    updatedAt: stock?.updatedAt ?? null,
    alert: alertType !== null,
    alertType,
  };
}

/** Returns stock levels and alert data in chart and table formats. */
export async function getStockDashboard(): Promise<{
  stockLevels: { chart: StockRow[]; table: StockRow[] };
  alerts: { chart: StockRow[]; table: StockRow[] };
}> {
  const products = await prisma.product.findMany({
    where: { active: true },
    select: STOCK_FIELDS,
    orderBy: { name: 'asc' },
  });

  const rows = products.map(toStockRow);
  const alerts = rows.filter((row) => row.alert);

  return {
    stockLevels: { chart: rows, table: rows },
    alerts: { chart: alerts, table: alerts },
  };
}

/** Returns only products currently requiring a stock alert. */
export async function getStockAlerts(): Promise<StockRow[]> {
  const dashboard = await getStockDashboard();

  return dashboard.alerts.table;
}
