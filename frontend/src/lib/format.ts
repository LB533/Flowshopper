// Formatting of what the site server gives in numbers. Prices come in hundredths of a bell, the
// store's currency (CONTRACT.md § "Price": 1250 is 12.50 bells); they are only formatted, never
// computed with floats.

const BELLS = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** "12.50 bells" for 1250. */
export function formatBells(cents: number): string {
  return `${BELLS.format(cents / 100)} bells`;
}

/** Unit of the unit price, as the site server gives it. */
export type PriceUnit = 'KG' | 'L' | 'PIECE';

const PER_UNIT: Record<PriceUnit, string> = { KG: 'per kg', L: 'per litre', PIECE: 'per piece' };

/** "3.20 bells per kg": the price for one kilogram, one litre or one piece. */
export function formatUnitPrice(cents: number, unit: PriceUnit): string {
  return `${formatBells(cents)} ${PER_UNIT[unit]}`;
}

/**
 * Size of a product, as on its pack: "370 g", "1.5 kg", "330 ml", "1.5 L", "6 pieces". Below one
 * kilogram or one litre, in grams or millilitres.
 */
export function formatQuantity(quantity: number, unit: PriceUnit): string {
  if (unit === 'PIECE') return `${quantity} ${quantity === 1 ? 'piece' : 'pieces'}`;
  if (quantity < 1) return `${Math.round(quantity * 1000)} ${unit === 'KG' ? 'g' : 'ml'}`;
  return `${quantity} ${unit === 'KG' ? 'kg' : 'L'}`;
}
