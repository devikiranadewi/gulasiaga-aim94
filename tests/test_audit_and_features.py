"""Strict unit tests verifying exact proposal UTSDM2026 audit counts, 52 units, 12,724 instances & < T."""

from __future__ import annotations

from pathlib import Path

import pytest

from src.data_audit import MEAL_EXERCISE_CODES, load_and_audit_data
from src.feature_engineering import (
    FEATURE_DICTIONARY,
    SCENARIO_FEATURES,
    build_feature_dataset,
)

PROJECT_ROOT = Path(__file__).resolve().parent.parent
ARCHIVE_PATH = PROJECT_ROOT / "data" / "raw" / "diabetes-data.tar.Z"


@pytest.fixture(scope="module")
def audited_and_fe():
    events_df, audit_report = load_and_audit_data(ARCHIVE_PATH)
    dataset_df = build_feature_dataset(events_df)
    return events_df, audit_report, dataset_df


def test_exact_proposal_audit_counts_and_52_units(audited_and_fe):
    events_df, audit_report, _ = audited_and_fe
    assert audit_report["raw_rows"] == 29330
    assert audit_report["n_source_files"] == 70
    assert audit_report["n_patient_units"] == 52
    assert events_df["unit_id"].nunique() == 52
    assert audit_report["valid_rows"] == 27377

    bd = audit_report["valid_breakdown"]
    assert bd["glucose_rows"] == 12776
    assert bd["insulin_rows"] == 13516
    assert bd["other_rows"] == 1085

    by_code = {f["code"]: f["affected_rows"] for f in audit_report["audit_findings"]}
    assert by_code["AUD-01"] == 45     # invalid dates
    assert by_code["AUD-02"] == 154    # undocumented codes (0, 4, 36, 56)
    assert by_code["AUD-03"] == 1      # unparseable value ("0'''")
    assert by_code["AUD-04"] == 7      # "0Hi"/"0Lo" recoded to 600 & 20
    assert by_code["AUD-05"] == 3      # BG outside [20, 600]
    assert by_code["AUD-06"] == 9      # insulin > 100
    assert by_code["AUD-07"] == 1741   # exact duplicates removed


def test_feature_dictionary_cumulative_counts_and_code66_excluded():
    assert len(FEATURE_DICTIONARY) == 18
    assert len(SCENARIO_FEATURES["K1"]) == 3
    assert len(SCENARIO_FEATURES["K2"]) == 10
    assert len(SCENARIO_FEATURES["K3"]) == 18
    assert set(SCENARIO_FEATURES["K1"]).issubset(SCENARIO_FEATURES["K2"])
    assert set(SCENARIO_FEATURES["K2"]).issubset(SCENARIO_FEATURES["K3"])
    assert 66 not in MEAL_EXERCISE_CODES


def test_exact_instances_12724_and_strict_less_than_T_causality(audited_and_fe):
    _, _, dataset_df = audited_and_fe
    assert len(dataset_df) == 12724
    assert int(dataset_df["target"].sum()) == 1442
    assert int((dataset_df["target"] == 0).sum()) == 11282
    assert round(float(dataset_df["target"].mean()), 4) == 0.1133

    # Strict temporal causality & 24h cap on hours_since_last_bg
    assert (dataset_df["last_prior_bg_ts"] < dataset_df["timestamp"]).all()
    assert (dataset_df["hours_since_last_bg"] > 0).all()
    assert (dataset_df["hours_since_last_bg"] <= 24.0).all()

    for col in SCENARIO_FEATURES["K3"]:
        assert col in dataset_df.columns
