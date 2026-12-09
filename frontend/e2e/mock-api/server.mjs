// A stand-in for the site server in the end-to-end tests: the CI runs them without the backend,
// and the store reads the catalog on the server side (API_URL), where Playwright cannot catch the
// requests. It answers the catalog routes in the site server's format, from the fictitious data
// below. It also stands in for the login (#106), cart (#107) and preferences (#32) routes: the browser
// calls them directly, with the session cookie, from the store's origin (CORS). Started by playwright.config.ts;
// `node e2e/mock-api/server.mjs [port] [store origin]` to try it alone.
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';

const PORT = Number(process.argv[2] ?? 4100);
// The only origin allowed to call with cookies, like SITE_ORIGIN on the site server.
const STORE_ORIGIN = process.argv[3] ?? 'http://localhost:3100';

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
// Two drinks that differ from the rest, for the filters and the sorts of the search (#108).
Object.assign(
  PRODUCTS.find((item) => item.id === 'T-beverages-juices-smoothies-1'),
  {
    labels: ['vegan', 'organic'],
    allergens: [],
    nutriScore: 'A',
    priceCents: 300,
    quantity: 1,
    unit: 'L',
    unitPriceCents: 300,
  },
);
Object.assign(
  PRODUCTS.find((item) => item.id === 'T-beverages-juices-smoothies-2'),
  {
    labels: ['vegan'],
    allergens: ['sulphites'],
    nutriScore: 'C',
    priceCents: 450,
    quantity: 0.5,
    unit: 'L',
    unitPriceCents: 900,
  },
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

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json', ...headers });
  res.end(JSON.stringify(body));
}

const ok = (res, data) => send(res, 200, { success: true, code: 200, data });
const fail = (res, status, message, extra = {}) =>
  send(res, status, { success: false, code: status, message, ...extra });

// Accounts, by email: the password, as typed. The demo account exists from the start, like the
// seed's demo accounts; the others are created by the sign-up tests (in memory, never saved).
const DEMO_EMAIL = 'v-0001@nook.test';
const DEMO_PASSWORD = 'demo-password-1234';
// Two accounts for the recommendations (#39): the AI down (the site server's own best sellers,
// without reasons), and the site server failing (the sections disappear).
const RECO_DOWN_EMAIL = 'reco-down@nook.test';
const RECO_BROKEN_EMAIL = 'reco-broken@nook.test';
const accounts = new Map([
  [DEMO_EMAIL, DEMO_PASSWORD],
  [RECO_DOWN_EMAIL, DEMO_PASSWORD],
  [RECO_BROKEN_EMAIL, DEMO_PASSWORD],
]);
// Open sessions: the cookie's value gives the email.
const sessions = new Map();
const SESSION_COOKIE = 'fs_store';
// An email that makes the server fail like a server in trouble, to test the message.
const DOWN_EMAIL = 'down@nook.test';

// The same rules and messages as the site server (backend modules/auth/auth.schemas.ts).
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fieldErrors(isSignUp, email, password) {
  const errors = [];
  if (!EMAIL_PATTERN.test(email)) {
    errors.push({ field: 'email', message: 'Enter a valid email address' });
  }
  if (isSignUp && password.length < 12) {
    errors.push({ field: 'password', message: 'The password must be at least 12 characters' });
  }
  if (!isSignUp && password.length === 0) {
    errors.push({ field: 'password', message: 'Enter your password' });
  }
  return errors;
}

// The value of the session cookie sent with the request, if any.
function sessionToken(req) {
  const cookie = (req.headers.cookie ?? '')
    .split(';')
    .map((part) => part.trim().split('='))
    .find(([name]) => name === SESSION_COOKIE);
  return cookie?.[1];
}

function sessionEmail(req) {
  return sessions.get(sessionToken(req));
}

function account(email) {
  return { email, role: 'CUSTOMER', villagerId: 'V-TEST' };
}

function openSession(res, status, email) {
  const token = randomUUID();
  sessions.set(token, email);
  send(
    res,
    status,
    { success: true, code: status, data: account(email) },
    {
      'set-cookie': `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax`,
    },
  );
}

