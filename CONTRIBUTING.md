# Contributing to Flowshopper

These rules apply to both teams (AI and Web) and to AI assistants working in this repository.
They have three goals:

- `main` always contains a version that works;
- every change is reviewed;
- the history stays readable.

To change a rule, open an issue, agree on it with both teams, and record the outcome in
`DECISIONS.md`.

---

## 1. Repository layout

| Folder | Content | Owner team |
|---|---|---|
| `frontend/` | Store ([coding rules](frontend/CODING.md)) | Web |
| `backoffice/` | Nook's back-office | Web |
| `backend/` | Site API, payment webhooks, WebSockets, event collection ([coding rules](backend/CODING.md)) | Web |
| `simulator/` | Traffic simulator | Web |
| `mocks/reco-mock/` | Mock of the recommendation API, used by the Web team | Web |
| `docs/` | Project documentation | Web |
| `AI/` | Recommendation system | AI |
| `AI/eval/` | Recommendation evaluation | AI |
| `mocks/site-mock/` | Mock of the site (events, profiles), used by the AI team | AI |
| `Data/` | Provided CSV files, **not committed** (see README.md § Installation) | Both |
| `CONTRACT.md` | Interface contract between the site and the recommendation system | Both |
| `DECISIONS.md` | Log of decisions taken by both teams | Both |

The following are **never committed** (see [`.gitignore`](.gitignore)):

- model weights (rebuilt by the training script);
- build outputs and temporary files;
- `.env` files (only `backend/.env.example` is committed);
- secrets of any kind (API keys, passwords, tokens);
- real personal data.

---

## 2. Branches

| Branch | Created from | Merged into | Lifetime | Purpose |
|---|---|---|---|---|
| `main` | — | — | Permanent | Stable version that always works |
| `dev` | `main` | `main` | Permanent | Integration branch (**default branch**) |
| `feature/*` | `dev` | `dev` | Until merged | A new feature |
| `fix/*` | `dev` | `dev` | Until merged | A bug fix |

```
main     ──●────────────────────────●──────────────
            \                      / (merge commit)
dev      ────●──────●──────●──────●────────────────
              \    / \    /
feature/*      ●──●   \  /      (rebase and merge)
fix/*                  ●
```

Rules:

- No direct push to `main` or `dev`: every change goes through a Pull Request.
- `feature/*` and `fix/*` always target `dev`.
- `main` only receives Pull Requests from `dev`. The CI fails otherwise (see §6).
- An urgent fix follows the same path: `fix/*` → `dev` → `main`.

---

## 3. Branch naming

Format: `feature/<issue>-<desc>` or `fix/<issue>-<desc>`, where `<issue>` is the issue number
and `<desc>` a short description. Use lowercase letters, digits and hyphens only.

Examples:

- `feature/42-buy-again-api`
- `feature/61-privacy-data-register`
- `fix/57-unknown-allergen-treated-as-safe`

---

## 4. Commit messages — Conventional Commits

Format:

```
<type>(<scope>): <subject>

<body>

<footer>
```

The body explains what and why (not how). The footer holds references (`Refs #42`),
`BREAKING CHANGE:` notes and the `AI-Assisted:` disclosure (see §13).

Rules:

- English, imperative mood (`add`, not `added` or `adds`).
- Lowercase subject, no final full stop.
- Header of 72 characters maximum; body lines of 100 characters maximum.
- One coherent change per commit, with its tests.
- The scope is optional, but when present it must be in the list below.
- A breaking change adds `!` after the type or scope and a `BREAKING CHANGE:` footer.

These rules are checked **locally** by husky + commitlint when you commit, and again by the CI
on every commit of a Pull Request (see §6). Never use `--no-verify`: with rebase merge, every
commit lands on `dev` as it is.

### Types

| Type | Use for |
|---|---|
| `feat` | A new feature |
| `fix` | A bug fix |
| `perf` | A performance improvement |
| `refactor` | A code change that neither fixes a bug nor adds a feature |
| `test` | Adding or fixing tests |
| `docs` | Documentation only |
| `style` | Formatting, no code change |
| `build` | Build system, dependencies, tooling |
| `ci` | CI configuration |
| `chore` | Maintenance that does not fit elsewhere |
| `revert` | Reverting a previous commit |

