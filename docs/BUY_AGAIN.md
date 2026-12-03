# Buy it again ("N'oubliez pas…")

How the AI chooses the few products a villager is reminded of: a classifier that predicts whether a
product already bought will be in the villager's **next** order, a confidence threshold to stay
silent, and rules applied after the model. Everything below is true today; what is not built yet is
marked **Not built yet**.

Code: study [`AI/notebooks/02_buy_again.ipynb`](../AI/notebooks/02_buy_again.ipynb), training
[`AI/reco/buy_again/`](../AI/reco/buy_again/), API [`AI/app/`](../AI/app/) · Data:
[`AI/eval/DATA.md`](../AI/eval/DATA.md) · Contract: [`CONTRACT.md`](../CONTRACT.md) § 3,
type `BUY_AGAIN`.

## Status

- Built: dataset, features, baseline and three models, calibration, threshold, business rules,
  reasons, final evaluation on the held-out month, in the notebook (its checks are `assert` cells:
  it stops if one fails).
- Built: the training command, which refits the chosen model and writes the files the API serves,
  and the route `POST /v1/recommendations/buy-again` (§ API), with pytest tests.
- **Not built yet**: taking the site's new orders and stock changes into account (§ Limits).

## Run it

From `AI/` ([`AI/README.md`](../AI/README.md)), with the CSV files in `Data/`:

```bash
uv sync --group notebooks --group train
uv run --group notebooks jupyter nbconvert --to notebook --execute --inplace notebooks/02_buy_again.ipynb  # the study
uv run --group train python -m reco.buy_again.train   # the files the API serves, in AI/models/buy_again/
uv run pytest                                          # the API's tests
```

The study takes about 3 minutes on a 12-core machine, the training about 20 seconds. The training
command uses the same code path as the notebook, moved to `AI/reco/buy_again/`, and gives the same
model: threshold 0.66, 445 trees, validation PR-AUC 0.806. Seeds are fixed (`SEED = 42`); scikit-learn 1.9.1 and
LightGBM 4.7.0 are pinned in `uv.lock`. Training times below vary from one machine to another; the
metrics do not.

## The problem

For a pair (villager, product the villager already bought), predict whether the product is in the
villager's next order. The predicted probability is used twice: to **rank** the products (k = 3 to
5 shown) and to **stay silent** below a threshold. Showing nothing is better than showing a wrong
suggestion.

- **Target order**: every order n ≥ 2 of a villager.
- **Candidates**: every product the villager bought in orders 1..n-1.
- **Label**: 1 if the product is in order n.
- 1,027,318 candidate rows; 28 to 30 % are positive, so the classes are only mildly unbalanced.
  Accuracy is never used.
- 86 % of the lines of orders 2 and later are re-purchases: the history is a strong signal, and the
  baseline is hard to beat.

## Evaluation protocol (shared by the 5 features)

The project gave no protocol text, so this one was written for Buy it again and is meant to be the
same for every feature. Split by **date**, never at random by row:

| Set | Target orders | History allowed | Villagers | Use |
|---|---|---|---|---|
| Train | every order n ≥ 2 before 2026-09-01 (19,169) | orders 1..n-1 | 930 | fitting (before 2026-08-01) and calibration (August) |
| Validation | first order of each villager in September 2026 | before 2026-09-01 | 880 | model, calibration and threshold choice |
| Test (held-out) | first order of each villager in October 2026 | before 2026-10-01 | 896 | final figures, **used once** |

- One target order per villager in validation and test: every villager weighs the same.
- Relevant items: **every product of the target order**, new ones included (the same truth for every
  feature). Buy it again can only find re-purchases: its recall is capped at about 90 % of each
  order.
- Metrics: Precision@k, Recall@k, NDCG@k (binary relevance), k ∈ {3, 5}, averaged over villagers.
  An empty list counts 0; **coverage** (share of villagers who get at least one suggestion) and
  **item precision** (share of the suggestions shown that are bought) are reported next to them.
- Villagers with no order before the cut-off (22 in September, 30 in October) are cold start and
  are not evaluated here.
- Differences between two methods get a 95 % interval: paired bootstrap over villagers, 2,000
  draws.

The protocol lives in the notebook (`ranking_metrics`, `summarize`). It should move to a shared
module when a second feature uses it.

## No leak