// GET /products: the same rules as the site server (backend products.service.ts), on the
// fictitious catalog. Every word must be in the name, the brand or the category's name.
function searchProducts(res, params) {
  const list = (name) => (params.get(name) ?? '').split(',').filter(Boolean);
  const words = (params.get('q') ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const categoryId = params.get('categoryId');
  const labels = list('labels');
  const withoutAllergens = list('withoutAllergens');
  const nutriScores = list('nutriScore');
  const inStock = params.get('inStock') === 'true';
  const limit = Number(params.get('limit') ?? 20);
  const offset = Number(params.get('offset') ?? 0);

  const matching = PRODUCTS.filter((item) => {
    const text = `${item.name} ${item.brand ?? ''} ${categoryOf(item).name}`.toLowerCase();
    return (
      words.every((word) => text.includes(word)) &&
      (!categoryId ||
        item.categoryId === categoryId ||
        item.categoryId.startsWith(`${categoryId}-`)) &&
      labels.every((label) => item.labels.includes(label)) &&
      // A product whose allergens are not known is left out of "without these allergens".
      (withoutAllergens.length === 0 ||
        (item.allergenStatus === 'KNOWN' &&
          !withoutAllergens.some((allergen) => item.allergens.includes(allergen)))) &&
      (nutriScores.length === 0 || nutriScores.includes(item.nutriScore)) &&
      (!inStock || item.stock.status !== 'OUT_OF_STOCK')
    );
  });
  // Without a sort, the catalog's order (the places' tests count on it); the site server's
  // own order is by name, or the AI's.
  const sort = params.get('sort');
  const field = { name: 'name', price: 'priceCents', unitPrice: 'unitPriceCents' }[
    sort?.replace('-', '') ?? ''
  ];
  const direction = sort?.startsWith('-') ? -1 : 1;
  // Ties by id, like the site server, so a page never shows a product twice.
  if (field)
    matching.sort((a, b) => {
      const order = field === 'name' ? a.name.localeCompare(b.name) : a[field] - b[field];
      return direction * order || a.id.localeCompare(b.id);
    });
  return ok(res, {
    items: matching.slice(offset, offset + limit).map(listItem),
    total: matching.length,
  });
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  try {
    return JSON.parse(Buffer.concat(chunks).toString() || '{}');
  } catch {
    return {};
  }
}

// POST /auth/signup and /auth/login.
async function logIn(req, res, isSignUp) {
  const body = await readBody(req);
  const email = String(body.email ?? '')
    .trim()
    .toLowerCase();
  const password = String(body.password ?? '');
  if (email === DOWN_EMAIL) {
    res.writeHead(502, { 'content-type': 'text/html' });
    return res.end('<html>Bad gateway</html>');
  }
  const errors = fieldErrors(isSignUp, email, password);
  if (errors.length > 0) return fail(res, 400, 'Invalid request', { errors });
  if (isSignUp) {
    if (accounts.has(email)) return fail(res, 409, 'An account already exists with this email');
    accounts.set(email, password);
    return openSession(res, 201, email);
  }
  if (accounts.get(email) !== password) return fail(res, 401, 'Email or password incorrect');
  return openSession(res, 200, email);
}

// Carts, by email: productId -> quantity, in the order the products were added.
const carts = new Map();
const MAX_CART_LINES = 50;
const MAX_LINE_QUANTITY = 99;
// The units each product has: the stock status of the catalog, as numbers.
function unitsOf(item) {
  if (item.stock.status === 'LOW') return item.stock.remaining;
  return item.stock.status === 'OUT_OF_STOCK' ? 0 : 100;
}
// "Redo my usual cart" of every account: the last order, with a product now out of stock.
const USUAL_ORDER = [
  { productId: 'T-food-pantry-1', quantity: 2 },
  { productId: 'T-OUT', quantity: 1 },
];

function cartOf(email) {
  if (!carts.has(email)) carts.set(email, new Map());
  return carts.get(email);
}

// The cart as the site server gives it (backend modules/cart/cart.service.ts `getCart`).
function cartView(email) {
  const items = [...cartOf(email)].map(([productId, quantity]) => {
    const item = PRODUCTS.find((candidate) => candidate.id === productId);
    return {
      productId,
      name: item.name,
      imageUrl: null,
      priceCents: item.priceCents,
      quantity,
      lineTotalCents: item.priceCents * quantity,
      stock: item.stock,
      problem: unitsOf(item) < quantity ? 'NOT_ENOUGH_STOCK' : null,
    };
  });
  return {
    items,
    totalCents: items.reduce((total, line) => total + line.lineTotalCents, 0),
    canCheckout: items.length > 0 && items.every((line) => line.problem === null),
  };
}

// /cart, /cart/items/:productId and /cart/usual, for a logged-in villager only.
async function handleCart(req, res, path) {
  const email = sessionEmail(req);
  if (!email) return fail(res, 401, 'You need to log in');
  const lines = cartOf(email);
  const productId = decodeURIComponent(/^\/cart\/items\/([^/]+)$/.exec(path)?.[1] ?? '');

  if (req.method === 'GET' && path === '/cart') return ok(res, cartView(email));
  if (req.method === 'DELETE' && path === '/cart') {
    lines.clear();
    return ok(res, cartView(email));
  }
  if (req.method === 'DELETE' && productId) {
    lines.delete(productId);
    return ok(res, cartView(email));
  }
  if (req.method === 'PUT' && productId) {
    const { quantity } = await readBody(req);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_LINE_QUANTITY) {
      return fail(res, 400, 'Invalid request', {
        errors: [{ field: 'quantity', message: 'Invalid quantity' }],
      });
    }
    const item = PRODUCTS.find((candidate) => candidate.id === productId);
    if (!item) return fail(res, 404, 'Product not available');
    if (unitsOf(item) < quantity) return fail(res, 409, `Not enough stock for ${item.name}`);
    if (!lines.has(productId) && lines.size >= MAX_CART_LINES) {
      return fail(res, 409, 'Your cart is full');
    }
    lines.set(productId, quantity);
    return ok(res, cartView(email));
  }
  if (req.method === 'POST' && path === '/cart/usual') {
    let added = 0;
    const skipped = [];
    for (const { productId: id, quantity } of USUAL_ORDER) {
      if (lines.has(id)) continue;
      const item = PRODUCTS.find((candidate) => candidate.id === id);
      if (unitsOf(item) <= 0) {
        skipped.push({ productId: id, name: item.name, reason: 'OUT_OF_STOCK' });
        continue;
      }
      lines.set(id, quantity);
      added += 1;
    }
    return ok(res, { cart: cartView(email), added, skipped });
  }
  return fail(res, 404, 'Route not found');
}

