<!--
Title: use the Conventional Commits format, e.g. feat(cart): add quantity selector
Open the PR as a Draft until it is ready for review.
-->

## What and why

Closes #

## Type of PR

- [ ] Feature / fix → `dev`
- [ ] `dev` → `main`
- [ ] Contract change

## How to test

<!-- Steps to check the change. Use fictitious accounts only. -->

## Screenshots

<!-- Write "N/A" if nothing is visible. -->

| Desktop | Phone |
|---|---|
|  |  |

## Checklist

<!-- If an item does not apply, tick it and mark it "N/A". -->

### Code and tests

- [ ] The branch is rebased on `dev` and its history is clean
- [ ] Commits follow Conventional Commits
- [ ] Tests are added and pass
- [ ] Coverage is ≥ 60 %
- [ ] About 400 changed lines at most (otherwise, explain why)
- [ ] The CI is green before merging (never merge a red CI)
- [ ] Code follows `backend/CODING.md` or `frontend/CODING.md`

### Subject rules

- [ ] Only declared data is used, with no health inference
- [ ] The allergen filter is respected (an unknown or empty allergen field is never safe)
- [ ] No event is collected without consent
- [ ] The site works without the recommendation service
- [ ] Nothing is added to the cart without an action from the customer

### Accessibility

- [ ] Works with the keyboard only, in a logical order, with a visible focus
- [ ] Checked with a screen reader (NVDA, VoiceOver or TalkBack): labels, headings, messages
- [ ] Checked on desktop and phone, in portrait and landscape
- [ ] Works at 200 % zoom, with no horizontal scrolling
- [ ] New pages have an axe check in `e2e/`

### Database schema

<!-- Only if prisma/schema.prisma changes. Otherwise tick and mark "N/A". -->

- [ ] One migration, with a clear name; no merged migration is changed
- [ ] The seed still works; tried from an empty database (`docker compose down -v`)
- [ ] `docs/ARCHITECTURE.md` § Data model is up to date
- [ ] A removal or a rename is done in two PRs (`backend/CODING.md` § Migrations)

### Configuration and data

- [ ] No secret, no real data, no model weights
- [ ] No hard-coded configuration
- [ ] `backend/.env.example` is up to date

### Documentation and contract

- [ ] The documentation is true
- [ ] Contract PR: `CONTRACT.md` Version and Changelog updated
- [ ] Contract PR: entry added to `DECISIONS.md`
- [ ] Contract PR: mocks updated or planned
- [ ] Contract PR or `dev` → `main`: approved by at least one person from **each** team