- Features of a target order n use the villager's orders 1..n-1 only, and the global product
  figures use every villager's orders **strictly before** the target date (daily cumulative counts).
  The date of order n is never used: durations in days stop at order n-1.
- The checks in the notebook:
  1. for every row, the last order of the history is strictly before the target order (number and
     date);
  2. for 500 random target orders, the candidates and labels are recomputed from the raw lines and
     must match;
  3. for 60 target orders (3,282 rows), every feature is recomputed naively and must match;
  4. no September or October order is used by train, no October order by validation.

## Features

| Group | Features | Why |
|---|---|---|
| Villager × product | `up_share` (share of the villager's orders that contain it), `up_last3_share`, `up_in_last_order`, `up_orders_since_last`, `up_days_since_last` | how strong and how recent the habit is |
| Rhythm | `up_interval_orders_mean` / `_std`, `up_interval_days_mean` / `_std`, `up_due_ratio` = (n − last purchase) / mean gap in orders | regular products and whether one is "due" |
| Trend | `up_trend` = share in the last 5 orders − share in the older ones | growing or fading habit |
| Villager | `u_basket_mean`, `u_reorder_rate`, `u_days_between_orders` | big baskets and routine shoppers re-buy more |
| Product | `p_order_share` (popularity), `p_reorder_prob` (share of buyers who bought it again), `category`, `subcategory`, `p_unit_price_rank` (unit-price percentile in its subcategory) | staples vs one-off products |

**Never used**: labels (`gluten_free`, `lactose_free`…), allergens, nutrition values, Nutri-Score,
declared diets. A purchase says nothing about health, a diet or a disability, and nothing is
inferred from it. Declared allergens are only a filter, after the model.

**Removed from the models**: `up_count`, `u_orders`, `u_distinct_products`, `up_orders_since_first`.
These raw counts grow with the length of the history, which is much shorter in train (12 orders,
median) than in test (23). With them, the models under-estimated by 9 points the probabilities of
the villagers with more than 30 orders, and the threshold silenced them although their suggestions
were as good. The columns stay in the dataset (`u_orders` decides `insufficient_history`).

## Baseline and models (validation, September 2026)

- **Baseline "usual products"** (no learning, also the baseline of "Trending and usual"):
  `up_share / (1 + up_orders_since_last)`, frequency × recency.
- **Logistic regression**: median imputation with missing indicators, standardization, one-hot
  categories, `class_weight="balanced"`.
- **Random forest**: 200 trees, leaves of 50 rows or more, 30 % of the rows per tree.
- **LightGBM**: learning rate 0.05, 63 leaves, early stopping on August (445 trees).

Default settings, not tuned: the comparison is between model families. All candidates are ranked,
without threshold or rule. Training on 761,563 rows; inference for one villager is the API case
(calibrated model, median over 200 villagers).

| | ROC-AUC | PR-AUC | Brier (sigmoid) | P@3 | R@3 | NDCG@3 | P@5 | R@5 | NDCG@5 | Training | Inference, 1 villager |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Baseline | 0.887 | 0.738 | — | 0.838 | 0.139 | 0.844 | 0.815 | 0.223 | 0.826 | — | — |
| Logistic regression | 0.902 | 0.781 | 0.109 | 0.848 | 0.143 | 0.849 | 0.839 | 0.234 | 0.843 | 6 s | 3 ms |
| Random forest | 0.916 | **0.809** | 0.101 | 0.863 | 0.147 | 0.867 | 0.853 | 0.239 | 0.859 | 16 s | 36 ms |
| **LightGBM** | **0.917** | 0.806 | **0.098** | **0.866** | **0.147** | **0.867** | **0.857** | **0.242** | **0.861** | 7 s | **2 ms** |

Gap with the baseline (95 % interval, points):

| | P@3 | P@5 | NDCG@3 | NDCG@5 |
|---|---|---|---|---|
| Logistic regression | +1.0 [−0.4, +2.3] **not proven** | +2.5 [+1.3, +3.6] | +0.5 [−0.9, +1.8] **not proven** | +1.6 [+0.6, +2.7] |
| Random forest | +2.5 [+1.1, +3.9] | +3.9 [+2.7, +5.0] | +2.3 [+0.9, +3.7] | +3.3 [+2.2, +4.4] |
| LightGBM | +2.7 [+1.1, +4.4] | +4.3 [+3.1, +5.5] | +2.3 [+0.6, +3.9] | +3.5 [+2.2, +4.8] |

The gains are modest because the baseline already holds the main signal: `up_share` alone reaches
a ROC-AUC of 0.87.

### Feature importance (LightGBM, share of the total gain)

| Feature | Gain | Feature | Gain |
|---|---|---|---|
| `up_share` | 51.5 % | `up_orders_since_last` | 3.8 % |
| `up_due_ratio` | 10.3 % | `p_reorder_prob` | 1.6 % |
| `up_last3_share` | 5.6 % | `up_interval_days_std` | 1.4 % |
| `up_days_since_last` | 5.4 % | `u_reorder_rate` | 1.4 % |
| `up_interval_orders_mean` | 5.0 % | `u_days_between_orders` | 1.2 % |
| `up_trend` | 4.1 % | `p_order_share` | 1.1 % |
| `subcategory` | 3.9 % | 8 others, price included | under 1.1 % each |

The unit price weighs 0.9 %. The "due" ratio is weak alone (ROC-AUC 0.25, inverted) but second in
the model, combined with the rhythm.

### Calibration

Both sigmoid and isotonic calibrations are fitted on August with the model frozen; **sigmoid** is
used. Their Brier scores are equal (0.0983 and 0.0984), and sigmoid gives continuous probabilities,
where isotonic gives steps that made the threshold curve fall off a cliff. On validation, the
calibrated probability is 2 to 4 points below the observed rate in every history group, the same
for short and long histories.

## Confidence threshold

**Policy** for one villager: fewer than 2 orders → silent (`insufficient_history`); otherwise the
candidates are ranked by the model and only those whose calibrated probability reaches the
threshold are kept, k at most. A list can be shorter than k.

**Rule**, chosen on validation only: the lowest threshold whose item precision reaches **80 %** for
k = 5, **overall and in every history group** (2-5, 6-10, 11-20, 21-30, 31+ orders), so that no
group gets suggestions worse than the target. The 80 % target was set by the team on 2026-12-02.

**Result: 0.66.**

| Threshold (k = 5) | Item precision | Coverage | Items per list |
|---|---|---|---|
| none | 86.3 % | 98.1 % | 5.00 |
| **0.66** | **86.5 %** | **98.1 %** | 4.92 |
| 0.75 | 87.2 % | 96.7 % | 4.56 |
| 0.80 | 88.0 % | 91.0 % | 4.12 |
| 0.85 | 89.1 % | 67.6 % | 2.90 |

The threshold is set by the smallest group: the 56 villagers with 2 to 5 orders, whose top 5 is
right 79.3 % of the time without threshold and 80.0 % at 0.66. Other groups are between 84.5 and
88.8 %. With this target the threshold mostly drops weak items at the end of a list; it rarely
silences a villager (2 in validation, 4 in test). At equal coverage, LightGBM stays more precise
than the baseline (88.0 % vs 87.2 % at 90 % coverage).

History of the choice: a first attempt with a 90 % target, isotonic calibration and every feature
gave 0.85, on a cliff (coverage 84 % → 52 % between 0.80 and 0.85), and silenced 73 % of the
villagers with 21 orders or more. The length features were removed, the calibration became sigmoid
and the target was set to 80 %.

## Rules applied after the model

In this order, without changing any score:

1. a product of the site's `excludeProductIds` is never returned;
2. an unknown product or an out-of-stock one (`stock = 0`) is never returned (CONTRACT.md § 3);
3. **allergens**, only when the villager **declared** at least one: a product that contains one of
   them is removed, and so is a product whose allergen field is **empty (unknown)**, whatever its
   score;
4. threshold 0.66, then at most k products, k ≤ 5.

- Only declared preferences are used. **Declared diets are not a filter** in Buy it again (team
  decision, 2026-12-02): the list only holds products the villager chose before, and the contract
  only requires the allergen rule.
- **No boost from price or margin**: the order is the model's order.

Every empty answer carries a reason:

| `emptyReason` | When |
|---|---|
| `insufficient_history` | unknown villager, or fewer than 2 orders: the site uses cold start |
| `no_eligible_product` | every candidate was removed by rules 1-3 |
| `not_confident_enough` | eligible products exist, none reaches the threshold |

Checks in the notebook: with an allergen declared, no item contains it and no item has unknown
allergens; with every allergen declared the answer is `no_eligible_product`; an out-of-stock or
excluded product is never returned; a threshold above every score gives an empty list with
`not_confident_enough`; 1 order, 0 order and an unknown villager give `insufficient_history`; on
every validation villager, at most 5 items, no duplicate, a reason on every item and every empty
list.

## Reasons shown to the villager

Built from the villager's own purchases before the target order, never from anything inferred. The
first true rule wins:

| `reasonCode` | Rule | Text | Share (validation) | Bought |
|---|---|---|---|---|
| `STREAK` | in each of the last m ≥ 3 orders | "You bought it in your last 3 orders" | 58 % | 87.5 % |
| `FREQUENT` | in at least half of the last N orders (N ≤ 10, N ≥ 3) | "In 8 of your last 10 orders" | 37 % | 85.0 % |
| `REGULAR` | 3+ purchases at a steady rhythm (gaps vary by less than half their mean) | "You buy it about every 2 weeks, last time 15 days ago" | 2.5 % | 89.2 % |
| `LAST_ORDER` | in the last order | "In your last order" | 1.6 % | 71.6 % |
| `BOUGHT_BEFORE` | otherwise | "You have bought it 4 times" | 0.4 % | 83.3 % |

Each item carries `reasonCode`, `reasonParams` (the numbers) and `reason`, a text in English, the
store's language (CONTRACT.md § 3, #74), so the site can show it or write its own text. The notebook
studied the same rules with French texts. "N days ago" is counted from the day of the request. A
check fails the notebook, and a test fails the API, if any reason contains a word about health,
diet or allergy.

## API

`POST /v1/recommendations/buy-again` (CONTRACT.md § 3), with the key of § 1:

```json
{
  "villagerId": "V-0004",
  "sessionId": "6f1c2a3e-…",
  "preferences": { "diets": [], "allergens": ["milk"], "favoriteCategoryIds": [] },
  "limit": 5,
  "excludeProductIds": []
}
```

```json
{
  "success": true,
  "code": 200,
  "data": {
    "type": "BUY_AGAIN",
    "modelVersion": "buy-again-2026-11-01",
    "items": [
      { "productId": "FS-0006", "score": 0.77, "reasonCode": "FREQUENT",
        "reasonParams": { "count": 9, "orders": 10 }, "reason": "In 9 of your last 10 orders" }
    ],
    "emptyReason": null
  }
}
```

- **Precomputed**: the training scores every villager's next order from their whole history (orders
  up to 2026-10-31) and writes them to `AI/models/buy_again/serving.joblib`, with the facts of the
  reasons and the allergens and stock of every product. The API loads it once at startup (under
  1 second) and answers from memory: rules, threshold, k, reasons. It needs neither the CSV files
  nor LightGBM.