// Preferences, by email (backend modules/preferences): a new account has none declared.
const NOTHING_DECLARED = {
  diets: [],
  allergens: [],
  favoriteCategoryIds: [],
  largeText: false,
  highContrast: false,
  largeTargets: false,
  stepByStep: false,
  suggestionLimit: 6,
  onboardingDoneAt: null,
};
const preferences = new Map();

// GET and PUT /me/preferences, for a logged-in villager only: only the fields sent change.
async function handlePreferences(req, res) {
  const email = sessionEmail(req);
  if (!email) return fail(res, 401, 'You need to log in');
  const saved = preferences.get(email) ?? NOTHING_DECLARED;
  if (req.method === 'GET') return ok(res, saved);
  if (req.method !== 'PUT') return fail(res, 404, 'Route not found');
  const { onboardingDone, ...changes } = await readBody(req);
  const onboardingDoneAt =
    saved.onboardingDoneAt ?? (onboardingDone ? new Date().toISOString() : null);
  const next = { ...saved, ...changes, onboardingDoneAt };
  preferences.set(email, next);
  return ok(res, next);
}

// GET /recommendations/:type (backend modules/recommendations): the site server's answer, the
// AI's list or, when the AI cannot answer, its own best sellers (`fallback: true`, no reason).
// The demo account has a history; a new account has none, so its personal lists are the
// fallback and its cold start list answers. A visitor gets the non-personal lists only.
const PERSONAL = new Set(['BUY_AGAIN', 'USUAL', 'FOR_YOU']);
const TYPE_OF_PATH = {
  popular: 'POPULAR',
  'cold-start': 'COLD_START',
  'buy-again': 'BUY_AGAIN',
  usual: 'USUAL',
  'for-you': 'FOR_YOU',
  similar: 'SIMILAR',
  replace: 'REPLACE',
};
const reason = (reasonCode, reasonParams, text) => ({ reasonCode, reasonParams, reason: text });
const AI_LISTS = {
  POPULAR: ['T-food-pantry-1', 'T-food-pantry-2', 'T-food-pantry-3', 'T-food-pantry-4'].map(
    (id, i) => [
      id,
      reason(
        'BEST_SELLER',
        { count: 40 - i, days: 30 },
        `Bought ${40 - i} times on the island in the last 30 days`,
      ),
    ],
  ),
  COLD_START: ['T-food-fruits-vegetables-1', 'T-food-fruits-vegetables-2'].map((id) => [
    id,
    reason(
      'BEST_SELLER',
      { count: 25, days: 30 },
      'Bought 25 times on the island in the last 30 days',
    ),
  ]),
  BUY_AGAIN: ['T-food-dairy-eggs-1', 'T-food-fruits-vegetables-3', 'T-food-pantry-5'].map((id) => [
    id,
    reason('STREAK', { orders: 3 }, 'You bought it in your last 3 orders'),
  ]),
  USUAL: ['T-food-dairy-eggs-1', 'T-food-dairy-eggs-2', 'T-food-pantry-5'].map((id) => [
    id,
    reason('FREQUENT', { count: 3, orders: 4 }, 'In 3 of your last 4 orders'),
  ]),
  FOR_YOU: ['T-food-snacks-sweets-1', 'T-food-snacks-sweets-2'].map((id) => [
    id,
    reason('ALSO_BOUGHT', { villagers: 12 }, 'Villagers who buy Test food-pantry 5 also buy this'),
  ]),
};
const NO_REASON = { reasonCode: null, reasonParams: null, reason: null };

