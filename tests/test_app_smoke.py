"""Smoke tests for generated artifacts/, proposal JSON contracts, and joblib model inference."""

from __future__ import annotations

import json
from pathlib import Path

import joblib
import numpy as np
import pytest

from src.modeling import extract_dt_decision_path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
ARTIFACTS_DIR = PROJECT_ROOT / "artifacts"


@pytest.mark.parametrize(
    "filename",
    ["audit_summary.json", "eda_train_stats.json", "experiment_results.json", "dt_rules.txt"],
)
def test_artifact_files_exist(filename):
    path = ARTIFACTS_DIR / filename
    assert path.exists(), f"Missing artifact: {path}"
    assert path.stat().st_size > 0


def test_json_contracts_structure():
    audit = json.loads((ARTIFACTS_DIR / "audit_summary.json").read_text(encoding="utf-8"))
    assert audit["funnel"][1]["count"] == 27377
    assert audit["funnel"][2]["count"] == 52
    assert audit["funnel"][3]["count"] == 12724
    assert audit["target_summary"]["positive_count"] == 1442
    assert audit["split_summary"]["train_units"] == 42
    assert audit["split_summary"]["holdout_units"] == 10
    assert audit["split_summary"]["train_instances"] == 10128
    assert audit["split_summary"]["holdout_instances"] == 2596
    assert audit["split_summary"]["overlap_units"] == 0
    assert len(audit["feature_dictionary"]) == 18

    eda = json.loads((ARTIFACTS_DIR / "eda_train_stats.json").read_text(encoding="utf-8"))
    assert eda["meta"]["leakage_guard"]["holdout_excluded"] is True
    assert eda["meta"]["leakage_guard"]["n_units"] == 42
    assert len(eda["glucose_by_hour"]) > 0

    exp = json.loads((ARTIFACTS_DIR / "experiment_results.json").read_text(encoding="utf-8"))
    assert exp["meta"]["smote_used"] is False
    assert exp["meta"]["bootstrap_iterations"] == 1000
    assert exp["meta"]["bootstrap_scheme"] == "patient_unit_cluster_bootstrap"

    e0_ids = {b["id"] for b in exp["e0_baselines"]}
    assert {"E0_all_neg", "E0_all_pos", "E0_prevalence"}.issubset(e0_ids)
    assert len(exp["cv_matrix"]) == 9
    assert "algorithm_details" in exp
    for scen in ["K1", "K2", "K3"]:
        assert scen in exp["algorithm_details"]
        for algo in ["KNN", "DecisionTree", "GaussianNB"]:
            ad = exp["algorithm_details"][scen][algo]
            for cm_key in ("holdout_cm_oof", "holdout_cm_05"):
                cm = ad[cm_key]
                assert cm["tp"] + cm["fp"] + cm["tn"] + cm["fn"] == 2596
            assert len(ad["permutation_importance_oof"]) >= 3
    assert len(exp["e5_reference_models"]) == 2
    assert len(exp["e5_imputation_comparison"]) == 6
    assert len(exp["e5_record_source_eval"]) >= 6
    assert "friedman" in exp["statistical_tests"]
    assert "wilcoxon_holm" in exp["statistical_tests"]
    assert len(exp["holdout_bootstrap"]) == 5

    for scen in ["K1", "K2", "K3"]:
        assert scen in exp["e4_interpretability"]["by_scenario"]
        sdata = exp["e4_interpretability"]["by_scenario"][scen]
        assert sdata["permutation_scope"] == "validation_folds_oof"
        assert sdata["dt_depth"] >= 1
        assert sdata["dt_n_leaves"] >= 2
        assert sdata["train_time_sec"] >= 0.0
        sweep = sdata["threshold_sweep"]
        assert len(sweep) == 99
        assert sweep[0]["threshold"] == 0.01
        assert sweep[-1]["threshold"] == 0.99
        assert len(exp["e3_per_patient_holdout"][scen]["per_unit"]) == 10


@pytest.mark.parametrize("scenario,expected_n", [("K1", 3), ("K2", 10), ("K3", 18)])
def test_joblib_model_packages_inference(scenario, expected_n):
    path = ARTIFACTS_DIR / "models" / f"best_{scenario.lower()}.joblib"
    assert path.exists(), f"Missing model package: {path}"
    pkg = joblib.load(path)
    assert pkg["scenario"] == scenario
    assert len(pkg["feature_names"]) == expected_n
    assert 0.01 <= pkg["optimal_threshold"] <= 0.99

    x_sample = np.full((1, expected_n), 100.0, dtype=float)
    prob = float(pkg["pipeline"].predict_proba(x_sample)[0, 1])
    assert 0.0 <= prob <= 1.0

    rules = extract_dt_decision_path(pkg["dt_rule_explainer"], x_sample[0], pkg["feature_names"])
    assert isinstance(rules, list)