- **Latency** on the real model, 200 calls through the whole HTTP stack: **1.6 ms median, 2.2 ms
  p95** (target: 100 ms). A test checks the p95 when the model is trained on the machine.
- `limit` (1 to 50 in the contract) is capped at 5. The allergens are those of the request
  (`preferences.allergens`), declared by the villager.
- **Unknown villager**: `200` with `insufficient_history`, as the contract asks (an unknown villager
  is not an error). Same for a villager with fewer than 2 orders and an erased one.
- **Errors**: `400` invalid request, `villagerId: null` (Buy it again needs the PERSONALIZATION
  consent) or an allergen or diet token outside the closed lists of CONTRACT.md § 1 (`"peanut"`
  for `"peanuts"` would otherwise filter nothing), `401` missing or wrong key, `503` model not loaded (`GET /health` then says
  `"modelReady": false`).
- **Erasure** (`DELETE /v1/villagers/{id}`): the villager leaves the memory at once, is never loaded
  again, and the next training leaves out their orders.
- `serving.joblib` is loaded with joblib, which can run code from the file: only files written by
  our own training are loaded, from a folder mounted read-only.

## Final results (test, October 2026, run once)

The model chosen on validation, not refitted: 896 villagers, 59,192 candidate rows, 27.5 %
positive.

