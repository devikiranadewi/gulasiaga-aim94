"""Patient-unit split (Fold 0 SGKF), unique Repeated 5-Fold x 3 CV, exact proposal grids, and E0-E5."""

from __future__ import annotations

import time
from datetime import datetime, timezone
from typing import Any

import numpy as np
import pandas as pd
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import KNNImputer, SimpleImputer
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score
from sklearn.model_selection import ParameterGrid, StratifiedGroupKFold
from sklearn.naive_bayes import GaussianNB
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier, export_text

from src.evaluation import (
    bootstrap_holdout_ci,
    build_threshold_sweep,
    compute_classification_metrics,
    compute_confusion_matrix_summary,
    compute_per_patient_holdout_metrics,
    find_optimal_oof_threshold,
    run_friedman_wilcoxon_holm,
)
from src.feature_engineering import SCENARIO_FEATURES


def split_patient_units(
    df: pd.DataFrame,
    random_state: int = 42,
) -> tuple[pd.DataFrame, pd.DataFrame, dict[str, Any]]:
    """Split 52 patient units using Fold 0 of StratifiedGroupKFold(5, shuffle=True, rs=42).

    Exact proposal result (Bab 4c):
      - Train: 42 units (10,128 instances, 11.36%)
      - Holdout: 10 units (2,596 instances, 11.21%)
    """
    y = df["target"].to_numpy(dtype=int)
    groups = df["unit_id"].to_numpy()
    sgkf = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=random_state)
    tr_idx, ho_idx = next(sgkf.split(np.zeros((len(y), 1)), y, groups))

    train_df = df.iloc[tr_idx].copy().reset_index(drop=True)
    holdout_df = df.iloc[ho_idx].copy().reset_index(drop=True)

    overlap = set(train_df["unit_id"].unique()) & set(holdout_df["unit_id"].unique())
    assert len(overlap) == 0, "Patient unit leakage detected between train and holdout!"

    split_info = {
        "strategy": "StratifiedGroupKFold_Fold0_80_20",
        "random_state": random_state,
        "train_units": int(train_df["unit_id"].nunique()),
        "holdout_units": int(holdout_df["unit_id"].nunique()),
        "train_unit_ids": sorted(train_df["unit_id"].unique().tolist()),
        "holdout_unit_ids": sorted(holdout_df["unit_id"].unique().tolist()),
        "train_instances": int(len(train_df)),
        "holdout_instances": int(len(holdout_df)),
        "train_positive_rate": round(float(train_df["target"].mean()), 4),
        "holdout_positive_rate": round(float(holdout_df["target"].mean()), 4),
        "overlap_units": len(overlap),
    }
    return train_df, holdout_df, split_info


