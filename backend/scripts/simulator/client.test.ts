import { describe, expect, it } from 'vitest';
import { routeOf } from './client.js';

describe('routeOf', () => {
  it('gives one route for every id and query', () => {
    expect(routeOf('GET', '/products/FS-0042?q=tea')).toBe('GET /products/:id');
    expect(routeOf('PUT', '/cart/items/FS-0001')).toBe('PUT /cart/items/:id');
    expect(routeOf('GET', '/recommendations/similar?productId=FS-1')).toBe(
      'GET /recommendations/similar',
    );
  });
});