**Ranking only** (shared protocol, all candidates):

| | ROC-AUC | PR-AUC | Brier | P@3 | R@3 | NDCG@3 | P@5 | R@5 | NDCG@5 |
|---|---|---|---|---|---|---|---|---|---|
| Baseline | 0.893 | 0.732 | — | 0.840 | 0.142 | 0.844 | 0.817 | 0.227 | 0.827 |
| **LightGBM** | **0.924** | **0.810** | 0.091 | **0.879** | **0.152** | **0.886** | **0.863** | **0.247** | **0.873** |
| Gap [95 %] | | | | +3.9 [+2.4, +5.3] | | +4.2 [+2.7, +5.6] | +4.5 [+3.3, +5.6] | +2.0 [+1.5, +2.4] | +4.5 [+3.3, +5.7] |

**What the villager sees** (threshold and rules; the baseline gets the same rules, and no threshold
since it has no probability):

| | Coverage | Item precision | Items per list | P@3 | P@5 | NDCG@5 |
|---|---|---|---|---|---|---|
| Baseline + rules | 98.3 % | 80.3 % | 4.99 | 0.814 | 0.788 | 0.800 |
| **LightGBM + threshold + rules** | 97.9 % | **86.6 %** | 4.77 | **0.849** | **0.809** | **0.828** |
| Gap [95 %] | | | | +3.6 [+2.1, +5.1] | +2.0 [+0.8, +3.3] | +2.7 [+1.5, +3.9] |

