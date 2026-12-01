# Provided data

Summary of the three provided CSV files, and how the site imports them (`backend/src/seed/`).
Figures come from `AI/notebooks/01_data_exploration.ipynb` (#20); run it to check them.
The files are not in Git: put them in `Data/` (README.md § Installation).

| File | Rows | Content |
|---|---|---|
| `flowshopper_catalog.csv` | 896 | Products, one per row |
| `flowshopper_orders.csv` | 421,220 | Purchase history, one row per product of an order |
| `flowshopper_users.csv` | 1,000 | Villagers and what they declared |

Lists inside a cell are separated by `|` (`eggs|gluten|milk`). An empty cell means "not given".

## Identifiers

Shared between the site and the AI (CONTRACT.md): never renumber them.

| Identifier | Format | Count | Database |
|---|---|---|---|
| Product | `FS-0001` (`FS-\d{4}`) | 896, unique | `Product.id` |
| Villager | `V-0001` (`V-\d{4}`) | 1,000, unique | `Villager.id` (`origin = HISTORY`) |
| Order | `O-000001` (`O-\d{6}`) | 24,835 | `Order.id` (`source = HISTORY`) |

Every order line points to a known product and a known villager, and every villager has at least
one order. Villagers who sign up on the site get a generated id (`V-<uuid>`, `origin = SIGNUP`).

## Catalog: `flowshopper_catalog.csv`

| Column | Example | Empty | Database | Notes |
|---|---|---|---|---|
| `id` | `FS-0001` | 0 | `Product.id` | |
| `name` | `… Brioche loaf 400 g` | 0 | `name` | Always ends with the size (see § Formats) |
| `brand` | `Coral Bay Gourmet` | 0 | `brand` | |
| `category` | `Food` | 0 | `Category` (parent) | 6 values; id = slug (`food`) |
| `subcategory` | `Bakery` | 0 | `Category` (child), `Product.categoryId` | 16 values; id = `food-bakery`. Same name as its category (`Baby` / `Baby`): the product belongs to the category |
| `description` | text | 0 | `description` | |
| `size`, `unit` | `400`, `g` | 0 | `quantity`, `unit` | `g` → `KG` (÷ 1,000), `ml` → `L` (÷ 1,000), `piece` → `PIECE` |
| `price_bells` | `451` | 0 | `priceCents` (× 100) | Always positive |
| `unit_price_bells`, `unit_price_basis` | `1127.5`, `per kg` | 0 | `unitPriceCents` | Always equals price / size, rounded to 1 decimal: the seed recomputes it and sets aside a product that disagrees (none today) |
| `labels` | `vegetarian\|organic` | 199 | `labels` | 8 values: `gluten_free`, `vegan`, `organic`, `vegetarian`, `ecolabel`, `fragrance_free`, `lactose_free`, `sugar_free` |
| `allergens` | `eggs\|gluten\|milk` | **603** | `allergens`, `allergenStatus` | **Empty = `UNKNOWN`**, see § Allergens |
| `stock` | `102` | 0 | `Stock.quantity` | Imported once: a new seed never resets live stock |
| `energy_kcal` … `fiber_g` (7 columns) | `316` | 250 | `nutrition` (JSON, per 100 g/ml) | Empty for every non-food product |
| `nutriscore` | `C` | 317 | `nutriScore` | `A` to `E`; empty → `null` |

## Orders: `flowshopper_orders.csv`

| Column | Example | Database | Notes |
|---|---|---|---|
| `order_id` | `O-000001` | `Order.id` | One order = several rows |
| `user_id` | `V-0003` | `Order.villagerId` | |
| `order_number` | `1` | not imported | Rank of the order for the villager |
| `order_date` | `2025-11-01` | `createdAt`, `confirmedAt` | Day only, from 2025-11-01 to 2026-10-31 |
| `product_id` | `FS-0081` | `OrderItem.productId` | Never twice in the same order |
| `quantity` | `1` | `OrderItem.quantity` | Positive integer |

- 24.8 orders per villager on average (1 to 53); 17 products per order (1 to 51).
- **The history has no price paid**: imported orders use today's catalog prices
  (`unitPriceCents`, `totalCents`), with no payment and no stock movement.
- An order can hold 51 products, one more than the cart's limit (50): "redo my usual cart" puts
  back 50 and says the last one was left out (`CART_FULL`).

## Villagers: `flowshopper_users.csv`

| Column | Example | Declared by | Database |
|---|---|---|---|
| `user_id` | `V-0001` | | `Villager.id` |
| `declared_diets` | `vegetarian\|gluten_free` | 104 villagers | `VillagerPreference.diets` |
| `declared_allergens` | `nuts\|milk` | 137 villagers | `VillagerPreference.allergens` |
| `favorite_categories` | `Dairy & Eggs` | 596 villagers | `VillagerPreference.favoriteCategoryIds` |

- Diets: `vegetarian`, `vegan`, `gluten_free`. The 9 declared allergens all exist in the catalog.
- Favorite categories are **subcategory names**, all known; the seed turns them into category ids
  (`Dairy & Eggs` → `food-dairy-eggs`).
- Only what is declared is stored: nothing is inferred from the purchase history.

## Allergens

The main risk of the data.

- 603 of 896 products (67 %) have an empty allergen field. The catalog does not say "no allergen",
  it says nothing: these products are `UNKNOWN` and are **never** shown as safe to a villager who
  declared an allergen (CONTRACT.md § 3, the store's `withoutAllergens` filter).
- 353 of them are food or drinks; the 250 others are household, personal care, pet and baby
  products.
- 13 allergens exist: `milk` 125, `gluten` 120, `eggs` 51, `nuts` 28, `soy` 23, `fish` 20,
  `celery` 16, `mustard` 8, `sulphites` 8, `peanuts` 5, `sesame` 4, `crustaceans` 4,
  `molluscs` 2.
- 137 villagers (14 %) declared at least one allergen.

## Formats

129 products are sold in two sizes (258 catalog lines), for example rice 1 kg and 2 kg. The name
always ends with its size (`400 g`, `1 kg`, `500 ml`, `1 piece`, `pack of 3`): without it, the
base name groups the formats of a product. Useful for "similar" and "replace", and to compare unit
prices.

## Open points

- 67 food products have nutrition values but no Nutri-Score: it could be computed (AI team's
  call).
- `order_number` is not imported; the order of a villager's purchases comes from `order_date`.