// What the site server lets through: in stock, never a declared allergen nor unknown allergens.
function showable(item, allergens) {
  if (item.stock.status === 'OUT_OF_STOCK') return false;
  if (allergens.length === 0) return true;
  return item.allergenStatus === 'KNOWN' && !item.allergens.some((a) => allergens.includes(a));
}

function handleRecommendations(req, res, url, path) {
  const type = TYPE_OF_PATH[path.slice('/recommendations/'.length)];
  if (!type) return fail(res, 400, 'Invalid request');
  const email = sessionEmail(req);
  if (email === RECO_BROKEN_EMAIL) return fail(res, 500, 'Internal error');
  const productId = url.searchParams.get('productId');
  const subject = productId ? PRODUCTS.find((item) => item.id === productId) : undefined;
  if ((type === 'SIMILAR' || type === 'REPLACE') && !subject)
    return fail(res, 404, 'Product not found');
  const declared = email ? (preferences.get(email) ?? NOTHING_DECLARED) : NOTHING_DECLARED;
  const limit = Number(url.searchParams.get('limit')) || declared.suggestionLimit;
  // The demo account has a history; a new account and a visitor have none.
  const hasHistory = email === DEMO_EMAIL;
  const aiDown = email === RECO_DOWN_EMAIL || (PERSONAL.has(type) && !hasHistory);
  let entries;
  if (type === 'SIMILAR' || type === 'REPLACE') {
    // The same shelf, from facts of the catalog (the fallback: the same shelf's best sellers).
    entries = PRODUCTS.filter(
      (item) => item.categoryId === subject.categoryId && item.id !== subject.id,
    ).map((item) => [
      item.id,
      reason('SAME_KIND', {}, 'Same shelf, Nutri-Score B, like this product'),
    ]);
  } else if (aiDown) {
    entries = PRODUCTS.filter((item) => item.categoryId === 'food-pantry').map((item) => [
      item.id,
      NO_REASON,
    ]);
  } else {
    entries = AI_LISTS[type];
  }
  const items = entries
    .map(([id, why]) => ({ product: PRODUCTS.find((item) => item.id === id), why }))
    .filter(
      ({ product }) => product && showable(product, declared.allergens) && product.id !== productId,
    )
    .slice(0, limit)
    .map(({ product, why }) => ({ product: listItem(product), ...(aiDown ? NO_REASON : why) }));
  return ok(res, { type, fallback: aiDown, items });
}

// POST /recommendations/reactions: taken and forgotten, like for a villager without consent.
async function handleReactions(req, res) {
  const body = await readBody(req);
  if (!Array.isArray(body.reactions) || body.reactions.length === 0) {
    return fail(res, 400, 'Invalid request');
  }
  return send(res, 202, { success: true, code: 202, data: null });
}

