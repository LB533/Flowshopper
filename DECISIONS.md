# Decisions

Decisions taken by both teams (AI and Web), newest first. Every question that both teams must
settle ends with an entry here. See [CONTRIBUTING.md](CONTRIBUTING.md).

Each entry has: Date and title, Context, Positions, Decision, Impact, Contract change.

---

## 2026-11-23 — Mandatory independent review and keeping merged branches

**Context.** The first Pull Requests (#1 to #3, repository setup) were merged by their author
without any review. CONTRIBUTING.md also asked to delete branches after merge.

**Positions.**

- Proposed by the repository admin.
- AI team: TODO: confirm in the review of this PR.
- Web team: TODO: confirm in the review of this PR.

**Decision.**

1. Every Pull Request needs at least one approval from a reviewer who is not its author, with no
   exception (including repository setup and admins).
2. Merged branches are kept: they are no longer deleted after merge, neither automatically nor by
   hand.

**Impact.** CONTRIBUTING.md §7 (Code review), §8 (Merge strategy) and §14 (Repository settings)
are updated. The "Automatically delete head branches" setting stays disabled on GitHub.

**Contract change.** None.
