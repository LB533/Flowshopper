import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../../app.js';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';
import { createProduct } from '../../test/fixtures.js';

// Dairy > Cheese, and Food (created by the fixture). Names sorted: yogurt, blue cheese, oat, soap.
beforeEach(async () => {
  await resetDatabase();
  await prisma.category.create({ data: { id: 'dairy', name: 'Dairy' } });
  await prisma.category.create({ data: { id: 'cheese', name: 'Cheese', parentId: 'dairy' } });
  await createProduct({
    id: 'P-BLUE',
    name: 'Flowshopper Basics Blue cheese 200 g',
    brand: 'Flowshopper Basics',
    categoryId: 'cheese',
    priceCents: 300,
    labels: ['vegetarian'],
    allergens: ['milk'],
    allergenStatus: 'KNOWN',
    nutriScore: 'D',
    stock: 10,
  });
  await createProduct({
    id: 'P-OAT',
    name: 'Island Harvest Oat drink 1 L',
    brand: 'Island Harvest',
    categoryId: 'dairy',
    priceCents: 200,
    labels: ['vegan', 'organic'],
    allergenStatus: 'KNOWN',
    nutriScore: 'A',
    stock: 0,
  });
  await createProduct({
    id: 'P-YOGURT',
    name: 'Driftwood Farms Plain yogurt',
    categoryId: 'dairy',
    priceCents: 150,
    labels: ['vegetarian', 'organic'],
    allergenStatus: 'UNKNOWN',
    nutriScore: 'B',
    stock: 3,
  });
  await createProduct({
    id: 'P-SOAP',
    name: 'Moonlit Spa Soap',
    priceCents: 400,
    labels: ['vegan'],
    allergenStatus: 'KNOWN',
    stock: 20,
  });
  await createProduct({
    id: 'P-OLD',
    name: 'Old cheese',
    categoryId: 'cheese',
    priceCents: 100,
    labels: ['ecolabel'],
    allergens: ['eggs'],
    allergenStatus: 'KNOWN',
    stock: 5,
    active: false,
  });
});
afterAll(() => prisma.$disconnect());

type ProductList = { items: { id: string; stock: unknown }[]; total: number };

async function search(query: string): Promise<ProductList> {
  const res = await request(app).get(`/products?${query}`);
  expect(res.status).toBe(200);
  // The route's response format (backend/CODING.md § 5).
  return (res.body as { data: ProductList }).data;
}

async function idsFor(query: string): Promise<string[]> {
  return (await search(query)).items.map((p) => p.id);
}

describe('GET /products', () => {
  it('lists the active products only, sorted by name', async () => {
    const list = await search('');

    expect(list.items.map((p) => p.id)).toEqual(['P-YOGURT', 'P-BLUE', 'P-OAT', 'P-SOAP']);
    expect(list.total).toBe(4);
  });

  it('finds every word of the search bar in the name, the brand or the category', async () => {
    expect(await idsFor('q=cheese%20basics')).toEqual(['P-BLUE']);
    expect(await idsFor('q=ISLAND')).toEqual(['P-OAT']);
    expect(await idsFor('q=dairy')).toEqual(['P-YOGURT', 'P-OAT']);
    expect(await idsFor('q=cheese%20soap')).toEqual([]);
  });

  it('includes the subcategories of the chosen category', async () => {
    expect(await idsFor('categoryId=dairy')).toEqual(['P-YOGURT', 'P-BLUE', 'P-OAT']);
    expect(await idsFor('categoryId=unknown')).toEqual([]);
  });

  it('keeps only the products that have every chosen label', async () => {
    expect(await idsFor('labels=vegetarian,organic')).toEqual(['P-YOGURT']);
  });

  it('leaves out the products with an avoided allergen and those whose allergens are unknown', async () => {
    expect(await idsFor('withoutAllergens=milk')).toEqual(['P-OAT', 'P-SOAP']);
  });

  it('filters by Nutri-Score and by availability', async () => {
    expect(await idsFor('nutriScore=A,B')).toEqual(['P-YOGURT', 'P-OAT']);
    expect(await idsFor('inStock=true')).toEqual(['P-YOGURT', 'P-BLUE', 'P-SOAP']);
  });

  it('combines the search bar with the filters', async () => {
    expect(await idsFor('q=dairy&withoutAllergens=milk&inStock=false')).toEqual(['P-OAT']);
  });

  it('sorts by price, from the highest', async () => {
    expect(await idsFor('sort=-price')).toEqual(['P-SOAP', 'P-BLUE', 'P-OAT', 'P-YOGURT']);
  });

  it('pages through the results without overlap', async () => {
    const first = await search('limit=2&offset=0');
    const second = await search('limit=2&offset=2');

    expect(first.total).toBe(4);
    expect([...first.items, ...second.items].map((p) => p.id)).toEqual([
      'P-YOGURT',
      'P-BLUE',
      'P-OAT',
      'P-SOAP',
    ]);
  });

  it('shows the stock as a status', async () => {
    const list = await search('');
    const stockOf = (id: string) => list.items.find((p) => p.id === id)?.stock;

    expect(stockOf('P-YOGURT')).toEqual({ status: 'LOW', remaining: 3 });
    expect(stockOf('P-OAT')).toEqual({ status: 'OUT_OF_STOCK' });
    expect(stockOf('P-SOAP')).toEqual({ status: 'IN_STOCK' });
  });

  it('returns 400 with the invalid field', async () => {
    const res = await request(app).get('/products?limit=abc');

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      success: false,
      code: 400,
      errors: [{ field: 'limit' }],
    });
  });
});

describe('GET /products/filters', () => {
  it('lists the labels, allergens and categories found in the active catalog', async () => {
    const res = await request(app).get('/products/filters');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      code: 200,
      data: {
        labels: ['organic', 'vegan', 'vegetarian'],
        allergens: ['milk'],
        nutriScores: ['A', 'B', 'C', 'D', 'E'],
        categories: [
          {
            id: 'dairy',
            name: 'Dairy',
            children: [{ id: 'cheese', name: 'Cheese', children: [] }],
          },
          { id: 'food', name: 'Food', children: [] },
        ],
      },
    });
  });
});

describe('GET /products/:id', () => {
  it('returns the page of a product', async () => {
    const res = await request(app).get('/products/P-BLUE');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      code: 200,
      data: {
        id: 'P-BLUE',
        priceCents: 300,
        quantity: 1,
        allergens: ['milk'],
        allergenStatus: 'KNOWN',
        nutriScore: 'D',
        description: null,
        nutrition: null,
        category: { id: 'cheese', name: 'Cheese' },
        stock: { status: 'IN_STOCK' },
      },
    });
  });

  it('returns 404 for an unknown or inactive product', async () => {
    const unknown = await request(app).get('/products/P-NONE');
    const inactive = await request(app).get('/products/P-OLD');

    for (const res of [unknown, inactive]) {
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ success: false, code: 404, message: 'Product not found' });
    }
  });
});