def get_repeated_stratified_group_splits(
    y: np.ndarray,
    groups: np.ndarray,
    n_splits: int = 5,
    n_repeats: int = 3,
    random_state: int = 42,
) -> list[tuple[int, int, np.ndarray, np.ndarray]]:
    """Generate 15 genuinely distinct stratified group folds (5-Fold x 3 repeats).

    Stratifies patient units by positive rate quantiles and shuffles within strata
    per repeat so every repeat yields a distinct, balanced, leakage-free partition.
    """
    y = np.asarray(y, dtype=int)
    groups = np.asarray(groups)
    unique_units = np.unique(groups)
    unit_to_idx = {u: np.where(groups == u)[0] for u in unique_units}
    unit_rates = np.array([float(y[unit_to_idx[u]].mean()) for u in unique_units])

    # Assign units to 5 prevalence strata for balanced positive rates across folds
    order_by_rate = np.argsort(unit_rates, kind="mergesort")
    strata_bins: list[np.ndarray] = np.array_split(unique_units[order_by_rate], n_splits)

    splits: list[tuple[int, int, np.ndarray, np.ndarray]] = []
    seen_folds: set[frozenset[str]] = set()

    for rep in range(n_repeats):
        attempt = 0
        while True:
            rng = np.random.default_rng(random_state + rep * 1009 + attempt * 97)
            fold_units: list[list[str]] = [[] for _ in range(n_splits)]
            for b_idx, stratum in enumerate(strata_bins):
                shuffled = rng.permutation(stratum)
                for j, u in enumerate(shuffled):
                    fold_units[(j + b_idx) % n_splits].append(str(u))

            sigs = [frozenset(fu) for fu in fold_units]
            # Verify all folds in this repeat are novel and contain both classes
            all_new = all(s not in seen_folds for s in sigs)
            all_valid = True
            rep_folds: list[tuple[int, int, np.ndarray, np.ndarray]] = []
            for f_idx, fu in enumerate(fold_units):
                va_idx = np.sort(np.concatenate([unit_to_idx[u] for u in fu]))
                tr_mask = np.ones(len(y), dtype=bool)
                tr_mask[va_idx] = False
                tr_idx = np.where(tr_mask)[0]
                if len(np.unique(y[va_idx])) < 2:
                    all_valid = False
                    break
                rep_folds.append((rep, f_idx, tr_idx, va_idx))

            if (all_new and all_valid) or attempt >= 50:
                for s in sigs:
                    seen_folds.add(s)
                splits.extend(rep_folds)
                break
            attempt += 1

    return splits


def _make_imputer(imputer_type: str):
    if imputer_type == "median":
        return SimpleImputer(strategy="median")
    if imputer_type == "constant_neg1":
        return SimpleImputer(strategy="constant", fill_value=-1.0)
    if imputer_type == "knn":
        return KNNImputer(n_neighbors=5)
    raise ValueError(f"Unknown imputer_type: {imputer_type}")


def build_pipeline(
    model_name: str,
    params: dict[str, Any],
    random_state: int = 42,
    imputer_type: str = "median",
) -> Pipeline:
    """Create scikit-learn Pipeline without synthetic resampling (no SMOTE)."""
    imp = _make_imputer(imputer_type)
    if model_name == "KNN":
        return Pipeline(
            [
                ("imputer", imp),
                ("scaler", StandardScaler()),
                ("clf", KNeighborsClassifier(n_jobs=-1, **params)),
            ]
        )
    if model_name == "DecisionTree":
        return Pipeline(
            [
                ("imputer", imp),
                ("clf", DecisionTreeClassifier(random_state=random_state, **params)),
            ]
        )
    if model_name == "GaussianNB":
        return Pipeline(
            [
                ("imputer", imp),
                ("scaler", StandardScaler()),
                ("clf", GaussianNB(**params)),
            ]
        )
    if model_name == "LogisticRegression":
        return Pipeline(
            [
                ("imputer", imp),
                ("scaler", StandardScaler()),
                (
                    "clf",
                    LogisticRegression(
                        class_weight="balanced",
                        max_iter=1000,
                        random_state=random_state,
                        **params,
                    ),
                ),
            ]
        )
    if model_name == "RandomForest":
        return Pipeline(
            [
                ("imputer", imp),
                (
                    "clf",
                    RandomForestClassifier(
                        class_weight="balanced",
                        random_state=random_state,
                        n_jobs=-1,
                        **params,
                    ),
                ),
            ]
        )
    raise ValueError(f"Unknown model_name: {model_name}")


# Exact Proposal Hyperparameter Grids (Bab 4c)
MAIN_PARAM_GRIDS: dict[str, dict[str, list[Any]]] = {
    "KNN": {
        "n_neighbors": [11, 21, 41, 81],
        "weights": ["uniform", "distance"],
        "metric": ["euclidean", "manhattan"],
    },  # 16 kombinasi
    "DecisionTree": {
        "max_depth": [3, 5, 7, 10],
        "min_samples_leaf": [20, 50, 100],
        "criterion": ["gini", "entropy"],
        "class_weight": [None, "balanced"],
    },  # 48 kombinasi
    "GaussianNB": {
        "var_smoothing": [float(v) for v in np.logspace(-9, -1, 9)],
    },  # 9 kombinasi
}