Answers: 877 villagers served, 15 `insufficient_history`, 4 `not_confident_enough`. Served by the
API from precomputed scores, an answer takes 1.6 ms (median, p95 2.2 ms, § API).

**Villagers who declared an allergen** (123): LightGBM shows fewer suggestions (3.96 per list)
but they are right 84.9 % of the time, against 71.8 % for the baseline with the same rules. Their
P@5 is lower (0.650 vs 0.711) because the protocol counts an empty place as a miss: this is the
intended silence, not a worse ranking.

Calibration holds on test: the calibrated probability is within 2.4 points of the observed rate in
every history group, below it in four groups out of five, so the threshold stays on the safe side.

## Choice

**LightGBM**, sigmoid calibration, threshold 0.66, k ≤ 5:

- best ranking on validation and on test, with a gap over the baseline that the bootstrap proves at
  every level;
- the fastest to train (7 s) and to query (2 ms per villager, far under the 100 ms target);
- calibrated probabilities, the same for short and long histories, which the threshold needs.

The random forest ranks almost as well but answers 15 times slower; the logistic regression does
not prove a gain at k = 3.

## Limits

- **Modest gain**: about +4 points of P@3 and NDCG@5 over a baseline without learning. Most of the
  value is in the history itself.
- **Allergic villagers get fewer suggestions**: 67 % of the products have an unknown allergen field
  and are removed for them. Filling the catalog's allergens would help them more than any model.
- **The threshold rests on 56 villagers** (2 to 5 orders): a small group, so 0.66 is fragile. Check
  it again when there is more data.
- **Slight under-estimation**: the displayed `score` is 2 to 4 points below the observed rate.
- **Stock is today's snapshot**: the catalog has no stock history, so the out-of-stock effect on past
  months is not measured.
- **Recall is low by design**: 5 suggestions out of about 17 products per order.
- **Fixed history**: the model is fitted on orders before 2026-08-01 and was not refitted with
  September and October. Refitting changes the probabilities: the calibration and the threshold must
  then be checked again on a later month.
- **Synthetic data**: the provided history covers one year of a fictional island; behaviour on the
  live site may differ.
- **The served history stops at 2026-10-31**: the API does not store the site's events yet, so an
  order placed on the site does not change the suggestions until events are stored and the model is
  trained again. Same for the stock: the API filters on the stock of the catalog file, and the site
  checks every item again before showing it (CONTRACT.md § 3).

## Open points

1. **Content of an item and allergen tokens**: proposed to the contract in #74 (PR #75), to approve
   by both teams: `score`, `reasonCode`, `reasonParams`, `reason` (English) and `emptyReason`, and
   closed lists of allergen and diet tokens (`peanuts`, not `peanut`). The API already follows it;
   unknown fields are ignored (§ 1), so the site is not broken meanwhile.
2. **Events**: `POST /v1/events` answers `503` until the AI stores them, so that the site keeps
   them; storing them is the next step to serve recent orders.
