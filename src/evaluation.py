"""Evaluation metrics, OOF threshold tuning, Friedman/Wilcoxon-Holm tests, and Patient-Cluster Bootstrap CI."""

from __future__ import annotations

from itertools import combinations
from typing import Any

import numpy as np
from scipy.stats import friedmanchisquare, wilcoxon
from sklearn.metrics import average_precision_score, fbeta_score, precision_score, recall_score


def compute_classification_metrics(
    y_true: np.ndarray,
    y_prob: np.ndarray,
    threshold: float = 0.5,
) -> dict[str, float]:
    """Compute PR-AUC, Recall, Precision, F2, Lift, and Alert Rate."""
    y_true = np.asarray(y_true, dtype=int)
    y_prob = np.asarray(y_prob, dtype=float)
    y_pred = (y_prob >= threshold).astype(int)

    prevalence = float(np.mean(y_true)) if len(y_true) > 0 else 0.0
    pr_auc = float(average_precision_score(y_true, y_prob)) if len(np.unique(y_true)) > 1 else 0.0
    rec = float(recall_score(y_true, y_pred, zero_division=0))
    prec = float(precision_score(y_true, y_pred, zero_division=0))
    f2 = float(fbeta_score(y_true, y_pred, beta=2.0, zero_division=0))
    lift = float(prec / prevalence) if prevalence > 0 else 0.0
    alert_rate = float(np.mean(y_pred)) if len(y_pred) > 0 else 0.0

    return {
        "pr_auc": round(pr_auc, 4),
        "recall": round(rec, 4),
        "precision": round(prec, 4),
        "f2": round(f2, 4),
        "lift": round(lift, 4),
        "alert_rate": round(alert_rate, 4),
    }


def compute_confusion_matrix_summary(
    y_true: np.ndarray,
    y_prob: np.ndarray,
    threshold: float = 0.5,
) -> dict[str, Any]:
    """Compute TP, FP, TN, FN counts and classification metrics at a given threshold."""
    y_true = np.asarray(y_true, dtype=int)
    y_prob = np.asarray(y_prob, dtype=float)
    y_pred = (y_prob >= threshold).astype(int)

    tp = int(np.sum((y_true == 1) & (y_pred == 1)))
    fp = int(np.sum((y_true == 0) & (y_pred == 1)))
    tn = int(np.sum((y_true == 0) & (y_pred == 0)))
    fn = int(np.sum((y_true == 1) & (y_pred == 0)))
    metrics = compute_classification_metrics(y_true, y_prob, threshold=threshold)

    return {
        "threshold": round(float(threshold), 2),
        "tp": tp,
        "fp": fp,
        "tn": tn,
        "fn": fn,
        **metrics,
    }


def find_optimal_oof_threshold(
    y_true: np.ndarray,
    y_prob: np.ndarray,
    min_precision: float = 0.15,
) -> dict[str, Any]:
    """Select OOF decision threshold maximizing F2 subject to Precision >= min_precision."""
    y_true = np.asarray(y_true, dtype=int)
    y_prob = np.asarray(y_prob, dtype=float)

    grid = np.round(np.linspace(0.01, 0.99, 99), 2)
    feasible: list[tuple[float, float, dict[str, float]]] = []
    fallback: list[tuple[float, float, dict[str, float]]] = []

    for thr in grid:
        m = compute_classification_metrics(y_true, y_prob, threshold=float(thr))
        if m["alert_rate"] <= 0.0:
            continue
        if m["precision"] >= min_precision:
            feasible.append((m["f2"], m["recall"], {"threshold": float(thr), **m}))
        fallback.append((m["precision"], m["f2"], {"threshold": float(thr), **m}))

    if feasible:
        feasible.sort(key=lambda x: (x[0], x[1]), reverse=True)
        best = feasible[0][2]
        return {"constraint_met": True, **best}

    if fallback:
        fallback.sort(key=lambda x: (x[0], x[1]), reverse=True)
        best = fallback[0][2]
        return {"constraint_met": False, **best}

    m = compute_classification_metrics(y_true, y_prob, threshold=0.5)
    return {"constraint_met": False, "threshold": 0.5, **m}


def build_threshold_sweep(
    y_true: np.ndarray,
    y_prob: np.ndarray,
    thresholds: list[float] | None = None,
) -> list[dict[str, float]]:
    """Precompute threshold sweep table on fixed 0.01..0.99 grid for interactive E4 slider."""
    if thresholds is None:
        thresholds = [round(float(t), 2) for t in np.linspace(0.01, 0.99, 99)]
    sweep = []
    for thr in thresholds:
        m = compute_classification_metrics(y_true, y_prob, threshold=thr)
        sweep.append({"threshold": thr, **m})
    return sweep