REFERENCE_PARAM_GRIDS: dict[str, dict[str, list[Any]]] = {
    "LogisticRegression": {"C": [0.1, 1.0, 10.0]},
    "RandomForest": {
        "n_estimators": [150],
        "max_depth": [5, 8],
        "min_samples_leaf": [20, 50],
    },
}


def evaluate_grid_repeated_cv(
    X: np.ndarray,
    y: np.ndarray,
    splits: list[tuple[int, int, np.ndarray, np.ndarray]],
    model_name: str,
    param_grid: dict[str, list[Any]],
    random_state: int = 42,
    imputer_type: str = "median",
) -> dict[str, Any]:
    """Grid search over Repeated Stratified Group 5-Fold x 3 optimizing mean PR-AUC."""
    best_mean_prauc = -1.0
    best_params: dict[str, Any] = {}
    best_fold_scores: list[float] = []
    best_oof_probs: np.ndarray = np.zeros(len(y), dtype=float)

    for params in ParameterGrid(param_grid):
        fold_scores: list[float] = []
        oof_sum = np.zeros(len(y), dtype=float)
        oof_cnt = np.zeros(len(y), dtype=float)

        for _, _, tr_idx, va_idx in splits:
            pipe = build_pipeline(
                model_name, params, random_state=random_state, imputer_type=imputer_type
            )
            pipe.fit(X[tr_idx], y[tr_idx])
            probs = pipe.predict_proba(X[va_idx])[:, 1]
            fold_scores.append(float(average_precision_score(y[va_idx], probs)))
            oof_sum[va_idx] += probs
            oof_cnt[va_idx] += 1.0

        mean_prauc = float(np.mean(fold_scores))
        if mean_prauc > best_mean_prauc:
            best_mean_prauc = mean_prauc
            best_params = dict(params)
            best_fold_scores = [round(s, 4) for s in fold_scores]
            best_oof_probs = oof_sum / np.maximum(oof_cnt, 1.0)

    default_m = compute_classification_metrics(y, best_oof_probs, threshold=0.5)
    tuned_m = find_optimal_oof_threshold(y, best_oof_probs, min_precision=0.15)

    # Measure full-train fit & prediction timing
    t0 = time.perf_counter()
    full_pipe = build_pipeline(
        model_name, best_params, random_state=random_state, imputer_type=imputer_type
    )
    full_pipe.fit(X, y)
    train_time_sec = time.perf_counter() - t0

    t1 = time.perf_counter()
    _ = full_pipe.predict_proba(X[: min(len(X), 1000)])
    predict_time_ms = (time.perf_counter() - t1) * 1000.0

    return {
        "best_params": best_params,
        "cv_pr_auc_mean": round(best_mean_prauc, 4),
        "cv_pr_auc_std": round(float(np.std(best_fold_scores)), 4),
        "fold_pr_aucs": best_fold_scores,
        "oof_probs": best_oof_probs,
        "default_threshold_05": default_m,
        "tuned_threshold_oof": tuned_m,
        "train_time_sec": round(train_time_sec, 4),
        "predict_time_ms": round(predict_time_ms, 2),
        "grid_size": len(list(ParameterGrid(param_grid))),
    }


def compute_oof_permutation_importance(
    X: np.ndarray,
    y: np.ndarray,
    splits: list[tuple[int, int, np.ndarray, np.ndarray]],
    model_name: str,
    params: dict[str, Any],
    feature_names: list[str],
    random_state: int = 42,
) -> list[dict[str, Any]]:
    """Compute Permutation Importance strictly on validation folds (repeat 0, 5 folds)."""
    rep0_splits = [s for s in splits if s[0] == 0]
    all_means: list[np.ndarray] = []

    for _, fold_idx, tr_idx, va_idx in rep0_splits:
        pipe = build_pipeline(model_name, params, random_state=random_state)
        pipe.fit(X[tr_idx], y[tr_idx])
        perm = permutation_importance(
            pipe,
            X[va_idx],
            y[va_idx],
            scoring="average_precision",
            n_repeats=5,
            random_state=random_state + fold_idx,
            n_jobs=-1,
        )
        all_means.append(perm.importances_mean)

    stacked = np.vstack(all_means)
    mean_imp = np.mean(stacked, axis=0)
    std_imp = np.std(stacked, axis=0)

    return [
        {
            "feature": feature_names[i],
            "importance_mean": round(float(mean_imp[i]), 5),
            "importance_std": round(float(std_imp[i]), 5),
        }
        for i in np.argsort(mean_imp)[::-1]
    ]


