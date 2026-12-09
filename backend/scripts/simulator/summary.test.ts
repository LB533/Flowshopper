import { describe, expect, it } from 'vitest';
import { percentile, routeTable } from './summary.js';

describe('percentile', () => {
  it('takes the nearest rank', () => {
    const times = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
    expect(percentile(times, 50)).toBe(50);
    expect(percentile(times, 95)).toBe(100);
    expect(percentile([], 95)).toBe(0);
  });
});

describe('routeTable', () => {
  it('counts the errors, but not the expected answers', () => {
    const lines = routeTable([
      { route: 'POST /auth/login', ms: 700, status: 401 },
      { route: 'POST /cart/usual', ms: 20, status: 404 },
      { route: 'GET /products', ms: 20, status: 500 },
    ]);
    expect(lines.find((l) => l.startsWith('POST /auth/login'))).toMatch(/0$/);
    expect(lines.find((l) => l.startsWith('POST /cart/usual'))).toMatch(/0$/);
    expect(lines.find((l) => l.startsWith('GET /products'))).toMatch(/1$/);
  });
});
