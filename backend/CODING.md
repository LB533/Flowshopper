# Backend coding rules

How to write code in `backend/`. The goal: **any developer can read, review and change any
module**. When two ways are possible, choose the simpler one.

Most rules are checked by tools (`npm run lint`, `npm run format:check`, `npm run typecheck`), and
the CI runs them on every Pull Request. The reviewer checks the others. To change a rule, follow
[CONTRIBUTING.md](../CONTRIBUTING.md) (issue, agreement, `DECISIONS.md`).

The `health` module, the error middleware and `privacy/consent.service.ts` follow these rules: copy
them when you start a module.

---

## 1. A module

A module is one folder in `src/modules/` for one part of the site:

```text
src/modules/cart/
├── cart.routes.ts        # paths only: path → middlewares → controller
├── cart.controller.ts    # HTTP: validation, call to the service, response
├── cart.service.ts       # logic and database access
├── cart.schemas.ts       # zod schemas of the inputs
├── cart.service.test.ts  # unit tests (no database)
└── cart.int.test.ts      # integration tests (routes and service, real database)
```

Then add one line to `src/app.ts`: `app.use('/cart', cartRouter);`.

| File | Does | Never does |
|---|---|---|
| `*.routes.ts` | Lists the paths: one line per route, `path → middlewares → controller` | Any logic, even validation |
| `*.controller.ts` | One function per route: validates the request with a schema, calls the service, sends the response | Call Prisma, hold business logic |
| `*.service.ts` | Business logic, database access through `prisma` from `lib/db.ts` | Read `req` or `res` |
| `*.schemas.ts` | zod schemas and the types they give (`z.infer`) | Anything else |

- **Only services call Prisma.**
- A module uses another module **through its service only**, never its routes, controller or
  other files.

```ts
// cart.routes.ts: as simple as that
cartRouter.get('/', requireAuth, getCart);
cartRouter.post('/items', requireAuth, addCartItem);
```
- Code shared by several modules goes to `src/lib/`.
- Only `src/config/env.ts` reads `process.env`, and only `src/lib/db.ts` creates Prisma clients.

## 2. Functions, not classes

Services export plain functions:

```ts
/** Adds a product to the villager's cart, or increases its quantity. */
export async function addItem(villagerId: string, item: CartItemInput): Promise<void> {
  // ...
}
```

The only class is `HttpError` (an error has to be a class).

## 3. Naming

| What | Rule | Example |
|---|---|---|
| Files | kebab-case + role suffix | `order-item.service.ts` |
| Functions | camelCase, starts with a verb | `getCart`, `addItem`, `recordConsent` |
| Booleans | `is` / `has` | `isDatabaseUp`, `hasConsent` |
| Types | PascalCase | `CartItemInput` |
| Constants | UPPER_SNAKE_CASE | `MAX_CART_ITEMS` |
| URLs | plural, kebab-case, no prefix | `/products`, `/cart/items`, `/privacy/consents` |

- **Named exports only**: no `export default`, except where a tool requires one (config files).
- English everywhere: code, comments, messages.

## 4. Inputs: always validated with zod

Everything that comes from outside (`req.body`, `req.params`, `req.query`) goes through a zod
schema **before** it reaches the service.

```ts
// cart.schemas.ts
export const cartItemSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().positive(),
});
export type CartItemInput = z.infer<typeof cartItemSchema>;
```

```ts
// cart.controller.ts
/** POST /cart/items: adds a product to the villager's cart. */
export const addCartItem: RequestHandler = async (req, res) => {
  const item = cartItemSchema.parse(req.body); // invalid -> 400, see § 6
  await addItem(currentAccount(res).villagerId, item);
  res.status(201).json({ success: true, code: 201, data: null });
};
```

## 5. Responses

Every response has the same shape. `code` is the HTTP status.

**Success:**

```json
{ "success": true, "code": 200, "data": { "id": "P-1", "name": "Turnip" } }
```

**Error:**

```json
{ "success": false, "code": 404, "message": "Product not found" }
```

**Validation error** (sent by the error middleware), with one entry per invalid field:

```json
{
  "success": false,
  "code": 400,
  "message": "Invalid request",
  "errors": [{ "field": "quantity", "message": "Too small: expected number to be >0" }]
}
```

**List**, paginated with `?limit=&offset=`:

```json
{ "success": true, "code": 200, "data": { "items": [], "total": 0 } }
```

Routes write the success response by hand: `res.status(200).json({ success: true, code: 200, data })`.
Use the same number for `res.status()` and `code`.

## 6. Errors

To stop with an error, **throw**. Never write an error response by hand.

```ts
import { HttpError } from '../../lib/http-error.js';

if (!product) {
  throw new HttpError(404, 'Product not found');
}
```