### Scopes

| Domain | Scopes |
|---|---|
| Web | `site`, `backoffice`, `auth`, `cart`, `search`, `payment`, `realtime`, `instrumentation`, `privacy`, `a11y`, `simulator`, `mock-reco` |
| AI | `reco`, `trending`, `buy-again`, `similar`, `for-you`, `cold-start`, `eval`, `api`, `mock-site` |
| Shared | `contract`, `decisions`, `data`, `ci`, `deps`, `docs`, `repo`, `release` |

### Examples

```
feat(buy-again): add recency features
```

```
fix(similar): never treat an empty allergen field as safe

An empty allergen field was read as "no allergen". It is now treated as
unknown, and unknown products are filtered out for users with allergies.

Closes #57
AI-Assisted: Claude Code
```

```
feat(api)!: return a reason with every recommendation

BREAKING CHANGE: the response items are now objects with "productId" and
"reason" instead of plain product ids.
```

---

## 5. Clean your branch before merging

- No `wip`, `fix typo` or `oops` commits on `dev`: clean them up before merging.
- Rebase on the latest `dev` and tidy your commits:

  ```bash
  git fetch origin
  git rebase -i origin/dev
  ```

- To fix an earlier commit, create a fixup commit, then squash it automatically:

  ```bash
  git commit --fixup <commit-sha>
  git rebase -i --autosquash origin/dev
  ```

- Then update your branch:

  ```bash
  git push --force-with-lease
  ```

  Force-pushing is allowed **only on your own `feature/*` or `fix/*` branch**, never on `main` or
  `dev`.

---

## 6. Pull Requests

- Link the issue in the description (`Closes #42`).
- Write the title as a Conventional Commit (`feat(cart): add quantity selector`).
- Fill in the template. If a checklist item does not apply, tick it and mark it "N/A".
- Add desktop and phone screenshots for any visible change.
- Open the PR as a **Draft** until it is ready for review.
- Aim for about 400 changed lines at most, **as a guideline** (excluding lock files, migrations and
  notebooks). Explain in the description if a PR is larger.

### Continuous integration

The **CI** workflow ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs on every Pull
Request to `dev` and `main`, and again on every push to it:

| Job | Checks |
|---|---|
| Commits, title, target branch and migrations | Every commit message and the PR title follow Conventional Commits (same commitlint rules as the hook); a PR to `main` comes from `dev`; a merged migration is never changed, and new migrations come last ([`backend/CODING.md` § Migrations](backend/CODING.md)) |
| Backend | `schema.prisma` matches the migrations, Prettier, ESLint (including the rules of [`backend/CODING.md`](backend/CODING.md)), TypeScript, build, unit and integration tests on PostgreSQL, coverage ≥ 60 % |
| Frontend | ESLint, build (which also checks the types) |
| AI | The dependencies match `AI/uv.lock`, `AI/requirements.txt` is its up-to-date export, pytest tests of the recommendation API |
| Docker images | `docker-compose.yml` is valid and the `migrate`, `server`, `site` and `reco` images build |

**A Pull Request is never merged while the CI is red.** GitHub does not block the merge button on
this repository, so the reviewer checks it. Fix the cause in a new commit (or a fixup commit) rather
than ignoring a check. The same checks run locally: see README.md § Tests.

---

## 7. Code review

- **Every** PR needs at least **1 approval from a reviewer who is not its author**, preferably from
  the team that owns the files. There is no exception: not for small changes, not for repository
  setup, not for admins. Never merge a PR that only its author has looked at.
- A contract PR or a `dev` → `main` PR needs at least one approval from **each** team.
- All conversations must be resolved before merging.
- Target: a first review within 24 hours on working days.

The reviewer checks that:

- the CI is green;
- code follows [`backend/CODING.md`](backend/CODING.md) or [`frontend/CODING.md`](frontend/CODING.md);
- there is no inference about health or abilities;
- the allergen filter is respected (an unknown allergen field is never safe);
- no event is collected without the matching consent;
- the change works with the keyboard only and has labels for screen readers;
- the site still works without the recommendation service;
- the documentation is true.

The **author** merges the PR once it is approved by someone else.

---

