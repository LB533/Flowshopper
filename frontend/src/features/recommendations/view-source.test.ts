import { describe, expect, it } from 'vitest';
import { viewSourceOf } from './view-source';

describe('viewSourceOf', () => {
  it('keeps a known source', () => {
    expect(viewSourceOf('search')).toBe('search');
    expect(viewSourceOf('category')).toBe('category');
    expect(viewSourceOf('recommendation')).toBe('recommendation');
  });

  it('takes anything else as a direct visit', () => {
    expect(viewSourceOf(null)).toBe('direct');
    expect(viewSourceOf(undefined)).toBe('direct');
    expect(viewSourceOf('')).toBe('direct');
    expect(viewSourceOf('elsewhere')).toBe('direct');
  });
});