`src/middlewares/error-handler.ts` turns every error into the format of § 5:

| Thrown | Response |
|---|---|
| `HttpError(status, message)` | `status`, with this message |
| `ZodError` (from `schema.parse`) | 400, with the `errors` list |
| Invalid JSON body | 400 |
| Anything else | 500 `Internal server error`; the details only go to the logs |

A message is read by the store's users: short, in English, **without internal details** (no SQL,
no stack trace, no personal data).

## 7. TypeScript

- **No `any`.** Use `unknown`, then validate (zod) or narrow it.
- A cast (`as`) needs a comment that explains why it is safe.
- **Do not write a type that already exists.** Database types come from Prisma
  (`generated/prisma/client.js`), input types from `z.infer`.
- **`type` everywhere**, never `interface`.
- Give exported functions an explicit return type.

## 8. Readability

Checked by ESLint (tests excepted):

| Rule | Limit |
|---|---|
| Lines per function (without blank lines and comments) | 40 |
| Complexity (`if`, `&&`, `??`, `?.`, ternaries…) | 10 |
| Nested blocks | 3 |
| Parameters | 3; above that, pass one object |

When a function is too long, split it into small functions with clear names
(see `src/seed/run.ts`: one function per step).

- **Return early** instead of nesting `if` blocks.
- **No magic values**: a number or text with a meaning gets a named constant
  (`const MAX_CART_ITEMS = 50`), or goes to `config/env.ts` if it depends on the environment.
  HTTP statuses are written as numbers (`404`).
- **Formatting is automatic**: run `npm run format` before committing. The CI runs
  `npm run format:check` (Prettier: single quotes, 100 characters per line).

## 9. Comments

- **One line of JSDoc** on every exported function: what it does, in one sentence.
- Inside a function, comment **why**, never what: the code already says what.

```ts
// Bad: increments the counter
count += 1;

// Good: the catalog counts from 1, the database from 0
count += 1;
```

- A rule turned off on one line (`eslint-disable-next-line`) always says why.

## 10. Async code

- `async` / `await` only, never `.then()`.
- Every promise is awaited (checked by ESLint).
- Express 5 sends the errors of async controllers to the error middleware: no `try/catch` in
  controllers just to send an error.

## 11. Database

- **Transaction** (`prisma.$transaction`) as soon as an action writes to several tables, for
  example an order, its stock movements and its outbox event.
- **Raw SQL** only when Prisma cannot do it, with a comment that says why. Always the
  `` $queryRaw`...` `` template (values become parameters); `$queryRawUnsafe` and
  `$executeRawUnsafe` are refused by ESLint.
- **Personal data**: always a `select` listing the fields you need. Never return a whole
  `Villager` (or any row with personal data) to the client.

```ts
const villager = await prisma.villager.findUnique({
  where: { id },
  select: { pseudonym: true, createdAt: true },
});
```

## 12. Tests

- Every **service** has tests, and every **route** has at least one integration test: one success
  case and one error case.
- **Only mock what is outside the project**: the recommendation service, the payment provider.
  The database is the real test database (`*.int.test.ts`, `db-test` service).
  Exception: a failure that the real database cannot produce during a test (database down) may be
  simulated with `vi.spyOn`, with a comment (see `health.int.test.ts`).
- The test name says the **behavior**: `'treats an empty allergen field as unknown'`, not
  `'test parseAllergens'`.
- Inside a test: **Arrange, Act, Assert**, separated by blank lines.

```ts
it('returns 404 for an unknown product', async () => {
  await resetDatabase();

  const res = await request(app).get('/products/does-not-exist');

  expect(res.status).toBe(404);
  expect(res.body).toEqual({ success: false, code: 404, message: 'Product not found' });
});
```

## 13. Logs

- Use `logger` from `src/lib/logger.ts` (pino), never `console` (refused by ESLint, except in the
  seed script).
- **Never log personal data**: log an id or a pseudonym, never a name, an email, a declared
  allergen or a diet.

```ts
logger.info({ orderId }, 'Order confirmed');
```

- The level is set by `LOG_LEVEL` (`info` by default, `silent` in tests).

## 14. The recommendation service

- The site **always works without it**.
- It is called only through one client, `src/lib/reco.ts` (to be written with the first
  recommendation feature), which:
  - sets a short timeout;
  - returns a fallback (for example an empty list, or the best sellers) when the service is slow,
    down or answers an error;
  - logs the failure without personal data.
- Modules never call `fetch` on the recommendation service themselves.

---

## Before opening a Pull Request

```bash
npm run format        # Prettier
npm run lint          # ESLint
npm run typecheck     # TypeScript
npm run coverage      # all tests, coverage >= 60 % (needs db-test)
```