def run_friedman_wilcoxon_holm(
    fold_scores_by_model: dict[str, list[float]],
    alpha: float = 0.05,
) -> dict[str, Any]:
    """Run Friedman test across models on fold PR-AUC scores + Wilcoxon-Holm post-hoc."""
    names = list(fold_scores_by_model.keys())
    arrays = [np.asarray(fold_scores_by_model[n], dtype=float) for n in names]

    stat, p_val = friedmanchisquare(*arrays)
    friedman_res = {
        "statistic": round(float(stat), 4),
        "p_value": round(float(p_val), 6),
        "significant_005": bool(p_val < alpha),
        "n_models": len(names),
        "n_folds": int(len(arrays[0])) if arrays else 0,
    }

    pairs = list(combinations(names, 2))
    raw_results = []
    for a, b in pairs:
        diff = np.asarray(fold_scores_by_model[a]) - np.asarray(fold_scores_by_model[b])
        if np.allclose(diff, 0.0):
            p_raw = 1.0
        else:
            try:
                _, p_raw = wilcoxon(diff, zero_method="wilcox", alternative="two-sided")
            except ValueError:
                p_raw = 1.0
        raw_results.append(
            {
                "model_a": a,
                "model_b": b,
                "mean_diff": round(float(np.mean(diff)), 4),
                "p_raw": float(p_raw),
            }
        )

    m_tests = len(raw_results)
    order = np.argsort([r["p_raw"] for r in raw_results])
    adjusted = np.zeros(m_tests, dtype=float)
    running_max = 0.0
    for rank, idx in enumerate(order):
        adj = min(1.0, raw_results[idx]["p_raw"] * (m_tests - rank))
        running_max = max(running_max, adj)
        adjusted[idx] = running_max

    posthoc = []
    for idx, r in enumerate(raw_results):
        p_holm = float(adjusted[idx])
        posthoc.append(
            {
                "model_a": r["model_a"],
                "model_b": r["model_b"],
                "mean_diff": r["mean_diff"],
                "p_raw": round(r["p_raw"], 6),
                "p_holm": round(p_holm, 6),
                "significant_005": bool(p_holm < alpha),
            }
        )

    posthoc.sort(key=lambda x: x["p_holm"])
    return {
        "metric": "pr_auc",
        "friedman": friedman_res,
        "wilcoxon_holm": posthoc,
    }


def bootstrap_holdout_ci(
    y_true: np.ndarray,
    y_prob: np.ndarray,
    threshold: float,
    groups: np.ndarray | None = None,
    n_bootstrap: int = 1000,
    ci_level: float = 0.95,
    random_state: int = 42,
) -> dict[str, dict[str, float]]:
    """Compute point estimates and 95% percentile cluster bootstrap CI per patient unit on holdout."""
    y_true = np.asarray(y_true, dtype=int)
    y_prob = np.asarray(y_prob, dtype=float)
    rng = np.random.default_rng(random_state)

    point = compute_classification_metrics(y_true, y_prob, threshold=threshold)
    keys = ["pr_auc", "recall", "precision", "f2", "lift"]
    samples: dict[str, list[float]] = {k: [] for k in keys}

    if groups is not None:
        groups = np.asarray(groups)
        unique_units = np.unique(groups)
        unit_indices = {u: np.where(groups == u)[0] for u in unique_units}
        n_units = len(unique_units)
        for _ in range(n_bootstrap):
            sampled_units = rng.choice(unique_units, size=n_units, replace=True)
            idx = np.concatenate([unit_indices[u] for u in sampled_units])
            yt = y_true[idx]
            if len(np.unique(yt)) < 2:
                continue
            yp = y_prob[idx]
            m = compute_classification_metrics(yt, yp, threshold=threshold)
            for k in keys:
                samples[k].append(m[k])
    else:
        n = len(y_true)
        for _ in range(n_bootstrap):
            idx = rng.integers(0, n, size=n)
            yt = y_true[idx]
            if len(np.unique(yt)) < 2:
                continue
            yp = y_prob[idx]
            m = compute_classification_metrics(yt, yp, threshold=threshold)
            for k in keys:
                samples[k].append(m[k])

    alpha = (1.0 - ci_level) / 2.0
    low_q = alpha * 100.0
    high_q = (1.0 - alpha) * 100.0

    out: dict[str, dict[str, float]] = {}
    for k in keys:
        arr = np.asarray(samples[k], dtype=float)
        if len(arr) == 0:
            out[k] = {"point": point[k], "ci_low": point[k], "ci_high": point[k]}
        else:
            out[k] = {
                "point": point[k],
                "ci_low": round(float(np.percentile(arr, low_q)), 4),
                "ci_high": round(float(np.percentile(arr, high_q)), 4),
            }
    return out


def compute_per_patient_holdout_metrics(
    y_true: np.ndarray,
    y_prob: np.ndarray,
    groups: np.ndarray,
    record_sources: np.ndarray,
    threshold: float,
) -> dict[str, Any]:
    """Compute per-patient holdout variation (E3) across the 10 locked holdout units."""
    y_true = np.asarray(y_true, dtype=int)
    y_prob = np.asarray(y_prob, dtype=float)
    groups = np.asarray(groups)
    record_sources = np.asarray(record_sources)

    rows = []
    for u in sorted(np.unique(groups)):
        mask = groups == u
        yt = y_true[mask]
        yp = y_prob[mask]
        m = compute_classification_metrics(yt, yp, threshold=threshold)
        rows.append(
            {
                "unit_id": str(u),
                "record_source": str(record_sources[mask][0]),
                "n_instances": int(len(yt)),
                "n_positive": int(yt.sum()),
                "prevalence": round(float(yt.mean()), 4),
                **m,
            }
        )

    pr_vals = [r["pr_auc"] for r in rows if r["n_positive"] > 0]
    rec_vals = [r["recall"] for r in rows if r["n_positive"] > 0]
    summary = {
        "n_holdout_units": len(rows),
        "pr_auc_median": round(float(np.median(pr_vals)), 4) if pr_vals else 0.0,
        "pr_auc_iqr": [
            round(float(np.percentile(pr_vals, 25)), 4),
            round(float(np.percentile(pr_vals, 75)), 4),
        ]
        if pr_vals
        else [0.0, 0.0],
        "pr_auc_min": round(float(np.min(pr_vals)), 4) if pr_vals else 0.0,
        "pr_auc_max": round(float(np.max(pr_vals)), 4) if pr_vals else 0.0,
        "recall_median": round(float(np.median(rec_vals)), 4) if rec_vals else 0.0,
    }
    return {"per_unit": rows, "summary": summary}