def extract_dt_decision_path(
    dt_pipeline: Pipeline, x_row: np.ndarray, feature_names: list[str]
) -> list[str]:
    """Extract human-readable if-then decision path from a fitted DecisionTree pipeline."""
    imputer = dt_pipeline.named_steps["imputer"]
    clf: DecisionTreeClassifier = dt_pipeline.named_steps["clf"]
    x_imp = imputer.transform(x_row.reshape(1, -1))

    tree = clf.tree_
    node_indicator = clf.decision_path(x_imp)
    leaf_id = int(clf.apply(x_imp)[0])
    node_index = node_indicator.indices[
        node_indicator.indptr[0] : node_indicator.indptr[1]
    ]

    rules: list[str] = []
    for node_id in node_index:
        if node_id == leaf_id:
            break
        feat_idx = int(tree.feature[node_id])
        thr = float(tree.threshold[node_id])
        val = float(x_imp[0, feat_idx])
        op = "<=" if val <= thr else ">"
        rules.append(f"{feature_names[feat_idx]} = {val:.2f} ({op} {thr:.2f})")
    return rules


def run_all_experiments(
    train_df: pd.DataFrame,
    holdout_df: pd.DataFrame,
    n_bootstrap: int = 1000,
    random_state: int = 42,
) -> tuple[dict[str, Any], dict[str, dict[str, Any]], str]:
    """Run E0-E5 experiments, Friedman/Wilcoxon-Holm, patient-cluster bootstrap CI, and package models."""
    y_train = train_df["target"].to_numpy(dtype=int)
    groups_train = train_df["unit_id"].to_numpy()
    y_holdout = holdout_df["target"].to_numpy(dtype=int)
    groups_holdout = holdout_df["unit_id"].to_numpy()
    sources_holdout = holdout_df["record_source"].to_numpy()

    splits = get_repeated_stratified_group_splits(
        y_train, groups_train, n_splits=5, n_repeats=3, random_state=random_state
    )

    # --- E0: Trivial Baselines (all-neg & all-pos + prevalence) ---
    train_prev = float(np.mean(y_train))
    holdout_prev = float(np.mean(y_holdout))

    all_neg_tr = compute_classification_metrics(y_train, np.zeros_like(y_train, dtype=float), threshold=0.5)
    all_neg_ho = compute_classification_metrics(y_holdout, np.zeros_like(y_holdout, dtype=float), threshold=0.5)
    all_pos_tr = compute_classification_metrics(y_train, np.ones_like(y_train, dtype=float), threshold=0.5)
    all_pos_ho = compute_classification_metrics(y_holdout, np.ones_like(y_holdout, dtype=float), threshold=0.5)

    e0_baselines = [
        {
            "id": "E0_all_neg",
            "name": "Baseline Trivial All-Negative (Selalu Normal)",
            "cv_pr_auc": all_neg_tr["pr_auc"],
            "holdout_pr_auc": all_neg_ho["pr_auc"],
            "recall": all_neg_ho["recall"],
            "precision": all_neg_ho["precision"],
            "f2": all_neg_ho["f2"],
            "lift": all_neg_ho["lift"],
        },
        {
            "id": "E0_all_pos",
            "name": "Baseline Trivial All-Positive (Selalu Peringatan)",
            "cv_pr_auc": all_pos_tr["pr_auc"],
            "holdout_pr_auc": all_pos_ho["pr_auc"],
            "recall": all_pos_ho["recall"],
            "precision": all_pos_ho["precision"],
            "f2": all_pos_ho["f2"],
            "lift": all_pos_ho["lift"],
        },
        {
            "id": "E0_prevalence",
            "name": "Baseline Prevalensi (No-Skill PR-AUC)",
            "cv_pr_auc": round(train_prev, 4),
            "holdout_pr_auc": round(holdout_prev, 4),
            "recall": 0.0,
            "precision": round(holdout_prev, 4),
            "f2": 0.0,
            "lift": 1.0,
        },
    ]

    # --- E1-E2: 9 Main Combinations (KNN 16, DT 48, GNB 9 x K1, K2, K3) ---
    cv_matrix: list[dict[str, Any]] = []
    fold_scores_map: dict[str, list[float]] = {}
    oof_store: dict[tuple[str, str], dict[str, Any]] = {}
    fitted_dt_by_scenario: dict[str, Pipeline] = {}

    for scenario in ["K1", "K2", "K3"]:
        feat_cols = SCENARIO_FEATURES[scenario]
        X_tr = train_df[feat_cols].to_numpy(dtype=float)

        for model_name in ["KNN", "DecisionTree", "GaussianNB"]:
            res = evaluate_grid_repeated_cv(
                X_tr,
                y_train,
                splits,
                model_name=model_name,
                param_grid=MAIN_PARAM_GRIDS[model_name],
                random_state=random_state,
            )
            key = f"{model_name}_{scenario}"
            fold_scores_map[key] = res["fold_pr_aucs"]
            oof_store[(model_name, scenario)] = res

            cv_matrix.append(
                {
                    "experiment_group": f"E{['K1', 'K2', 'K3'].index(scenario) + 1}_main",
                    "model": model_name,
                    "scenario": scenario,
                    "n_features": len(feat_cols),
                    "grid_size": res["grid_size"],
                    "best_params": res["best_params"],
                    "cv_pr_auc_mean": res["cv_pr_auc_mean"],
                    "cv_pr_auc_std": res["cv_pr_auc_std"],
                    "default_threshold_05": res["default_threshold_05"],
                    "tuned_threshold_oof": res["tuned_threshold_oof"],
                    "train_time_sec": res["train_time_sec"],
                    "predict_time_ms": res["predict_time_ms"],
                    "fold_pr_aucs": res["fold_pr_aucs"],
                }
            )

            if model_name == "DecisionTree":
                dt_pipe = build_pipeline("DecisionTree", res["best_params"], random_state=random_state)
                dt_pipe.fit(X_tr, y_train)
                fitted_dt_by_scenario[scenario] = dt_pipe

    # --- E5a: Reference Models (LogisticRegression, RandomForest on K3) ---
    e5_reference_models: list[dict[str, Any]] = []
    X_tr_k3 = train_df[SCENARIO_FEATURES["K3"]].to_numpy(dtype=float)
    X_ho_k3 = holdout_df[SCENARIO_FEATURES["K3"]].to_numpy(dtype=float)
    ref_fitted: dict[str, tuple[Pipeline, float]] = {}

    for ref_name in ["LogisticRegression", "RandomForest"]:
        res = evaluate_grid_repeated_cv(
            X_tr_k3,
            y_train,
            splits,
            model_name=ref_name,
            param_grid=REFERENCE_PARAM_GRIDS[ref_name],
            random_state=random_state,
        )
        e5_reference_models.append(
            {
                "model": ref_name,
                "scenario": "K3",
                "best_params": res["best_params"],
                "cv_pr_auc": res["cv_pr_auc_mean"],
                "cv_pr_auc_std": res["cv_pr_auc_std"],
                "default_threshold_05": res["default_threshold_05"],
                "tuned_threshold_oof": res["tuned_threshold_oof"],
                "train_time_sec": res["train_time_sec"],
                "predict_time_ms": res["predict_time_ms"],
                "fold_pr_aucs": res["fold_pr_aucs"],
            }
        )
        ref_pipe = build_pipeline(ref_name, res["best_params"], random_state=random_state)
        ref_pipe.fit(X_tr_k3, y_train)
        ref_fitted[ref_name] = (ref_pipe, float(res["tuned_threshold_oof"]["threshold"]))

    # --- Statistical Tests (Friedman + Wilcoxon-Holm across 9 main combinations) ---
    statistical_tests = run_friedman_wilcoxon_holm(fold_scores_map, alpha=0.05)

    # --- E2/E3/E4: Select best main model per scenario, Patient-Cluster Bootstrap, OOF Perm & DT Info ---
    best_packages: dict[str, dict[str, Any]] = {}
    e4_by_scenario: dict[str, Any] = {}
    holdout_bootstrap: list[dict[str, Any]] = []
    e3_per_patient: dict[str, Any] = {}
    e5_record_source_eval: list[dict[str, Any]] = []
    dt_rules_sections: list[str] = []

    for scenario in ["K1", "K2", "K3"]:
        feat_cols = SCENARIO_FEATURES[scenario]
        X_tr = train_df[feat_cols].to_numpy(dtype=float)
        X_ho = holdout_df[feat_cols].to_numpy(dtype=float)

        scen_rows = [r for r in cv_matrix if r["scenario"] == scenario]
        scen_rows.sort(key=lambda r: r["cv_pr_auc_mean"], reverse=True)
        best_row = scen_rows[0]
        best_model_name = best_row["model"]
        best_res = oof_store[(best_model_name, scenario)]
        opt_thr = float(best_res["tuned_threshold_oof"]["threshold"])

        t0 = time.perf_counter()
        best_pipe = build_pipeline(best_model_name, best_row["best_params"], random_state=random_state)
        best_pipe.fit(X_tr, y_train)
        fit_sec = round(time.perf_counter() - t0, 4)

        t1 = time.perf_counter()
        ho_probs = best_pipe.predict_proba(X_ho)[:, 1]
        pred_ms = round((time.perf_counter() - t1) * 1000.0, 2)

        # E3: Patient-cluster bootstrap (1,000 resamples per patient unit) + per-patient variation
        ci_res = bootstrap_holdout_ci(
            y_holdout,
            ho_probs,
            threshold=opt_thr,
            groups=groups_holdout,
            n_bootstrap=n_bootstrap,
            ci_level=0.95,
            random_state=random_state,
        )
        holdout_bootstrap.append(
            {
                "model": best_model_name,
                "scenario": scenario,
                "role": "best_main",
                "threshold_used": opt_thr,
                "train_time_sec": fit_sec,
                "predict_time_ms": pred_ms,
                **ci_res,
            }
        )
        e3_per_patient[scenario] = compute_per_patient_holdout_metrics(
            y_holdout, ho_probs, groups_holdout, sources_holdout, threshold=opt_thr
        )

        # E5c: Electronic vs Paper subgroup evaluation on holdout
        for src, src_lbl in [("electronic", "Pencatat Elektronik"), ("paper", "Catatan Kertas")]:
            mask = sources_holdout == src
            if np.any(mask):
                sm = compute_classification_metrics(y_holdout[mask], ho_probs[mask], threshold=opt_thr)
                e5_record_source_eval.append(
                    {
                        "scenario": scenario,
                        "model": best_model_name,
                        "record_source": src,
                        "label": src_lbl,
                        "n_units": int(len(np.unique(groups_holdout[mask]))),
                        "n_instances": int(mask.sum()),
                        "prevalence": round(float(y_holdout[mask].mean()), 4),
                        **sm,
                    }
                )

        # E4: Threshold sweep (99 points 0.01..0.99) + Validation-Fold (OOF) Permutation Importance
        sweep = build_threshold_sweep(y_train, best_res["oof_probs"])
        perm_list = compute_oof_permutation_importance(
            X_tr,
            y_train,
            splits,
            model_name=best_model_name,
            params=best_row["best_params"],
            feature_names=feat_cols,
            random_state=random_state,
        )

        dt_pipe = fitted_dt_by_scenario[scenario]
        dt_clf: DecisionTreeClassifier = dt_pipe.named_steps["clf"]
        dt_depth = int(dt_clf.get_depth())
        dt_leaves = int(dt_clf.get_n_leaves())
        dt_text = export_text(dt_clf, feature_names=feat_cols, decimals=2)
        dt_rules_sections.append(
            f"=== DECISION TREE RULES — SCENARIO {scenario} ({len(feat_cols)} FITUR | Depth={dt_depth}, Leaves={dt_leaves}) ===\n{dt_text}"
        )

        e4_by_scenario[scenario] = {
            "best_model_name": best_model_name,
            "default_threshold": 0.5,
            "optimal_cv_threshold": opt_thr,
            "constraint_met": bool(best_res["tuned_threshold_oof"]["constraint_met"]),
            "default_metrics": best_res["default_threshold_05"],
            "optimal_metrics": best_res["tuned_threshold_oof"],
            "threshold_sweep": sweep,
            "permutation_importance": perm_list,
            "permutation_scope": "validation_folds_oof",
            "dt_depth": dt_depth,
            "dt_n_leaves": dt_leaves,
            "train_time_sec": fit_sec,
            "predict_time_ms": pred_ms,
            "dt_rules_ref": "artifacts/dt_rules.txt",
        }

        best_packages[scenario] = {
            "scenario": scenario,
            "model_name": best_model_name,
            "best_params": best_row["best_params"],
            "pipeline": best_pipe,
            "feature_names": feat_cols,
            "optimal_threshold": opt_thr,
            "default_threshold": 0.5,
            "train_prevalence": round(train_prev, 4),
            "dt_rule_explainer": dt_pipe,
        }

    # --- E5b: Imputation Strategy Comparison (median vs -1 vs KNNImputer on K2 & K3) ---
    e5_imputation_comparison: list[dict[str, Any]] = []
    for scenario in ["K2", "K3"]:
        feat_cols = SCENARIO_FEATURES[scenario]
        X_tr = train_df[feat_cols].to_numpy(dtype=float)
        best_model_name = best_packages[scenario]["model_name"]
        best_params = best_packages[scenario]["best_params"]

        for imp_key, imp_label in [
            ("median", "Median Imputer"),
            ("constant_neg1", "Constant (-1) Imputer"),
            ("knn", "KNN Imputer (k=5)"),
        ]:
            fold_scores = []
            oof_sum = np.zeros(len(y_train), dtype=float)
            oof_cnt = np.zeros(len(y_train), dtype=float)
            t0 = time.perf_counter()
            for _, _, tr_idx, va_idx in splits:
                pipe = build_pipeline(
                    best_model_name, best_params, random_state=random_state, imputer_type=imp_key
                )
                pipe.fit(X_tr[tr_idx], y_train[tr_idx])
                probs = pipe.predict_proba(X_tr[va_idx])[:, 1]
                fold_scores.append(float(average_precision_score(y_train[va_idx], probs)))
                oof_sum[va_idx] += probs
                oof_cnt[va_idx] += 1.0
            elapsed = round(time.perf_counter() - t0, 3)
            oof_p = oof_sum / np.maximum(oof_cnt, 1.0)
            tuned = find_optimal_oof_threshold(y_train, oof_p, min_precision=0.15)
            e5_imputation_comparison.append(
                {
                    "scenario": scenario,
                    "model": best_model_name,
                    "imputer": imp_key,
                    "label": imp_label,
                    "cv_pr_auc_mean": round(float(np.mean(fold_scores)), 4),
                    "cv_pr_auc_std": round(float(np.std(fold_scores)), 4),
                    "threshold": tuned["threshold"],
                    "recall": tuned["recall"],
                    "precision": tuned["precision"],
                    "f2": tuned["f2"],
                    "cv_time_sec": elapsed,
                }
            )

    # Add E5 reference models to holdout cluster bootstrap table
    for ref_name, (ref_pipe, ref_thr) in ref_fitted.items():
        t1 = time.perf_counter()
        ho_probs = ref_pipe.predict_proba(X_ho_k3)[:, 1]
        pred_ms = round((time.perf_counter() - t1) * 1000.0, 2)
        ci_res = bootstrap_holdout_ci(
            y_holdout,
            ho_probs,
            threshold=ref_thr,
            groups=groups_holdout,
            n_bootstrap=n_bootstrap,
            ci_level=0.95,
            random_state=random_state,
        )
        ref_meta = next(r for r in e5_reference_models if r["model"] == ref_name)
        holdout_bootstrap.append(
            {
                "model": ref_name,
                "scenario": "K3",
                "role": "e5_reference",
                "threshold_used": ref_thr,
                "train_time_sec": ref_meta["train_time_sec"],
                "predict_time_ms": pred_ms,
                **ci_res,
            }
        )

    # --- Per-Algorithm Details (KNN, DecisionTree, GaussianNB x K1/K2/K3) ---
    algorithm_details: dict[str, dict[str, Any]] = {"K1": {}, "K2": {}, "K3": {}}
    for scenario in ["K1", "K2", "K3"]:
        feat_cols = SCENARIO_FEATURES[scenario]
        X_tr = train_df[feat_cols].to_numpy(dtype=float)
        X_ho = holdout_df[feat_cols].to_numpy(dtype=float)
        for model_name in ["KNN", "DecisionTree", "GaussianNB"]:
            row = next(r for r in cv_matrix if r["scenario"] == scenario and r["model"] == model_name)
            opt_thr = float(row["tuned_threshold_oof"]["threshold"])
            pipe = build_pipeline(model_name, row["best_params"], random_state=random_state)
            pipe.fit(X_tr, y_train)
            ho_probs = pipe.predict_proba(X_ho)[:, 1]

            perm_oof = compute_oof_permutation_importance(
                X_tr,
                y_train,
                splits,
                model_name=model_name,
                params=row["best_params"],
                feature_names=feat_cols,
                random_state=random_state,
            )
            algorithm_details[scenario][model_name] = {
                "scenario": scenario,
                "model": model_name,
                "best_params": row["best_params"],
                "cv_pr_auc_mean": row["cv_pr_auc_mean"],
                "cv_pr_auc_std": row["cv_pr_auc_std"],
                "holdout_cm_oof": compute_confusion_matrix_summary(y_holdout, ho_probs, threshold=opt_thr),
                "holdout_cm_05": compute_confusion_matrix_summary(y_holdout, ho_probs, threshold=0.50),
                "permutation_importance_oof": perm_oof,
            }

    experiment_results: dict[str, Any] = {
        "meta": {
            "schema_version": "1.1.0",
            "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "cv_scheme": "RepeatedStratifiedGroupKFold_5fold_x_3repeats_unique",
            "n_folds_total": 15,
            "bootstrap_scheme": "patient_unit_cluster_bootstrap",
            "bootstrap_iterations": n_bootstrap,
            "ci_level": 0.95,
            "threshold_constraint": "precision >= 0.15",
            "smote_used": False,
        },
        "e0_baselines": e0_baselines,
        "cv_matrix": cv_matrix,
        "algorithm_details": algorithm_details,
        "e5_reference_models": e5_reference_models,
        "e5_imputation_comparison": e5_imputation_comparison,
        "e5_record_source_eval": e5_record_source_eval,
        "statistical_tests": statistical_tests,
        "holdout_bootstrap": holdout_bootstrap,
        "e3_per_patient_holdout": e3_per_patient,
        "e4_interpretability": {
            "by_scenario": e4_by_scenario,
        },
    }

    dt_rules_full = "\n\n".join(dt_rules_sections)
    return experiment_results, best_packages, dt_rules_full
