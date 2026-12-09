@AGENTS.md

# Store front: the interactive island

Read [CODING.md](CODING.md) first: its rules apply everywhere. The full design of the island home
page is in [docs/island/SPEC.md](docs/island/SPEC.md) (French, written before the decisions
below); the validated mockups are `docs/island/mockups/*.dc.html` (design-editor files, they do
not open in a browser, but their inline styles and `<script type="text/x-dc">` give exact
values). The decisions that adapt the SPEC to CODING.md are in `../DECISIONS.md` ("Island home
page").

## Summary of the SPEC

- **Concept**: the home page is an illustrated island, one image per screen shape:
  `public/images/ile-desktop.png` 1376×768, `ile-mobile.png` 768×1376 (phone) and `ile-pliant.png`
  928×1152 (open foldable phone, tablet in portrait). Each house is a section of the store. Click a
  house: the camera zooms on its door, the door lights up, the camera goes in, the living room
  appears with the products in front. The market (a stall) and the campfire (on the beach, at
  sunset) are open-air places: no door, no glow, no interior, their own scenery.
- **Places** (`src/features/island/places.ts`): `new-arrivals`, `category-1`, `market` (stall),
  `category-2`, `category-3` (campfire), `our-story` (text only, no products). Hotspots, doors,
  glows and labels are in **% of each image** (`desktop`, `phone`, `foldable`).
- **Island framing**: one box at the image ratio that covers the viewport (`width = max(100vw,
  100dvh × ratio)`, `height = width / ratio`, centred). The image is the one whose ratio is the
  closest to the screen's (`pickVariant()`): phone up to a width/height ratio of 0.6705, foldable up
  to 1.2014, desktop above. The CSS makes the same choice with `max-aspect-ratio` queries
  (`camera.ts`, Tailwind variants `phone:` = phone interface on phone and foldable, `phone-image:` =
  phone only), so the image changes live when a phone is folded or unfolded.
- **Camera**: `translate() scale()` with origin 0 0 on that box, aiming the place's `door` at the
  screen centre. Houses: scale 5 in 1100 ms `cubic-bezier(.65,0,.35,1)` → door glow 700 ms at 1150
  ms → scale 18 in 700 ms `ease-in` with a warm veil `#FFE7A8` (600 ms) at 1900 ms → interior fades
  in (scale 1.04 → 1) at 2600 ms. Market: scale 3 → 5 with a light veil `#F4F8F2`, stall at 1700 ms.
  Campfire: like the market, with an orange veil `#FFC98A`. Phone and foldable scales: 4.5 → 15
  (houses), 2.4 → 3.6 (market, campfire). Exit: cancel, back to scale 1 with the same curve. Reduced
  motion: no zoom, 200 ms fade.
- **URL**: `/` is the island, `/place/<slug>` is a place. Back leaves the place; a direct link opens
  it without animation.
- **Interiors**: `SalonScene` (wall/accent colours of the place), `StandScene` (market) or
  `CampfireScene` (animated flames, still with reduced motion), full screen. Products (a change
  from the SPEC, DECISIONS.md "Island home page" point 7): in every place they take the whole
  screen, centred, in a clear glass (`island-glass-clear`), with a header, sticky category tabs
  and a grid of 2 to 4 columns (container queries); text always sits on an opaque surface. Phone
  and foldable: scene behind (cropped viewBox, wider on the foldable), glass sheet in front from
  200 px to 10 px from the bottom, slides up 60 px in 550 ms; glass "← Island" and "Cart · N"
  buttons on top.
- **Style**: smooth, mature, bright; never thick outlines, hard shadows or childish patterns. Outfit
  (titles, buttons, labels) and Inter (text). Frosted glass for bars, labels and panels. Every
  colour is a theme token in `src/app/globals.css` (`island-*`).
- **Catalog** (#105): each place lists catalog categories (`categoryIds` in `places.ts`, chosen
  by theme: fruits and vegetables at the market, snacks and drinks by the fire). The page
  `/place/<slug>` reads them on the server (`features/catalog/place-products.tsx`, 12 per page,
  `?section=<categoryId>&page=<n>`) and the island shows them in the place's panel. Each product
  has its page `/product/<id>`. Prices are hundredths of a bell (`lib/format.ts`). An `UNKNOWN`
  allergen status is "Allergens not known", never "no allergens".
- **End-to-end tests** read a stand-in for the site server (`e2e/mock-api/server.mjs`, started by
  `playwright.config.ts`): the CI has no backend. Add the data a new test needs there.
- **Account** (#106): `/login` and `/signup` (`features/auth/`, SPEC § 8 bis: their own playful
  style, `account-*` tokens, adapted in DECISIONS.md "Login and sign-up pages"), sent from the
  browser to the site server, which sets the session cookie `fs_store`. `readAccount()` reads
  `/auth/me` on the server with that cookie, without renewing the session (`X-Session-Renewal:
  skip`); the round menu shows "Log in", or the email, "Your account", "Your preferences" (#32)
  and "Log out" (`AccountStatus`), and for a villager the browser renews the session itself
  (`SessionRenewal`, `POST /auth/renew`, #117). The browser's address of the site server, `NEXT_PUBLIC_API_URL`, is
  written into the build: the e2e tests need `npm run build:e2e`.
- **Profile** (SPEC § 8 ter, DECISIONS.md "Profile page"): `/account` (`features/profile/`)
  shows only what `GET /me/data` gives (email, arrival, orders, preferences), in the login's
  style; its tabs are links (`?tab=`). The preferences are changed on `/account/preferences`.
- **Cart** (#107, DECISIONS.md "Cart"): a logged-in villager's cart is the site server's, read
  on the server by every layout (`CartStatus`) and changed from the browser; a visitor's cart
  stays in `localStorage` and is added to the villager's cart at login
  (`src/features/cart/cart-store.ts`). Every bar has the counter, a link to `/cart` (island
  look, island blurred behind). Payment is out of scope (#33).
- **Round menu** (DECISIONS.md "Round menu"): no bar across the top; the store name on the
  left, the round cart and the round menu (`features/island/site-menu.tsx`: search, places,
  account) on the right, on every page. `/cart`, `/search` and `/product/<id>` share the island's
  look (`IslandPageShell`).
- **Search** (#108, DECISIONS.md "Search"): the field is in the round menu
  (`features/search/`). `/search` keeps the words,
  filters, sort and page in the URL (`search-params.ts`), reads `GET /products` with the session
  (the AI may reorder), and applies the filters with "Show results" only.
- **Suggestions** (#39, DECISIONS.md "Suggestions in the store"): `features/recommendations/`
  reads `GET /recommendations/<type>` on the server with the session (`readRecoList`, null when
  there is nothing worth showing). `/for-you` shows the lists, the island the "Don't forget…"
  card, the product page "You might also like…" or "Replace with…". Reactions go in batches to
  `POST /recommendations/reactions`; "Add" passes the list as `addedFrom`.
- **Never**: redraw the island in code, add characters, invent texts, prices or names. Keep the
  placeholders `[STORE NAME]`, the place names (`Category 1`…) and `[...]`; prices come from the
  catalog.
