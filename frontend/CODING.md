# Store coding rules

How to write code in `frontend/`. The goal: **any developer can read, review and change any
page**, and **every customer can use the store**, including people who are not comfortable with
computers or who have a disability. When two ways are possible, choose the simpler one.

Most rules are checked by tools (`npm run format:check`, `npm run lint`, `npm test`,
`npm run e2e`), and the CI runs them on every Pull Request. The reviewer checks the others. To
change a rule, follow [CONTRIBUTING.md](../CONTRIBUTING.md) (issue, agreement, `DECISIONS.md`).

The home page (`app/page.tsx`), `features/health/`, `lib/api/` and `ui/status-message.tsx` follow
these rules: copy them when you start a page.

> This is Next.js 16 with `cacheComponents`: APIs differ from older versions. Before using a
> Next.js API, read its guide in `node_modules/next/dist/docs/`.

---

## 1. Folders

```text
src/
├── app/                    # routes only: page.tsx, layout.tsx, loading.tsx, error.tsx
│   └── products/[id]/page.tsx
├── features/               # one folder per part of the store, like the backend modules
│   └── cart/
│       ├── cart-summary.tsx
│       ├── add-to-cart-button.tsx
│       ├── cart.schemas.ts
│       └── add-to-cart-button.test.tsx
├── ui/                     # generic building blocks: Button, Field, StatusMessage…
└── lib/                    # shared code: api/ (site server client), formatting…
e2e/                        # Playwright journeys (*.spec.ts)
```

| Folder | Holds | Never holds |
|---|---|---|
| `app/` | Thin pages: read the params, put feature components together | Logic, `fetch`, long JSX |
| `features/<name>/` | Components and logic of one part of the store | Code used by several features |
| `ui/` | Components without business meaning, reused everywhere | Calls to the site server |
| `lib/` | Code shared by several features | Components |

- A feature uses another feature only through its exported components.
- Import with the `@/` alias (`@/ui/status-message`), not with `../../`.

## 2. Server and Client Components

- **Server Components by default.** They send no JavaScript to the browser: pages stay fast on
  an old phone.
- `'use client'` only for interactivity (clicks, typing, local state), in **small leaf
  components** (`add-to-cart-button.tsx`), never on a whole page.
- A Server Component that reads data at request time calls `await connection()` first, and is
  wrapped in `<Suspense>` (§ 8).

## 3. Data

### Reads: on the server, through `lib/api/server.ts`

```tsx
const productSchema = z.object({ id: z.string(), name: z.string(), priceCents: z.number() });

export async function ProductTitle({ id }: { id: string }) {
  await connection();
  const product = await apiGet(`/products/${id}`, productSchema);
  if (!product.success) return <StatusMessage tone="danger">{product.message}</StatusMessage>;
  return <h1>{product.data.name}</h1>;
}
```

- `apiGet` reads the response format of the site server (`{ success, code, data }`, see
  [backend/CODING.md § 5](../backend/CODING.md)) and checks `data` with a zod schema.
- It never throws: a network error or a timeout becomes a failure with a message to show.
- The browser never reads from the site server directly.

### Writes: from the browser, with `fetch` to the site server

Writes (add to cart, forms) are sent by a Client Component with `fetch` to
`NEXT_PUBLIC_API_URL`, with `credentials: 'include'` for the session cookie, and read the same
response format with `parseApiResponse` (`lib/api/response.ts`). The site server allows the
store's origin (CORS). Use the shared client, `apiSend` (`lib/api/browser.ts`): like `apiGet`,
it never throws.

A read that depends on who is logged in passes the session cookie on:
`apiGet(path, schema, { withSession: true })` (`features/auth/session.ts`).

After a write, call `router.refresh()` so that Server Components read the new data.

### State

- The cart, the session and the customer live in the **site server**, not in the browser.
- `useState` for local state (an open menu, a field being typed).
- A React Context only when distant components need the same state. No state library.

## 4. Style (Tailwind)

- Utility classes in the JSX.
- **Only the theme's tokens** (`src/app/globals.css`): `bg-surface`, `text-muted`, `bg-primary`,
  `text-on-primary`, `text-danger`, `min-h-target`… Never a raw value: no `bg-[#123456]`, no
  `text-[13px]`. A new color is added to the theme, in light and dark mode, with a contrast of
  at least 7:1.
- A style repeated in several places becomes a component in `ui/`. No `@apply`.
- Prettier sorts the classes.

