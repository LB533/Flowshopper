// A stand-in for the site server in the end-to-end tests: the CI runs them without the backend,
// and the store reads the catalog on the server side (API_URL), where Playwright cannot catch the
// requests. It answers the catalog routes in the site server's format, from the fictitious data
// below. Started by playwright.config.ts; `node e2e/mock-api/server.mjs [port]` to try it alone.
import { createServer } from 'node:http';

const PORT = Number(process.argv[2] ?? 4100);

// The category tree of the seeded catalog (same ids as the site server).
const CATEGORIES = [
  { id: 'baby', name: 'Baby', children: [] },
  {
    id: 'beverages',
    name: 'Beverages',
    children: [
      { id: 'beverages-juices-smoothies', name: 'Juices & Smoothies', children: [] },
      { id: 'beverages-water-soft-drinks', name: 'Water & Soft Drinks', children: [] },
    ],
  },
  {
    id: 'food',
    name: 'Food',
    children: [
      { id: 'food-bakery', name: 'Bakery', children: [] },
      { id: 'food-dairy-eggs', name: 'Dairy & Eggs', children: [] },
      { id: 'food-frozen', name: 'Frozen', children: [] },
      { id: 'food-fruits-vegetables', name: 'Fruits & Vegetables', children: [] },
      { id: 'food-meat-fish', name: 'Meat & Fish', children: [] },
      { id: 'food-pantry', name: 'Pantry', children: [] },
      { id: 'food-snacks-sweets', name: 'Snacks & Sweets', children: [] },
    ],
  },
  {
    id: 'household',
    name: 'Household',
    children: [{ id: 'household-cleaning', name: 'Cleaning', children: [] }],
  },
  {
    id: 'personal-care',
    name: 'Personal Care',
    children: [{ id: 'personal-care-hygiene', name: 'Hygiene', children: [] }],
  },
  { id: 'pet', name: 'Pet', children: [] },
];

// Leaf categories and how many test products each one has. The pantry has more than one page.
const COUNTS = {
  baby: 2,
  'beverages-juices-smoothies': 2,
  'food-bakery': 2,
  'food-dairy-eggs': 2,
  'food-frozen': 1,
  'food-fruits-vegetables': 3,
  'food-meat-fish': 1,
  'food-pantry': 14,
  'food-snacks-sweets': 2,
  'household-cleaning': 2,
  'personal-care-hygiene': 1,
  pet: 1,
};

function product(id, name, categoryId, overrides = {}) {
  return {
    id,
    name,
    brand: 'Test brand',
    categoryId,
    priceCents: 1250,
    quantity: 0.5,
    unit: 'KG',
    unitPriceCents: 2500,
    labels: ['organic'],
    allergens: ['gluten'],
    allergenStatus: 'KNOWN',
    nutriScore: 'B',
    imageUrl: null,
    stock: { status: 'IN_STOCK' },
    description: `A test product of ${categoryId}.`,
    nutrition: { energyKcal: 250, fatG: 3.5, sugarsG: 2, saltG: 1.1 },
    ...overrides,
  };
}

const PRODUCTS = Object.entries(COUNTS).flatMap(([categoryId, count]) =>
  Array.from({ length: count }, (_, index) =>
    product(`T-${categoryId}-${index + 1}`, `Test ${categoryId} ${index + 1}`, categoryId),
  ),
);
// Products with the cases the store must show carefully.
PRODUCTS.push(
  product('T-UNKNOWN', 'Test unknown allergens', 'food-bakery', {
    allergens: [],
    allergenStatus: 'UNKNOWN',
    nutriScore: null,
    nutrition: null,
  }),
  product('T-LOW', 'Test low stock', 'food-bakery', { stock: { status: 'LOW', remaining: 3 } }),
  product('T-OUT', 'Test out of stock', 'food-bakery', { stock: { status: 'OUT_OF_STOCK' } }),
);

// The fields of a list (the page fields are left out, like the site server does).
const PAGE_FIELDS = ['description', 'nutrition'];

function listItem(item) {
  return Object.fromEntries(Object.entries(item).filter(([key]) => !PAGE_FIELDS.includes(key)));
}

function categoryOf(item) {
  const find = (nodes) =>
    nodes.flatMap((node) => (node.id === item.categoryId ? [node] : find(node.children)));
  const [node] = find(CATEGORIES);
  return { id: node.id, name: node.name };
}

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

const ok = (res, data) => send(res, 200, { success: true, code: 200, data });

createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  const path = url.pathname;

  if (path === '/health') return ok(res, { database: 'up' });
  if (path === '/products/filters') {
    return ok(res, {
      labels: ['organic'],
      allergens: ['gluten'],
      nutriScores: [],
      categories: CATEGORIES,
    });
  }
  if (path === '/products') {
    const categoryId = url.searchParams.get('categoryId');
    const limit = Number(url.searchParams.get('limit') ?? 20);
    const offset = Number(url.searchParams.get('offset') ?? 0);
    const matching = PRODUCTS.filter(
      (item) =>
        !categoryId ||
        item.categoryId === categoryId ||
        item.categoryId.startsWith(`${categoryId}-`),
    );
    return ok(res, {
      items: matching.slice(offset, offset + limit).map(listItem),
      total: matching.length,
    });
  }
  const productId = /^\/products\/([^/]+)$/.exec(path)?.[1];
  if (productId === 'T-DOWN') {
    // A site server in trouble: an error page that is not in the response format.
    res.writeHead(502, { 'content-type': 'text/html' });
    return res.end('<html>Bad gateway</html>');
  }
  const item = PRODUCTS.find((candidate) => candidate.id === productId);
  if (item) return ok(res, { ...item, category: categoryOf(item) });
  return send(res, 404, { success: false, code: 404, message: 'Product not found' });
}).listen(PORT, () => console.log(`mock site server on http://localhost:${PORT}`));
