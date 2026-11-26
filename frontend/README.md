# Flowshopper store (frontend)

Next.js (App Router, TypeScript) with Tailwind CSS. See the root [README](../README.md) for
installation, configuration and launch.

| Command | Purpose |
|---|---|
| `npm run dev` | Development server on http://localhost:3000 |
| `npm run build` | Production build (standalone output, used by the Dockerfile) |
| `npm run lint` | ESLint (Next.js rules, strict accessibility rules, no `.then()`) |
| `npm run format` | Format the code with Prettier (`npm run format:check` only checks, like the CI) |
| `npm test` | Unit tests (Vitest + Testing Library) |
| `npm run e2e` | End-to-end tests (Playwright + axe) on desktop and phone; run `npm run build` first |

The rules (folders, data, style, accessibility, tests…) are in [CODING.md](CODING.md).

`API_URL` is the site server URL used for server-side rendering (default `http://localhost:4000`).
