# Results of the recommendation system

One table per feature: the baseline, the approaches compared, the choice and its figures. Every
feature uses the shared protocol (`reco/eval/protocol.py`, docs/BUY_AGAIN.md § Evaluation
protocol): split by date, every choice made on **September 2026** (validation), then the chosen
approach measured **once** on **October 2026** (test). P@k, R@k and NDCG@k for k = 3 and 5; gaps
with their 95 % interval from a paired bootstrap (2,000 draws). The details, and every approach
tried, are in the notebook of each feature.

Response times: p95 over 60 real villagers through the whole HTTP stack
(`tests/test_rules_all_routes.py`), target 100 ms.

## Summary

| Feature | Route | Baseline | Chosen | October, chosen vs baseline | p95 |
|---|---|---|---|---|---|
| Buy it again | `buy-again` | usual products (frequency × recency) | LightGBM, calibrated, threshold 0.66 | NDCG@5 0.873 vs 0.827 (+4.5 [+3.3, +5.7]) | 1.1 ms |
| Popular | `popular` | — | purchases over the last 30 days | P@3 0.192 | 2.0 ms |
| Usual | `usual` | baseline of Buy it again | frequency × recency, half-life 30 days | P@3 0.853 vs 0.840 (+1.3 [+0.4, +2.3]) | 1.0 ms |
| Cold start | `cold-start` | popular | popular + favorite categories (w = 0.5) | P@3 0.217 vs 0.196 (+2.1 [+1.0, +3.2]) | 2.2 ms |
| Picked for you | `for-you` | popular, not bought | item kNN, k = 10 | P@5 0.043 vs 0.017 (+2.6 [+1.8, +3.4]) | 1.0 ms |
| Similar, Replace | `similar`, `replace` | — (no ground truth) | weighted model on the same shelf | 75 % same shelf, 0 unsafe item | 4.3 ms |
| Search reranking | `search-rerank` | site order | usual, then for you, then popularity | NDCG@5 0.822 vs 0.067 (usual alone 0.811) | 1.3 ms |

## Buy it again

[`notebooks/02_buy_again.ipynb`](../notebooks/02_buy_again.ipynb), [docs/BUY_AGAIN.md](../../docs/BUY_AGAIN.md).
Which products already bought will be in the next order.

| September | ROC-AUC | PR-AUC | P@3 | NDCG@5 | Training | Inference |
|---|---|---|---|---|---|---|
| Baseline | 0.887 | 0.738 | 0.838 | 0.826 | — | — |
| Logistic regression | 0.902 | 0.781 | 0.848 | 0.843 | 6 s | 3 ms |
| Random forest | 0.916 | **0.809** | 0.863 | 0.859 | 16 s | 36 ms |
| **LightGBM** | **0.917** | 0.806 | **0.866** | **0.861** | 7 s | **2 ms** |

**Choice: LightGBM**, sigmoid calibration, threshold 0.66 (the lowest that keeps 80 % item precision
in every history group), at most 5 items. On October: P@3 0.879 and NDCG@5 0.873, against 0.840
and 0.827 for the baseline; with the threshold and the rules, 86.6 % of the items shown are right
(80.3 % for the baseline), 97.9 % of the villagers served.

**Effect of the threshold** (September, k = 5):

| Threshold | Item precision | Coverage | Items per list |
|---|---|---|---|
| none | 86.3 % | 98.1 % | 5.00 |
| **0.66** | **86.5 %** | **98.1 %** | 4.92 |
| 0.75 | 87.2 % | 96.7 % | 4.56 |
| 0.80 | 88.0 % | 91.0 % | 4.12 |
| 0.85 | 89.1 % | 67.6 % | 2.90 |

It is set by the smallest group (56 villagers with 2 to 5 orders: 79.3 % without threshold, 80.0 %
at 0.66); it mostly drops weak items at the end of a list and rarely silences a villager (2 in
validation, 4 in test).

## Popular and Usual

