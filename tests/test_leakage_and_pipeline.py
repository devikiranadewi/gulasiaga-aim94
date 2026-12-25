"""Strict integration tests for exact Fold-0 split (10,128 / 2,596), 15 unique CV folds, and exact grids."""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pytest
from sklearn.model_selection import ParameterGrid

from src.data_audit import load_and_audit_data
from src.evaluation import find_optimal_oof_threshold
from src.feature_engineering import SCENARIO_FEATURES, build_feature_dataset, compute_eda_train_stats
from src.modeling import (
    MAIN_PARAM_GRIDS,
    build_pipeline,
    get_repeated_stratified_group_splits,
    split_patient_units,
)

PROJECT_ROOT = Path(__file__).resolve().parent.parent
ARCHIVE_PATH = PROJECT_ROOT / "data" / "raw" / "diabetes-data.tar.Z"


@pytest.fixture(scope="module")
def split_data():
    events_df, _ = load_and_audit_data(ARCHIVE_PATH)
    dataset_df = build_feature_dataset(events_df)
    train_df, holdout_df, split_info = split_patient_units(dataset_df, random_state=42)
    return train_df, holdout_df, split_info


def test_exact_proposal_patient_unit_split_42_10_zero_leakage(split_data):
    train_df, holdout_df, split_info = split_data
    assert split_info["train_units"] == 42
    assert split_info["holdout_units"] == 10
    assert split_info["train_instances"] == 10128
    assert split_info["holdout_instances"] == 2596
    assert split_info["overlap_units"] == 0
    assert len(set(train_df["unit_id"]) & set(holdout_df["unit_id"])) == 0


def test_repeated_stratified_group_cv_15_unique_folds_no_repeat_duplication(split_data):
    train_df, _, _ = split_data
    y = train_df["target"].to_numpy(dtype=int)
    groups = train_df["unit_id"].to_numpy()
    splits = get_repeated_stratified_group_splits(y, groups, n_splits=5, n_repeats=3, random_state=42)
    assert len(splits) == 15

    val_unit_sets = []
    repeat_partitions: dict[int, set[frozenset[str]]] = {0: set(), 1: set(), 2: set()}
    for rep, fold_idx, tr_idx, va_idx in splits:
        tr_units = set(groups[tr_idx])
        va_units = set(groups[va_idx])
        assert len(tr_units & va_units) == 0, f"Leakage in rep={rep}, fold={fold_idx}"
        assert len(np.unique(y[va_idx])) == 2
        val_unit_sets.append(frozenset(va_units))
        repeat_partitions[rep].add(frozenset(va_units))

    # All 3 repeats must produce distinct partitions (no duplicate repeat)
    assert repeat_partitions[0] != repeat_partitions[1]
    assert repeat_partitions[0] != repeat_partitions[2]
    assert repeat_partitions[1] != repeat_partitions[2]
    assert len(set(val_unit_sets)) == 15


def test_exact_proposal_hyperparameter_grid_sizes():
    assert len(list(ParameterGrid(MAIN_PARAM_GRIDS["KNN"]))) == 16
    assert len(list(ParameterGrid(MAIN_PARAM_GRIDS["DecisionTree"]))) == 48
    assert len(list(ParameterGrid(MAIN_PARAM_GRIDS["GaussianNB"]))) == 9


def test_eda_train_only_guard(split_data):
    train_df, _, _ = split_data
    eda = compute_eda_train_stats(train_df)
    guard = eda["meta"]["leakage_guard"]
    assert guard["scope"] == "train_only"
    assert guard["n_units"] == 42
    assert guard["holdout_excluded"] is True


def test_pipeline_no_smote_and_oof_threshold(split_data):
    train_df, _, _ = split_data
    X = train_df[SCENARIO_FEATURES["K1"]].to_numpy(dtype=float)
    y = train_df["target"].to_numpy(dtype=int)

    pipe = build_pipeline(
        "DecisionTree",
        {"max_depth": 5, "min_samples_leaf": 50, "criterion": "gini", "class_weight": "balanced"},
    )
    step_names = [name for name, _ in pipe.steps]
    assert all("smote" not in s.lower() for s in step_names)

    pipe.fit(X, y)
    probs = pipe.predict_proba(X)[:, 1]
    thr_res = find_optimal_oof_threshold(y, probs, min_precision=0.15)
    assert 0.01 <= thr_res["threshold"] <= 0.99
    if thr_res["constraint_met"]:
        assert thr_res["precision"] >= 0.15