// The back-office (#45, #46): the seed's four staff accounts, and the site server's two sessions,
// each open to some roles only (backend middlewares/backoffice-auth.ts, backoffice-data-auth.ts).
const STAFF = new Map([
  ['nook.admin@nook.test', 'ADMIN'],
  ['nook.store@nook.test', 'STORE_MANAGER'],
  ['nook.data@nook.test', 'DATA_STEWARD'],
  ['nook.analyst@nook.test', 'PRODUCT_ANALYST'],
]);
const STAFF_SESSIONS = {
  backoffice: { cookie: 'fs_backoffice', roles: ['ADMIN', 'STORE_MANAGER'], open: new Map() },
  'backoffice-data': {
    cookie: 'fs_backoffice_data',
    roles: ['ADMIN', 'DATA_STEWARD', 'PRODUCT_ANALYST'],
    open: new Map(),
  },
};

function cookieValue(req, name) {
  return (req.headers.cookie ?? '')
    .split(';')
    .map((part) => part.trim().split('='))
    .find(([cookieName]) => cookieName === name)?.[1];
}

function staffOf(req, kind) {
  const email = STAFF_SESSIONS[kind].open.get(cookieValue(req, STAFF_SESSIONS[kind].cookie));
  return email ? { email, role: STAFF.get(email) } : null;
}

// POST login, GET me, POST logout of one back-office session.
async function handleStaffAuth(req, res, kind, action) {
  const session = STAFF_SESSIONS[kind];
  if (req.method === 'POST' && action === 'login') {
    const { email, password } = await readBody(req);
    const role = STAFF.get(email);
    if (!role || password !== DEMO_PASSWORD) return fail(res, 401, 'Invalid email or password');
    if (!session.roles.includes(role)) return fail(res, 403, 'Not allowed');
    const token = randomUUID();
    session.open.set(token, email);
    return send(
      res,
      200,
      { success: true, code: 200, data: { email, role } },
      { 'set-cookie': `${session.cookie}=${token}; Path=/; HttpOnly; SameSite=Lax` },
    );
  }
  const staff = staffOf(req, kind);
  if (!staff) return fail(res, 401, 'You need to log in');
  if (req.method === 'GET' && action === 'me') return ok(res, staff);
  if (req.method === 'POST' && action === 'logout') {
    session.open.delete(cookieValue(req, session.cookie));
    return send(
      res,
      200,
      { success: true, code: 200, data: null },
      { 'set-cookie': `${session.cookie}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax` },
    );
  }
  return fail(res, 404, 'Route not found');
}

const ranked = (productId, name, unitsSold, revenueCents) => ({
  productId,
  name,
  brand: 'Test brand',
  unitsSold,
  revenueCents,
});
const stockRow = (productId, name, quantity, alertType) => ({
  productId,
  name,
  brand: 'Test brand',
  quantity,
  alertThreshold: 5,
  status: quantity > 0 ? 'IN_STOCK' : 'OUT_OF_STOCK',
  updatedAt: '2026-12-01T10:00:00.000Z',
  alert: alertType !== null,
  alertType,
});
const STOCK_ROWS = [
  stockRow('T-food-bakery-1', 'Test food-bakery 1', 40, null),
  stockRow('T-food-bakery-2', 'Test food-bakery 2', 3, 'LOW_STOCK'),
  stockRow('T-OUT', 'Test out of stock', 0, 'OUT_OF_STOCK'),
];
const VILLAGER_PSEUDONYM = 'Villager-7F3A9C1B';

