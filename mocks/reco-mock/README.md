# Recommendation API mock

The mock of the recommendation API (CONTRACT.md § 8), owned by the Web team: the same routes and
answers as the AI's service, from fixed rules on the provided CSV files, and modes to test the
site's fallback (`RECO_MOCK_MODE`: `ok`, `slow`, `down`, `error`).

How to start and test it: README.md § Launch and § Tests at the root. Why it is built this way:
DECISIONS.md "The recommendation API mock".

| File                            | Does                                                               |
| ------------------------------- | ------------------------------------------------------------------ |
| `src/server.ts`                 | The HTTP routes, the key, the modes                                |
| `src/contract.ts`               | The shapes of CONTRACT.md (zod), for the requests and the answers  |
| `src/answers.ts`                | The answer of each recommendation type (§ 3)                       |
| `src/events.ts`, `src/state.ts` | The events and the erasure (§ 4.5, § 5)                            |
| `src/data.ts`                   | Reads the CSV files, with the same category ids as the site's seed |
| `test/`                         | Tests on a small catalog of their own (`test/data/`)               |