[`notebooks/04_popular_usual.ipynb`](../notebooks/04_popular_usual.ipynb) (#28).

| September | P@3 | NDCG@5 | Catalog shown |
|---|---|---|---|
| Popular, villagers, 30 days | 0.174 | 0.178 | 0.6 % |
| Popular, purchases, whole year | 0.191 | 0.180 | 0.6 % |
| **Popular, purchases, 30 days** | **0.191** | **0.182** | 0.6 % |
| Usual, frequency | 0.844 | 0.826 | 54.7 % |
| **Usual, frequency × recency, half-life 30 days** | **0.858** | **0.845** | 55.7 % |
| Usual, half-life 14 / 60 / 90 days | 0.846 / 0.852 / 0.854 | 0.837 / 0.843 / 0.841 | 56 to 57 % |
| Baseline of Buy it again | 0.838 | 0.826 | 57.1 % |

**Choices**: Popular counts purchases (villagers: P@3 −1.6 [−2.7, −0.6]) over 30 days (tied with
the whole year, kept to follow what the island buys now). Usual weighs recent orders: +2.0 points
of P@3 over the baseline [+0.9, +3.0] and +1.4 over frequency alone [+0.3, +2.5]. On October: Popular
P@3 0.192; Usual P@3 0.853, NDCG@5 0.845, against 0.840 and 0.827 for the baseline.

## Cold start

[`notebooks/05_cold_start.ipynb`](../notebooks/05_cold_start.ipynb) (#37). The villager's history is
hidden down to *n* orders (`hide_history`).

| September, P@3 | 0 orders | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| Popular | 0.194 | 0.194 | 0.194 | 0.194 | 0.194 | 0.194 |
| **Popular + favorites (w = 0.5)** | **0.219** | 0.219 | 0.219 | 0.219 | 0.219 | 0.219 |
| **Usual, then popular + favorites** | — | **0.726** | 0.807 | 0.834 | 0.842 | 0.845 |
| Usual, then content | — | 0.726 | 0.807 | 0.834 | 0.842 | 0.845 |

**Choices**: with 0 orders, the favorite categories go up (w = 0.5: +2.5 points of P@3 [+1.5, +3.6],
+4.1 for the villagers who declared favorites); from 1 order, Usual (+50.7 [+48.3, +53.0]). The
content adds nothing. On October: 0.217 against 0.196 for popular (+2.1 [+1.0, +3.2]); Usual with
one order 0.723.

## Picked for you

[`notebooks/06_for_you.ipynb`](../notebooks/06_for_you.ipynb) (#36). Relevant: the products of the
next order **never bought before** (704 villagers, 2.6 such products per order).

| September | P@5 | R@5 | NDCG@5 | Catalog shown | Popularity of what is shown |
|---|---|---|---|---|---|
| Popular, not bought | 0.012 | 0.021 | 0.018 | 2 % | 0.33 |
| **Item kNN, k = 10** | **0.043** | **0.091** | **0.070** | **41 %** | 0.15 |
| Item kNN, k = 20 / 50 | 0.041 / 0.040 | 0.090 / 0.082 | 0.066 / 0.062 | 36 % / 32 % | 0.15 |
| SVD, d = 8 / 16 / 32 | 0.042 / 0.041 / 0.036 | 0.085 / 0.083 / 0.073 | 0.066 / 0.066 / 0.056 | 22 to 29 % | 0.18 to 0.20 |
| Content (TF-IDF) | 0.022 | 0.045 | 0.037 | 48 % | 0.10 |
| kNN + content, a = 0.8 / 0.9 | 0.042 / 0.041 | 0.091 / 0.086 | 0.070 / 0.068 | 41 % | 0.15 |
| kNN + SVD, a = 0.3 / 0.5 / 0.7 | 0.045 / 0.044 / 0.042 | 0.098 / 0.095 / 0.090 | 0.073 / 0.070 / 0.067 | 30 to 37 % | 0.16 to 0.18 |

**Choice: item kNN, k = 10**: 3.6 times more new products found than popularity (P@5 +3.1
[+2.4, +3.8]); SVD and the hybrids are not better (every interval contains 0); the widest catalog
coverage of the collaborative approaches, and a reason for each suggestion. On October: P@5 0.043,
NDCG@5 0.077 (+5.1 [+3.5, +6.7] over popularity). SVD did a little better on October (P@5 0.049),
with less of the catalog (26 %); the test month does not change a choice.

## Similar products and replacements

[`notebooks/03_similar_products.ipynb`](../notebooks/03_similar_products.ipynb) (#35). No ground
truth: five reference products read by hand (cheddar, veggie nuggets, peanut butter, bleach, dog
treats), and measures over the top 5 of the 42 out-of-stock products for 4 profiles (168 cases).

| Model | Strength | Weakness |
|---|---|---|
| 1. TF-IDF | finds the same kind of product by its words | words out of context: toothpaste for bleach |
| 2. Numeric | closest price and Nutri-Score | does not know what a product is: tofu for eggs |
| **3. Weighted, same shelf** | same shelf 75 % of the time, price gap 42 %, Nutri-Score same or better 89 % | still needs the shelf rule |

**Choice: model 3 on the same shelf**, for both routes. Never an unsafe item. It finds nothing in
20 % of the cases, mostly villagers with an allergy and non-food products, whose allergens are all
`UNKNOWN`: the site then shows its fallback.

## Search reranking

[`notebooks/07_search_rerank.ipynb`](../notebooks/07_search_rerank.ipynb) (#38). No search log:
searches are simulated, one per villager and shelf of their target order (6,530 in September,
about 56 products each).

| September | P@3 | NDCG@3 | NDCG@5 |
|---|---|---|---|
| Site order | 0.045 | 0.056 | 0.070 |
| Popularity | 0.133 | 0.186 | 0.216 |
| Usual | 0.536 | 0.802 | 0.813 |
| Usual, then for you | 0.539 | 0.808 | 0.822 |
| **Usual, then for you, then popularity** | **0.540** | **0.809** | **0.823** |
| Usual + for you (sum) | 0.411 | 0.613 | 0.649 |

**Choice: the tiers usual, for you, popularity, then the site order** (+0.9 [+0.7, +1.1] for for
you, +0.2 [+0.1, +0.3] for popularity; summing loses 17 points). On October: NDCG@5 0.822 against
0.811 for usual alone (+1.1 [+0.9, +1.3]) and 0.067 for the site order.

## Limits

- The gains over simple baselines are modest where the baseline is already strong (Buy it again,
  Usual: a few points); most of the value is in the villager's own habits.
- Picked for you finds few new products (P@5 0.043): the task is hard (2.6 new products in an order
  of about 20). SVD is the first thing to try again if this list is reworked.
- The searches of the reranking are simulated; real searches will follow the `search_performed`
  events (CONTRACT.md § 4.3).
- Every product with `UNKNOWN` allergens is left out for a villager who declared an allergy: all the
  fruits and vegetables, juices and non-food products. Completing these fields in the catalog would
  help these villagers more than any model.