// The back-office routes, with fixed data; the role is checked like the site server does.
function handleBackoffice(req, res, path, url) {
  if (req.method !== 'GET') return fail(res, 404, 'Route not found');
  const isData = path.startsWith('/backoffice-data/');
  const staff = staffOf(req, isData ? 'backoffice-data' : 'backoffice');
  if (!staff) return fail(res, 401, 'You need to log in');
  if (path === '/backoffice/sales') {
    const best = [
      ranked('T-food-bakery-1', 'Test food-bakery 1', 12, 3000),
      ranked('T-food-bakery-2', 'Test food-bakery 2', 4, 2600),
    ];
    return ok(res, {
      period: { from: url.searchParams.get('from'), to: url.searchParams.get('to') },
      totalUnitsSold: 16,
      totalRevenueCents: 5600,
      bestSellers: { chart: best, table: best },
      worstSellers: { chart: [...best].reverse(), table: [...best].reverse() },
    });
  }
  if (path === '/backoffice/stock') {
    const alerts = STOCK_ROWS.filter((row) => row.alert);
    return ok(res, {
      stockLevels: { chart: STOCK_ROWS, table: STOCK_ROWS },
      alerts: { chart: alerts, table: alerts },
    });
  }
  const canSeeVillagers = ['ADMIN', 'DATA_STEWARD'].includes(staff.role);
  if (path === '/backoffice-data/customers') {
    if (!canSeeVillagers) return fail(res, 403, 'Not allowed');
    const q = (url.searchParams.get('q') ?? '').toLowerCase();
    const found = VILLAGER_PSEUDONYM.toLowerCase().includes(q);
    return ok(
      res,
      found ? [{ pseudonym: VILLAGER_PSEUDONYM, createdAt: '2026-07-18T09:00:00.000Z' }] : [],
    );
  }
  const pseudonym = /^\/backoffice-data\/customers\/([^/]+)$/.exec(path)?.[1];
  if (pseudonym) {
    if (!canSeeVillagers) return fail(res, 403, 'Not allowed');
    if (decodeURIComponent(pseudonym) !== VILLAGER_PSEUDONYM) return fail(res, 404, 'Not found');
    return ok(res, {
      customer: {
        pseudonym: VILLAGER_PSEUDONYM,
        origin: 'HISTORY',
        createdAt: '2026-07-18T09:00:00.000Z',
      },
      purchases: [
        {
          id: 'O-H1',
          status: 'CONFIRMED',
          totalCents: 1150,
          createdAt: '2026-11-20T10:00:00.000Z',
          items: [{ productId: 'T-food-bakery-1', quantity: 3, unitPriceCents: 250 }],
        },
      ],
      preferences: { diets: ['vegetarian'], allergens: ['nuts'], favoriteCategoryIds: [] },
      consents: [
        {
          purpose: 'PERSONALIZATION',
          granted: true,
          textVersion: 'store-1.0',
          createdAt: '2026-11-01T10:00:00.000Z',
        },
      ],
    });
  }
  if (path === '/backoffice-data/flow') {
    if (!canSeeVillagers) return fail(res, 403, 'Not allowed');
    return ok(res, {
      simulated: url.searchParams.get('simulated') === 'true',
      byStatus: [
        { status: 'FAILED', count: 1 },
        { status: 'PENDING', count: 4 },
        { status: 'SENT', count: 1200 },
      ],
      byType: [
        { type: 'cart_item_added', status: 'SENT', count: 900 },
        { type: 'order_confirmed', status: 'FAILED', count: 1 },
      ],
      recentProblems: [
        {
          id: 'E-1',
          type: 'order_confirmed',
          status: 'FAILED',
          attempts: 3,
          lastError: 'timeout',
          rejectReason: null,
          createdAt: '2026-12-08T10:00:00.000Z',
        },
      ],
      oldestWaitingAt: '2026-12-08T09:00:00.000Z',
      erasures: [
        { status: 'COMPLETED', count: 2 },
        { status: 'SITE_DONE', count: 1 },
      ],
    });
  }
  if (path === '/backoffice-data/usage') {
    if (!['ADMIN', 'PRODUCT_ANALYST'].includes(staff.role)) return fail(res, 403, 'Not allowed');
    const simulated = url.searchParams.get('simulated') === 'true';
    return ok(res, {
      simulated,
      used: simulated
        ? [
            { feature: 'cart_add', eventCount: 420 },
            { feature: 'product_search', eventCount: 610 },
          ]
        : [{ feature: 'product_search', eventCount: 3 }],
    });
  }
  return fail(res, 404, 'Route not found');
}

// GET /me/data (backend modules/me-data): what the site server holds about the villager. The
// demo account arrived in July and has three orders, newest first; a new account has none.
const DEMO_ORDERS = [
  {
    id: 'O-3',
    status: 'PENDING',
    totalCents: 450,
    createdAt: '2026-12-05T10:00:00.000Z',
    items: [{ productId: 'T-food-bakery-1', quantity: 1, unitPriceCents: 450 }],
  },
  {
    id: 'O-2',
    status: 'CONFIRMED',
    totalCents: 1150,
    createdAt: '2026-11-20T10:00:00.000Z',
    items: [
      { productId: 'T-food-bakery-1', quantity: 2, unitPriceCents: 250 },
      { productId: 'T-food-bakery-2', quantity: 1, unitPriceCents: 650 },
    ],
  },
  {
    id: 'O-1',
    status: 'CONFIRMED',
    totalCents: 300,
    createdAt: '2026-08-02T10:00:00.000Z',
    items: [{ productId: 'T-food-bakery-1', quantity: 1, unitPriceCents: 300 }],
  },
];
const createdAt = new Map([[DEMO_EMAIL, '2026-07-18T09:00:00.000Z']]);