## 5. Accessibility

Target: **WCAG 2.2 AA**, plus these AAA rules that matter for our customers:

| Rule | Value |
|---|---|
| Text contrast | ≥ 7:1 (the theme's colors already do it) |
| Base text size | 18 px, in `rem` (never `px` for text) |
| Zoom | The page works at 200 %, with no horizontal scrolling at 320 px wide |
| Clickable size | ≥ 44 × 44 px (`min-h-target min-w-target`) |
| Time limits | None; nothing moves or disappears by itself |

- **HTML first**: `<button>` to act, `<a>` / `<Link>` to go somewhere, `<label>` for every field,
  headings in order (one `<h1>` per page). Never a `<div onClick>`.
- **Keyboard**: everything works with the keyboard only, in a logical order, with a visible
  focus (the theme draws it).
- **Screen readers**: images have an `alt` (empty if decorative); icons without text have an
  `aria-label`; a message that appears uses `role="status"` (`StatusMessage`), or `role="alert"`
  for an error that blocks the customer.
- **Plain words**: short sentences, no jargon, a button says what it does ("Add to cart", not
  "OK").
- Never color alone to give information: add a text or an icon with a label.

Checked by `jsx-a11y` (strict rules, ESLint) and by axe on every page in the end-to-end tests.
The PR template lists the manual checks (keyboard only, screen reader, phone).

## 6. Forms

- A native `<form>` with a `<label>` per field and the right `type` and `autoComplete`.
- Validation with zod, the same rules as the site server.
- An error is shown **under its field**, in words, linked with `aria-describedby`, and announced
  (`role="alert"`). The field keeps what the customer typed.

## 7. Recommendations

- Always marked **"Suggestion"**, with its reason when the recommendation service gives one.
- A **"Not interested"** button, reachable with the keyboard, on every suggestion.
- **Nothing is added to the cart without an action from the customer.**
- No animation, no countdown, no "only 2 left!" pressure.
- An empty list shows **nothing** (no empty box). The store works the same without the
  recommendation service.

## 8. Loading, errors and empty lists

Every block that reads data has the three states, announced to screen readers:

| State | How |
|---|---|
| Loading | `<Suspense fallback={<StatusMessage>Loading…</StatusMessage>}>`, or `loading.tsx` for a page |
| Error | A plain message and a "Try again" button (`error.tsx` for a page) |
| Empty | A sentence that says so and what to do ("Your cart is empty. Browse the products.") |

## 9. Naming and exports

| What | Rule | Example |
|---|---|---|
| Files | kebab-case | `product-card.tsx` |
| Components | PascalCase, a noun | `ProductCard` |
| Functions, variables | camelCase, a verb for functions | `formatPrice` |
| Booleans | `is` / `has` | `isInCart` |
| Props type | `<Component>Props` | `ProductCardProps` |
| Constants | UPPER_SNAKE_CASE | `MAX_QUANTITY` |

- **Named exports only**. Only Next.js files (`page`, `layout`, `loading`, `error`, `not-found`…)
  and tool configs use `export default`.
- English everywhere: code and texts shown to the customer.

## 10. TypeScript and async code

- No `any`: use `unknown`, then a zod schema.
- Types of data from the site server come from the zod schema (`z.infer`).
- **`async` / `await` only, never `.then()`** (refused by ESLint).

## 11. Tests

| Kind | Tool | Where | For |
|---|---|---|---|
| Unit | Vitest + Testing Library | `*.test.ts(x)` next to the code | `ui/` components, client components, logic |
| End-to-end | Playwright + axe | `e2e/*.spec.ts` | Every page and journey, on desktop and phone (portrait, landscape) |

- Find elements **as a customer would**: `getByRole('button', { name: 'Add to cart' })`, not by
  CSS class or test id.
- Every page has an axe check (`e2e/home.spec.ts`).
- The test name says the behavior; inside a test: Arrange, Act, Assert, separated by blank lines.
- Async Server Components cannot be rendered by Vitest: test them with Playwright.

## 12. Formatting

Prettier, with the same settings as the backend (single quotes, 100 characters per line), plus
Tailwind class sorting. Run `npm run format` before committing; the CI runs
`npm run format:check`.

---

## Before opening a Pull Request

```bash
npm run format        # Prettier
npm run lint          # ESLint, with jsx-a11y
npm test              # Vitest
npm run build         # production build, also checks the types
npm run e2e           # Playwright + axe (after the build)
```
