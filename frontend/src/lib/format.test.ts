import { describe, expect, it } from 'vitest';
import { formatBells, formatQuantity, formatUnitPrice } from './format';

describe('formatBells', () => {
  it('shows hundredths of a bell as bells with two decimals', () => {
    expect(formatBells(1250)).toBe('12.50 bells');
    expect(formatBells(17300)).toBe('173.00 bells');
    expect(formatBells(5)).toBe('0.05 bells');
  });

  it('groups the thousands', () => {
    expect(formatBells(123456789)).toBe('1,234,567.89 bells');
  });
});

describe('formatUnitPrice', () => {
  it('says the unit the price is for', () => {
    expect(formatUnitPrice(320, 'KG')).toBe('3.20 bells per kg');
    expect(formatUnitPrice(150, 'L')).toBe('1.50 bells per litre');
    expect(formatUnitPrice(99, 'PIECE')).toBe('0.99 bells per piece');
  });
});

describe('formatQuantity', () => {
  it('writes the size with its unit', () => {
    expect(formatQuantity(0.37, 'KG')).toBe('370 g');
    expect(formatQuantity(1.5, 'KG')).toBe('1.5 kg');
    expect(formatQuantity(0.33, 'L')).toBe('330 ml');
    expect(formatQuantity(1.5, 'L')).toBe('1.5 L');
    expect(formatQuantity(1, 'PIECE')).toBe('1 piece');
    expect(formatQuantity(6, 'PIECE')).toBe('6 pieces');
  });
});