// GET and POST /me/consents (backend modules/consents, #31): the latest choice of each purpose,
// never answered counting as refused.
const NO_CONSENT = { PERSONALIZATION: false, ANALYTICS: false };
const consents = new Map();

async function handleConsents(req, res) {
  const email = sessionEmail(req);
  if (!email) return fail(res, 401, 'You need to log in');
  const saved = consents.get(email) ?? NO_CONSENT;
  if (req.method === 'GET') return ok(res, saved);
  if (req.method !== 'POST') return fail(res, 404, 'Route not found');
  const { purpose, granted, textVersion } = await readBody(req);
  if (!(purpose in NO_CONSENT) || typeof granted !== 'boolean' || !textVersion) {
    return fail(res, 400, 'Invalid consent');
  }
  const next = { ...saved, [purpose]: granted };
  consents.set(email, next);
  return send(res, 201, { success: true, code: 201, data: next });
}

// DELETE /me/data (backend modules/me-data, #43): needs the explicit confirmation. The account
// is erased and this session ended; the demo account itself stays, since the tests share it.
async function eraseMyData(req, res, email) {
  const { confirmation } = await readBody(req);
  if (confirmation !== 'DELETE_MY_DATA') return fail(res, 400, 'Confirmation required');
  if (email !== DEMO_EMAIL) {
    preferences.delete(email);
    consents.delete(email);
    createdAt.delete(email);
  }
  sessions.delete(sessionToken(req));
  return send(
    res,
    200,
    { success: true, code: 200, data: { deleted: true, alreadyErased: false } },
    { 'set-cookie': `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax` },
  );
}

async function handleMyData(req, res) {
  const email = sessionEmail(req);
  if (!email) return fail(res, 401, 'You need to log in');
  if (req.method === 'DELETE') return eraseMyData(req, res, email);
  if (req.method !== 'GET') return fail(res, 404, 'Route not found');
  if (!createdAt.has(email)) createdAt.set(email, new Date().toISOString());
  return ok(res, {
    profile: { id: 'V-TEST', email, createdAt: createdAt.get(email) },
    preferences: preferences.get(email) ?? NOTHING_DECLARED,
    consents: consents.get(email) ?? NO_CONSENT,
    orders: email === DEMO_EMAIL ? DEMO_ORDERS : [],
  });
}

// POST /checkout and GET /orders/:id (backend modules/payment and orders, #33). There is no
// Stripe here: the "payment page" is the order page itself. The first read of a new order says
// PENDING, the next ones CONFIRMED and the cart is emptied, like after Stripe's webhook. An
// account whose email starts with "refused" has its payment refused (CANCELLED).
const orders = new Map();

function handleCheckout(req, res) {
  const email = sessionEmail(req);
  if (!email) return fail(res, 401, 'You need to log in');
  const view = cartView(email);
  if (view.items.length === 0) return fail(res, 409, 'Your cart is empty');
  if (!view.canCheckout) return fail(res, 409, 'Some products in your cart cannot be ordered');
  if (view.totalCents < 5000) return fail(res, 409, 'The minimum order is 50 bells');
  const id = `O-${orders.size + 1}-${Date.now()}`;
  orders.set(id, {
    email,
    reads: 0,
    order: {
      id,
      status: 'PENDING',
      totalCents: view.totalCents,
      createdAt: new Date().toISOString(),
      confirmedAt: null,
      items: view.items.map((line) => ({
        productId: line.productId,
        name: line.name,
        quantity: line.quantity,
        unitPriceCents: line.priceCents,
      })),
    },
  });
  return send(res, 201, {
    success: true,
    code: 201,
    data: { orderId: id, checkoutUrl: `${STORE_ORIGIN}/orders/${id}` },
  });
}

