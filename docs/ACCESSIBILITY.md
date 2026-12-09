# Accessibility

What the store does for accessibility, how it is checked, and what is not done yet. The rules for
the code are in [frontend/CODING.md](../frontend/CODING.md) § 5.

## 1. Reference: WCAG 2.2 AA and target profiles

The store aims at **WCAG 2.2 AA**, with some AAA rules that matter for its customers
(CODING.md § 5): text contrast of at least 7:1, an 18 px base text in `rem`, no horizontal
scrolling at 320 px wide, clickable areas of at least 44 × 44 px, and no time limit.

The profiles the store is designed and tested for:

| Profile | What helps | Where |
|---|---|---|
| Sees poorly | Contrast 7:1, zoom and enlarged text without loss; on request, text 25 % larger and the stronger contrast | Theme tokens, `data-text`, `data-contrast` |
| Has trouble pressing | Targets of 44 px; on request, 60 px | `min-h-target`, `data-targets` |
| Gets tired or lost with too much at once | On request, 3 suggestions instead of 6, one question per screen | `suggestionLimit`, `stepByStep` |
| Uses only the keyboard | Logical order, visible focus, skip link | `:focus-visible` in `globals.css`, root layout |
| Uses a screen reader | Landmarks, ordered headings, labels, announced messages | HTML first, `role="status"` / `role="alert"` |
| Is sensitive to motion | No camera zoom, no animation | `prefers-reduced-motion` |

## 2. Conventions applied: the table of the audit

The audit of #51, on the store (the back-office: § 5). "Checked by" names
the end-to-end test that fails when the convention is broken; every test runs on the four screen
shapes of `playwright.config.ts` (desktop, phone portrait, phone landscape, open foldable).

| Convention (WCAG) | Where | Checked by | Status |
|---|---|---|---|
| No axe violation, A, AA and AAA contrast (all) | Every page | axe in each page's spec (`island`, `catalog`, `search`, `cart`, `auth`, `preferences`, `profile`, `status`) | Pass |
| Same, with the stronger contrast | Product, market, cart, search | `display.spec.ts` | Pass |
| Skip link to the main content (2.4.1) | Every page, root layout | `accessibility.spec.ts` | Pass |
| One `main`, one `h1`, no skipped heading level (1.3.1, 2.4.6) | Every page | `accessibility.spec.ts` | Pass |
| Visible keyboard focus (2.4.7) | Every page: the first 12 stops of Tab | `accessibility.spec.ts` | Pass |
| No horizontal scrolling at 320 px and 640 px: zoom 400 % and 200 % (1.4.10) | Every page | `accessibility.spec.ts` | Pass |
| Focus kept when the element used disappears (2.4.3) | Catalog pages, search pages | `catalog.spec.ts`, `search.spec.ts` | Pass |
| Focus moved to what changed, and announced | Onboarding steps, logout, form errors | `preferences.spec.ts`, `auth.spec.ts` | Pass |
| Form labels, errors under the field and announced (3.3.1, 3.3.2) | Login, sign-up, preferences | `auth.spec.ts`, `preferences.spec.ts`, jsx-a11y | Pass |
| Reduced motion (2.3.3) | Island: no camera zoom, interiors in 200 ms | `island.spec.ts` | Pass |
| Targets of 44 px, 60 px on request (2.5.8) | Buttons and links | `display.spec.ts` (measured) | Pass |
| No time limit (2.2.1) | Session renewed by the browser (#117), nothing disappears by itself | `auth.spec.ts` | Pass |

The pages: `/`, `/place/<slug>`, `/product/<id>`, `/search`, `/cart`, `/login`, `/signup`,
`/status`, and for a villager `/welcome`, `/account` and `/account/preferences`.

### Declared needs (#32, #48)

The store **asks** what would help; it never deduces a need from a behaviour. The villager answers
at the end of the onboarding (`/welcome`) and can change it at any time in their profile
(`/account/preferences`).

| What the villager ticks | Saved as | What changes |
|---|---|---|
| I can't see well | `largeText`, `highContrast` | Text 25 % larger everywhere (22.5 px base instead of 18 px); no grey text, no see-through surface |
| I have trouble pressing the buttons | `largeTargets` | Every button and link at least 60 px high instead of 49.5 px (44 px minimum) |
| Fewer products at a time | `suggestionLimit` 3 instead of 6 | Each suggestion list shows 3 products |
| One question per screen | `stepByStep` | The forms ask one thing at a time, with Back and Next |

- The needs are display preferences: they stay in the store and are **never sent to the AI**
  (CONTRACT.md § 2). Only the allergens, diets and favourite aisles are.
- They are applied by `DisplayPreferences` (root layout): `data-text`, `data-contrast` and
  `data-targets` on `<html>`, read by `src/app/globals.css`. Everything is sized in rem, so the
  browser's own text size and zoom still apply on top.
- A suggestion list asks the site server without `limit`: the site server uses the villager's
  `suggestionLimit` (6 for a visitor).
- A visitor gets the default display; so does a villager when the site server does not answer.

## 3. Screen reader tests

**Not done yet.** These checks need a person and a real device (#52): NVDA with Firefox, or
VoiceOver with Safari, on the login, the search, the suggestions, the cart and the payment.
Each result will be written here with its date, the person, the device, the browser and the
screen reader.

| Date | Person | Device and browser | Screen reader | Journey | Result |
|---|---|---|---|---|---|
| | | | | | Not done yet (#52) |

## 4. Automated checks

- **ESLint with `jsx-a11y`** (strict rules), on every file of the store: `npm run lint`.
- **axe** (`@axe-core/playwright`) in the end-to-end tests, with the tags `wcag2a`, `wcag2aa`,
  `wcag21a`, `wcag21aa`, `wcag22aa` and `wcag2aaa` (the AAA contrast). A test fails on any
  violation.
- **`e2e/accessibility.spec.ts`**: the skip link, the landmarks and headings, the visible focus
  and the reflow, on every page (§ 2).
- They run in the CI on every pull request to `dev` (job "Frontend", `npm run e2e`), against the
  stand-in of the site server (`e2e/mock-api/server.mjs`), on the four screen shapes. A failure
  turns the pull request red.
- **Lighthouse** accessibility score: 100 on the measured pages, mobile and desktop
  ([ARCHITECTURE.md](ARCHITECTURE.md) § Performance).

Run them locally: `cd frontend && npm run build:e2e && npm run e2e`.

## 5. Back-office

The back-office is in the store, under `/backoffice` (`frontend/src/features/backoffice/`):

- each chart is for the eye only (`aria-hidden`) and writes its values next to its bars; the
  same values are in the table under it (`<table>`, `<caption>`, `<th scope>`), from the same
  result;
- the menu of the views is a `nav` with `aria-current`; the forms (login, period, search) have
  visible labels and announce their errors (`role="alert"`);
- the same automated checks as the store (§ 4): `e2e/backoffice.spec.ts` runs axe on every view,
  on the four screen shapes.

- live updates (#44) on Sales and Stock: a paid order or a stock change reads the view again
  and is announced politely (`role="status"`, `aria-live="polite"`), never moving the focus; the
  view says whether live updates are on.

## 6. Known limits

| Limit | Who is concerned | Next step |
|---|---|---|
| No screen reader test yet | Screen reader users | #52 |
| No check on a real phone yet | Everyone on a phone | #52 |
| The display needs apply once logged in: a visitor gets the default display (the browser's zoom and text size still work) | Visitors who see poorly or press with difficulty | — |
