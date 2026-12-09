"""Picked for you: the choice of notebooks/06_for_you.ipynb (item-based kNN, k = 10), for training.

The villager × product matrix holds log(1 + the number of orders with the product). Two products are
close when the same villagers buy them (cosine of their columns); each product keeps its 10 closest
neighbors. A product the villager never bought scores the sum of its similarities to what they buy.
"""

import numpy as np
import pandas as pd

NEIGHBORS = 10
TOP = 50  # candidates kept per villager: the API filters them, then shows `limit` (50 at most)


def matrix(lines: pd.DataFrame, products: list[str]) -> tuple[np.ndarray, list[str]]:
    # One row per villager of `lines` (sorted ids), one column per product of `products`.
    villagers = sorted(lines.user_id.unique())
    row = {v: i for i, v in enumerate(villagers)}
    column = {p: j for j, p in enumerate(products)}
    counts = lines.drop_duplicates(["order_id", "product_id"]).groupby(["user_id", "product_id"]).size()
    X = np.zeros((len(villagers), len(products)), dtype=np.float32)
    X[[row[v] for v, _ in counts.index], [column[p] for _, p in counts.index]] = counts.to_numpy()
    return np.log1p(X), villagers


def item_similarity(X: np.ndarray, k: int = NEIGHBORS) -> np.ndarray:
    # Cosine between products, each product keeping only its k closest neighbors (itself excluded).
    norms = np.linalg.norm(X, axis=0)
    norms[norms == 0] = 1
    S = (X.T @ X) / np.outer(norms, norms)
    np.fill_diagonal(S, 0)
    kth = -np.sort(-S, axis=0)[min(k, len(S) - 1) - 1]  # a catalog smaller than k keeps everything
    return np.where(S >= kth, S, 0).astype(np.float32)


def candidates(lines: pd.DataFrame, products: list[str], top: int = TOP) -> pd.DataFrame:
    """Each villager's best products never bought, with the bought product that explains each one.

    `score` is scaled to [0, 1] per villager (1 for the first); `because` is the bought product with
    the largest share of the score, and `together` the number of villagers who bought both.
    """
    X, villagers = matrix(lines, products)
    S = item_similarity(X)
    bought = X > 0
    together = bought.T.astype(np.int32) @ bought.astype(np.int32)  # product × product
    rows = []
    for i, villager in enumerate(villagers):
        scores = X[i] @ S
        scores[bought[i]] = 0  # never a product already bought
        best = [j for j in np.lexsort((np.arange(len(products)), -scores))[:top] if scores[j] > 0]
        if not best:
            continue
        because = np.argmax(X[i][:, None] * S[:, best], axis=0)  # for each candidate, its main source
        for j, b in zip(best, because):
            rows.append({"villager_id": villager, "product_id": products[j], "score": scores[j] / scores[best[0]],
                         "because": products[b], "together": int(together[b, j])})
    return pd.DataFrame(rows)