function handleOrder(req, res, path) {
  const email = sessionEmail(req);
  if (!email) return fail(res, 401, 'You need to log in');
  const entry = orders.get(decodeURIComponent(path.slice('/orders/'.length)));
  if (!entry || entry.email !== email) return fail(res, 404, 'Order not found');
  entry.reads += 1;
  if (entry.order.status === 'PENDING' && entry.reads > 1) {
    if (email.startsWith('refused')) {
      entry.order.status = 'CANCELLED';
    } else {
      entry.order.status = 'CONFIRMED';
      entry.order.confirmedAt = new Date().toISOString();
      cartOf(email).clear();
    }
  }
  return ok(res, entry.order);
}

// The headers that let the store's pages call with cookies, on every answer (CORS).
function allowStore(req, res) {
  if (req.headers.origin !== STORE_ORIGIN) return;
  res.setHeader('access-control-allow-origin', STORE_ORIGIN);
  res.setHeader('access-control-allow-credentials', 'true');
  res.setHeader('vary', 'Origin');
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  const path = url.pathname;
  allowStore(req, res);

  // The browser asks first whether it may send JSON with cookies (preflight).
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'access-control-allow-methods': 'GET,POST,PUT,DELETE',
      'access-control-allow-headers': 'Content-Type',
    });
    return res.end();
  }
  // The store's server reads with the session and must ask the site server not to renew it
  // there (issue #117): a read with the cookie but without that header is refused, so a test
  // fails if the store forgets it.
  if (req.method === 'GET' && sessionToken(req) && req.headers['x-session-renewal'] !== 'skip') {
    return fail(res, 400, 'A read with the session must come from the store server');
  }
  if (req.method === 'POST' && path === '/auth/signup') return logIn(req, res, true);
  if (req.method === 'POST' && path === '/auth/login') return logIn(req, res, false);
  if (path === '/auth/me') {
    const email = sessionEmail(req);
    return email ? ok(res, account(email)) : fail(res, 401, 'You need to log in');
  }
  if (req.method === 'POST' && path === '/auth/renew') {
    // Like a session last extended more than a day ago: the cookie comes back with a 30-day
    // expiry (the cookie of the login has none), which the tests can see in the browser.
    const token = sessionToken(req);
    if (!sessionEmail(req)) return fail(res, 401, 'You need to log in');
    return send(
      res,
      200,
      { success: true, code: 200, data: null },
      {
        'set-cookie': `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${30 * 24 * 60 * 60}; HttpOnly; SameSite=Lax`,
      },
    );
  }
  if (req.method === 'POST' && path === '/auth/logout') {
    // This session only: the tests run in parallel with the same demo account.
    if (!sessionEmail(req)) return fail(res, 401, 'You need to log in');
    sessions.delete(sessionToken(req));
    return send(
      res,
      200,
      { success: true, code: 200, data: null },
      {
        'set-cookie': `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`,
      },
    );
  }

  if (path === '/cart' || path.startsWith('/cart/')) return handleCart(req, res, path);
  if (path === '/me/preferences') return handlePreferences(req, res);
  if (req.method === 'POST' && path === '/recommendations/reactions') {
    return handleReactions(req, res);
  }
  if (req.method === 'GET' && path.startsWith('/recommendations/')) {
    return handleRecommendations(req, res, url, path);
  }
  if (path === '/me/data') return handleMyData(req, res);
  if (path === '/me/consents') return handleConsents(req, res);
  const staffAuth = /^\/(backoffice|backoffice-data)-auth\/(login|me|logout)$/.exec(path);
  if (staffAuth) return handleStaffAuth(req, res, staffAuth[1], staffAuth[2]);
  if (path.startsWith('/backoffice/') || path.startsWith('/backoffice-data/')) {
    return handleBackoffice(req, res, path, url);
  }
  if (req.method === 'POST' && path === '/checkout') return handleCheckout(req, res);
  if (req.method === 'GET' && path.startsWith('/orders/')) return handleOrder(req, res, path);

  if (path === '/health') return ok(res, { database: 'up' });
  if (path === '/products/filters') {
    // The distinct values of the catalog, sorted, like the site server.
    const distinct = (field) => [...new Set(PRODUCTS.flatMap((item) => item[field]))].sort();
    return ok(res, {
      labels: distinct('labels'),
      allergens: distinct('allergens'),
      nutriScores: ['A', 'B', 'C', 'D', 'E'],
      categories: CATEGORIES,
    });
  }
  if (path === '/products') return searchProducts(res, url.searchParams);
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
