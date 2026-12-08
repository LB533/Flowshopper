# Accessibility

The store aims at WCAG 2.2 AA, with the AAA contrast (7:1) for text; the rules for the code are in
[frontend/CODING.md](../frontend/CODING.md). TODO (#56): the audit, the screen reader and keyboard
checks, the known limits.

## Declared needs (#32, #48)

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
