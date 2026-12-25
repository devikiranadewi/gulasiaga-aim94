"""Offline CLI runner to execute audit, feature engineering, E0-E5 CV, and save artifacts/."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import joblib

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from src.data_audit import load_and_audit_data
from src.feature_engineering import (
    FEATURE_DICTIONARY,
    build_feature_dataset,
    compute_eda_train_stats,
)
from src.modeling import run_all_experiments, split_patient_units


def run_pipeline(
    archive_path: Path | None = None,
    artifacts_dir: Path | None = None,
    n_bootstrap: int = 1000,
    random_state: int = 42,
) -> dict[str, Path]:
    """Run complete offline pipeline and write all JSON, TXT, and joblib artifacts."""
    archive_path = archive_path or (PROJECT_ROOT / "data" / "raw" / "diabetes-data.tar.Z")
    artifacts_dir = artifacts_dir or (PROJECT_ROOT / "artifacts")
    models_dir = artifacts_dir / "models"
    models_dir.mkdir(parents=True, exist_ok=True)

    print(f"[1/5] Auditing raw dataset: {archive_path}")
    events_df, audit_report = load_and_audit_data(archive_path)
    print(
        f"      Raw rows={audit_report['raw_rows']} -> Valid rows={audit_report['valid_rows']} "
        f"-> Patient units={audit_report['n_patient_units']}"
    )

    print("[2/5] Building strictly causal (< T) 18-feature dataset (K1/K2/K3)...")
    dataset_df = build_feature_dataset(events_df)
    pos_count = int(dataset_df["target"].sum())
    total_inst = int(len(dataset_df))
    pos_rate = round(pos_count / max(total_inst, 1), 4)
    print(f"      Instances={total_inst}, Positive(<70)={pos_count} ({pos_rate:.2%})")

    print("[3/5] Splitting 52 patient units (Fold 0 SGKF: 42 train / 10 holdout, random_state=42)...")
    train_df, holdout_df, split_info = split_patient_units(
        dataset_df, random_state=random_state
    )
    print(
        f"      Train: {split_info['train_units']} units ({split_info['train_instances']} inst) | "
        f"Holdout: {split_info['holdout_units']} units ({split_info['holdout_instances']} inst)"
    )

    # Enrich audit_summary.json with funnel, target_summary, split_summary, unit stats & dictionary
    unit_inst_stats = (
        dataset_df.groupby("unit_id")
        .agg(instances=("target", "size"), positive_rate=("target", "mean"))
        .to_dict(orient="index")
    )
    train_set = set(split_info["train_unit_ids"])
    for u in audit_report["patient_units"]:
        uid = u["unit_id"]
        u["split"] = "train" if uid in train_set else "holdout"
        st = unit_inst_stats.get(uid, {"instances": 0, "positive_rate": 0.0})
        u["instances"] = int(st["instances"])
        u["positive_rate"] = round(float(st["positive_rate"]), 4)

    audit_summary = {
        "meta": audit_report["meta"],
        "valid_breakdown": audit_report["valid_breakdown"],
        "funnel": [
            {
                "stage": "raw_rows",
                "label": "Baris Mentah Arsip",
                "count": audit_report["raw_rows"],
                "pct_of_raw": 100.0,
            },
            {
                "stage": "valid_rows",
                "label": "Baris Valid Pasca Audit",
                "count": audit_report["valid_rows"],
                "pct_of_raw": round(audit_report["valid_rows"] / audit_report["raw_rows"] * 100.0, 2),
            },
            {
                "stage": "patient_units",
                "label": "Unit Pasien Terkonsolidasi",
                "count": audit_report["n_patient_units"],
                "pct_of_raw": None,
            },
            {
                "stage": "labeled_instances",
                "label": "Instance Berlabel (< T)",
                "count": total_inst,
                "pct_of_raw": None,
            },
        ],
        "target_summary": {
            "total_instances": total_inst,
            "positive_count": pos_count,
            "negative_count": total_inst - pos_count,
            "positive_rate": pos_rate,
        },
        "split_summary": split_info,
        "audit_findings": audit_report["audit_findings"],
        "patient_units": audit_report["patient_units"],
        "feature_dictionary": FEATURE_DICTIONARY,
    }

    print("[4/5] Computing train-only EDA stats (42 units)...")
    eda_train_stats = compute_eda_train_stats(train_df)

    print("[5/5] Running E0-E5 experiments (Repeated Stratified Group 5-Fold x 3 + 1000x Bootstrap)...")
    experiment_results, best_packages, dt_rules_txt = run_all_experiments(
        train_df, holdout_df, n_bootstrap=n_bootstrap, random_state=random_state
    )

    # Save artifacts
    paths = {
        "audit_summary": artifacts_dir / "audit_summary.json",
        "eda_train_stats": artifacts_dir / "eda_train_stats.json",
        "experiment_results": artifacts_dir / "experiment_results.json",
        "dt_rules": artifacts_dir / "dt_rules.txt",
    }

    paths["audit_summary"].write_text(
        json.dumps(audit_summary, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    paths["eda_train_stats"].write_text(
        json.dumps(eda_train_stats, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    paths["experiment_results"].write_text(
        json.dumps(experiment_results, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    paths["dt_rules"].write_text(dt_rules_txt, encoding="utf-8")

    for scen, pkg in best_packages.items():
        mpath = models_dir / f"best_{scen.lower()}.joblib"
        joblib.dump(pkg, mpath, compress=3)
        paths[f"model_{scen.lower()}"] = mpath

    print("All artifacts generated successfully:")
    for k, p in paths.items():
        print(f"  - {k}: {p}")
    return paths


if __name__ == "__main__":
    run_pipeline()