## 8. Merge strategy

| PR | Method | Why |
|---|---|---|
| `feature/*`, `fix/*` → `dev` | Rebase and merge | Linear history; every clean commit stays readable |
| `dev` → `main` | Merge commit | Marks each delivery of `dev` into `main` |

- Squash merging is disabled.
- Branches are **kept** after merge: never delete a merged `feature/*` or `fix/*` branch, on
  GitHub or with `git push --delete`. Your local copy can be removed with `git branch -d`.
- If `dev` breaks after a merge, revert the faulty commit immediately (`git revert`), then fix it
  in a new `fix/*` branch.

---

## 9. Changing the interface contract

1. Open an issue with the **Contract change** template.
2. Open a PR titled `docs(contract): ...` that contains:
   - `CONTRACT.md`, with its **Version** and **Changelog** sections updated;
   - a new entry at the top of `DECISIONS.md` with: Date and title, Context, Positions,
     Decision, Impact, Contract change.
3. The PR is approved by at least one person from each team.
4. Once merged, the mocks are updated (`mocks/reco-mock/` by the Web team, `mocks/site-mock/` by
   the AI team).

The contract version follows SemVer:

- **MAJOR**: incompatible change;
- **MINOR**: backward-compatible addition;
- **PATCH**: clarification, no change in behavior.

---

## 10. Issues

- All work starts with an issue created from a template (**Feature**, **Bug** or
  **Contract change**), with an assignee.
- A question that both teams must settle always ends with an entry in `DECISIONS.md`.

---

## 11. Definition of Done

- [ ] The CI is green, and the PR is approved and merged into `dev`.
- [ ] Tests: unit tests, end-to-end tests if a user journey changes, allergen and cold-start cases
      on the AI side.
- [ ] Coverage is ≥ 60 %.
- [ ] It works with the keyboard only and with a screen reader.
- [ ] The site works without the AI.
- [ ] Consents are respected and there is no health inference.
- [ ] The documentation is true.
- [ ] No secret, no real data, no hard-coded configuration.
- [ ] `CONTRACT.md` and `DECISIONS.md` are up to date if an interface changes.

---

## 12. Local setup

Requirements: Git ≥ 2.40 and Node ≥ 20. Node is needed at the root **even for the AI team**,
because it runs the commit hook.

```bash
git clone git@github.com:Lophi974/Miror_flowshoper.git
cd Miror_flowshoper
npm install   # installs husky and commitlint, and activates the commit hook

git config pull.rebase true
git config rebase.autoStash true
git config rebase.autosquash true
git config push.autoSetupRemote true
```

Check that the hook works:

```bash
git commit --allow-empty -m "bad message"              # must be rejected
git commit --allow-empty -m "chore(repo): test hook"   # must pass
git reset HEAD~1                                       # undo the test commit
```

---

## 13. Disclosing AI usage

When an AI assistant helped write a commit, add this footer:

```
AI-Assisted: <tool>
```

To list these commits, for example to prepare the declaration for the final presentation:

```bash
git log --grep "AI-Assisted"
```

---

## 14. Repository settings

These settings are applied **by hand** by a repository admin.

**General**

- Default branch: `dev`.
- Pull Requests: allow merge commits and rebase merging; disable squash merging.
- Leave "Automatically delete head branches" **disabled**: merged branches are kept.

**Rules** (ruleset or branch protection on `main` and `dev`)

- Require a Pull Request before merging, with 1 approval. The author's own approval does not
  count, and nobody is allowed to bypass this rule (admins included).
- Dismiss stale approvals when new commits are pushed.
- Require conversation resolution before merging.
- Require the status checks to pass (#29): "Commits, title, target branch and migrations",
  "Backend (format, lint, types, build, tests)", "Frontend (format, lint, tests, build, e2e)",
  "AI (dependencies, tests)" and "Docker images". Each test job fails under 60 % of coverage:
  `npm run coverage` in `backend/` and `frontend/` (the logic, `*.ts`, for the store: its pages are
  covered by the end-to-end tests), `uv run pytest --cov` in `AI/`.
- Block force pushes and deletion.

Rulesets on a private repository require GitHub Team or Enterprise. Without them, these rules
still apply and rely on the reviewers.
