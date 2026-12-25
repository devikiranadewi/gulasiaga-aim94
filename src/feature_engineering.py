"""Strict < T feature engineering (K1=3, K2=10, K3=18) and train-only EDA stats."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import numpy as np
import pandas as pd

from src.data_audit import BG_CODES, INSULIN_CODES, MEAL_EXERCISE_CODES

MEASUREMENT_CODE_LABELS: dict[int, str] = {
    48: "Unspecified (48)",
    57: "Unspecified (57)",
    58: "Pre-breakfast",
    59: "Post-breakfast",
    60: "Pre-lunch",
    61: "Post-lunch",
    62: "Pre-supper",
    63: "Post-supper",
    64: "Pre-snack",
}

FEATURE_DICTIONARY: list[dict[str, Any]] = [
    # K1 (3 fitur)
    {
        "name": "bg_last",
        "scenario_min": "K1",
        "order": 1,
        "dtype": "float",
        "unit": "mg/dL",
        "window": "kejadian BG terakhir < T",
        "description": "Nilai glukosa darah terakhir yang tercatat ketat sebelum waktu prediksi T.",
        "ui_min": 20.0,
        "ui_max": 500.0,
        "ui_default": 120.0,
    },
    {
        "name": "meas_code",
        "scenario_min": "K1",
        "order": 2,
        "dtype": "int",
        "unit": "kode UCI",
        "window": "konteks jadwal pada T",
        "description": "Kode jenis pengukuran glukosa (mis. 58 Pre-breakfast, 60 Pre-lunch, 62 Pre-supper).",
        "ui_min": 48.0,
        "ui_max": 64.0,
        "ui_default": 58.0,
    },
    {
        "name": "hour_of_day",
        "scenario_min": "K1",
        "order": 3,
        "dtype": "int",
        "unit": "jam (0-23)",
        "window": "waktu prediksi T",
        "description": "Jam dalam sehari (0–23) saat pengukuran glukosa target T dilakukan.",
        "ui_min": 0.0,
        "ui_max": 23.0,
        "ui_default": 8.0,
    },
    # K2 (+7 = 10 fitur)
    {
        "name": "hours_since_last_bg",
        "scenario_min": "K2",
        "order": 4,
        "dtype": "float",
        "unit": "jam (cap 24)",
        "window": "min(T - t_bg_last, 24 jam)",
        "description": "Jarak waktu dalam jam sejak pengukuran glukosa terakhir sebelum T, dibatasi maksimum 24 jam.",
        "ui_min": 0.1,
        "ui_max": 24.0,
        "ui_default": 4.0,
    },
    {
        "name": "bg_delta_last",
        "scenario_min": "K2",
        "order": 5,
        "dtype": "float",
        "unit": "mg/dL",
        "window": "2 BG terakhir < T",
        "description": "Selisih antara BG terakhir dengan BG sebelumnya (bg_last - bg_prev2).",
        "ui_min": -300.0,
        "ui_max": 300.0,
        "ui_default": -15.0,
    },
    {
        "name": "bg_rate_per_hour",
        "scenario_min": "K2",
        "order": 6,
        "dtype": "float",
        "unit": "mg/dL/jam",
        "window": "2 BG terakhir < T",
        "description": "Laju perubahan glukosa per jam antara dua pengukuran terakhir sebelum T.",
        "ui_min": -150.0,
        "ui_max": 150.0,
        "ui_default": -3.5,
    },
    {
        "name": "bg_mean_24h",
        "scenario_min": "K2",
        "order": 7,
        "dtype": "float",
        "unit": "mg/dL",
        "window": "[T - 24 jam, T)",
        "description": "Rata-rata nilai glukosa darah dalam 24 jam terakhir sebelum T.",
        "ui_min": 30.0,
        "ui_max": 450.0,
        "ui_default": 135.0,
    },
    {
        "name": "bg_std_24h",
        "scenario_min": "K2",
        "order": 8,
        "dtype": "float",
        "unit": "mg/dL",
        "window": "[T - 24 jam, T)",
        "description": "Standar deviasi glukosa darah dalam 24 jam terakhir sebelum T (variabilitas glikemik).",
        "ui_min": 0.0,
        "ui_max": 200.0,
        "ui_default": 32.0,
    },
    {
        "name": "bg_min_24h",
        "scenario_min": "K2",
        "order": 9,
        "dtype": "float",
        "unit": "mg/dL",
        "window": "[T - 24 jam, T)",
        "description": "Nilai glukosa darah minimum dalam 24 jam terakhir sebelum T.",
        "ui_min": 20.0,
        "ui_max": 400.0,
        "ui_default": 92.0,
    },
    {
        "name": "bg_max_24h",
        "scenario_min": "K2",
        "order": 10,
        "dtype": "float",
        "unit": "mg/dL",
        "window": "[T - 24 jam, T)",
        "description": "Nilai glukosa darah maksimum dalam 24 jam terakhir sebelum T.",
        "ui_min": 40.0,
        "ui_max": 500.0,
        "ui_default": 195.0,
    },
    # K3 (+8 = 18 fitur)
    {
        "name": "bg_count_24h",
        "scenario_min": "K3",
        "order": 11,
        "dtype": "int",
        "unit": "kali",
        "window": "[T - 24 jam, T)",
        "description": "Frekuensi pengukuran glukosa darah dalam 24 jam terakhir sebelum T.",
        "ui_min": 0.0,
        "ui_max": 20.0,
        "ui_default": 4.0,
    },
    {
        "name": "hypo_count_24h",
        "scenario_min": "K3",
        "order": 12,
        "dtype": "int",
        "unit": "kali",
        "window": "[T - 24 jam, T)",
        "description": "Jumlah episode glukosa < 70 mg/dL dalam 24 jam terakhir sebelum T.",
        "ui_min": 0.0,
        "ui_max": 10.0,
        "ui_default": 0.0,
    },
    {
        "name": "hypo_symptom_24h",
        "scenario_min": "K3",
        "order": 13,
        "dtype": "int",
        "unit": "kali",
        "window": "[T - 24 jam, T)",
        "description": "Jumlah catatan gejala hipoglikemia (kode 65) dalam 24 jam terakhir sebelum T.",
        "ui_min": 0.0,
        "ui_max": 10.0,
        "ui_default": 0.0,
    },
    {
        "name": "insulin_reg_24h",
        "scenario_min": "K3",
        "order": 14,
        "dtype": "float",
        "unit": "unit",
        "window": "[T - 24 jam, T)",
        "description": "Total dosis insulin Regular (kode 33) dalam 24 jam terakhir sebelum T.",
        "ui_min": 0.0,
        "ui_max": 120.0,
        "ui_default": 14.0,
    },
    {
        "name": "insulin_nph_24h",
        "scenario_min": "K3",
        "order": 15,
        "dtype": "float",
        "unit": "unit",
        "window": "[T - 24 jam, T)",
        "description": "Total dosis insulin NPH (kode 34) dalam 24 jam terakhir sebelum T.",
        "ui_min": 0.0,
        "ui_max": 120.0,
        "ui_default": 20.0,
    },
    {
        "name": "insulin_ultralente_24h",
        "scenario_min": "K3",
        "order": 16,
        "dtype": "float",
        "unit": "unit",
        "window": "[T - 24 jam, T)",
        "description": "Total dosis insulin UltraLente (kode 35) dalam 24 jam terakhir sebelum T.",
        "ui_min": 0.0,
        "ui_max": 120.0,
        "ui_default": 0.0,
    },
    {
        "name": "hours_since_last_insulin",
        "scenario_min": "K3",
        "order": 17,
        "dtype": "float",
        "unit": "jam",
        "window": "T - t_insulin_last (< T)",
        "description": "Jarak waktu dalam jam sejak pemberian dosis insulin terakhir sebelum T.",
        "ui_min": 0.0,
        "ui_max": 168.0,
        "ui_default": 5.0,
    },
    {
        "name": "meal_exercise_events_24h",
        "scenario_min": "K3",
        "order": 18,
        "dtype": "int",
        "unit": "kejadian",
        "window": "[T - 24 jam, T)",
        "description": "Jumlah catatan makan tidak biasa atau aktivitas olahraga (kode 67–71; kode 66 dibuang) dalam 24 jam sebelum T.",
        "ui_min": 0.0,
        "ui_max": 15.0,
        "ui_default": 1.0,
    },
]

SCENARIO_FEATURES: dict[str, list[str]] = {
    "K1": [f["name"] for f in FEATURE_DICTIONARY if f["scenario_min"] == "K1"],
    "K2": [f["name"] for f in FEATURE_DICTIONARY if f["scenario_min"] in {"K1", "K2"}],
    "K3": [f["name"] for f in FEATURE_DICTIONARY],
}


def build_feature_dataset(events_df: pd.DataFrame) -> pd.DataFrame:
    """Construct labeled prediction instances using strictly causal (< T) features.

    Every blood glucose measurement at timestamp T (for a patient unit that has at
    least one prior blood glucose measurement strictly before T) becomes one instance:
      - target = 1 if bg_value_at_T < 70.0 else 0
      - all 18 features are computed solely from events with event_timestamp < T.
    """
    records: list[dict[str, Any]] = []
    sec_24h = 24 * 3600.0

    for unit_id, udf in events_df.groupby("unit_id", sort=True):
        udf = udf.sort_values(["timestamp", "code"]).reset_index(drop=True)
        record_source = str(udf["record_source"].iloc[0])

        ts_sec = udf["timestamp"].astype("int64").to_numpy() / 1e9
        codes = udf["code"].to_numpy(dtype=np.int64)
        vals = udf["value"].to_numpy(dtype=np.float64)
        hours = udf["timestamp"].dt.hour.to_numpy(dtype=np.int64)

        is_bg = np.isin(codes, list(BG_CODES))
        is_ins = np.isin(codes, list(INSULIN_CODES))
        is_meal_ex = np.isin(codes, list(MEAL_EXERCISE_CODES))

        bg_idx = np.where(is_bg)[0]
        ins_idx = np.where(is_ins)[0]
        sym_idx = np.where(codes == 65)[0]
        me_idx = np.where(is_meal_ex)[0]

        bg_ts = ts_sec[bg_idx]
        bg_vals = vals[bg_idx]
        ins_ts = ts_sec[ins_idx]
        ins_codes = codes[ins_idx]
        ins_vals = vals[ins_idx]
        sym_ts = ts_sec[sym_idx]
        me_ts = ts_sec[me_idx]

        for pos_in_bg, row_i in enumerate(bg_idx):
            t_cur = ts_sec[row_i]
            # Strictly < T pointer in bg_ts
            bg_end = int(np.searchsorted(bg_ts, t_cur, side="left"))
            if bg_end == 0:
                continue  # No prior BG measurement strictly before T

            target_bg = float(vals[row_i])
            target = 1 if target_bg < 70.0 else 0

            # Last prior BG (< T), capped at 24 hours per proposal Bab 3d
            last_bg = float(bg_vals[bg_end - 1])
            last_bg_t = float(bg_ts[bg_end - 1])
            hours_since_last_bg = min((t_cur - last_bg_t) / 3600.0, 24.0)

            # Delta & rate from last two prior BG (< T)
            if bg_end >= 2:
                prev2_bg = float(bg_vals[bg_end - 2])
                prev2_t = float(bg_ts[bg_end - 2])
                bg_delta_last = last_bg - prev2_bg
                dt_h = (last_bg_t - prev2_t) / 3600.0
                bg_rate_per_hour = bg_delta_last / dt_h if dt_h > 0 else np.nan
            else:
                bg_delta_last = np.nan
                bg_rate_per_hour = np.nan

            # 24h BG window: [T - 24h, T)
            t_24_start = t_cur - sec_24h
            bg_start = int(np.searchsorted(bg_ts, t_24_start, side="left"))
            win_bg = bg_vals[bg_start:bg_end]
            bg_count_24h = int(len(win_bg))
            if bg_count_24h > 0:
                bg_mean_24h = float(np.mean(win_bg))
                bg_min_24h = float(np.min(win_bg))
                bg_max_24h = float(np.max(win_bg))
                bg_std_24h = float(np.std(win_bg, ddof=1)) if bg_count_24h >= 2 else np.nan
                hypo_count_24h = int(np.sum(win_bg < 70.0))
            else:
                bg_mean_24h = np.nan
                bg_std_24h = np.nan
                bg_min_24h = np.nan
                bg_max_24h = np.nan
                hypo_count_24h = 0

            # 24h Insulin window: [T - 24h, T)
            ins_end = int(np.searchsorted(ins_ts, t_cur, side="left"))
            ins_start = int(np.searchsorted(ins_ts, t_24_start, side="left"))
            if ins_end > 0:
                hours_since_last_insulin = (t_cur - float(ins_ts[ins_end - 1])) / 3600.0
            else:
                hours_since_last_insulin = np.nan

            if ins_end > ins_start:
                w_codes = ins_codes[ins_start:ins_end]
                w_vals = ins_vals[ins_start:ins_end]
                insulin_reg_24h = float(np.sum(w_vals[w_codes == 33]))
                insulin_nph_24h = float(np.sum(w_vals[w_codes == 34]))
                insulin_ultralente_24h = float(np.sum(w_vals[w_codes == 35]))
            else:
                insulin_reg_24h = np.nan
                insulin_nph_24h = np.nan
                insulin_ultralente_24h = np.nan

            # 24h Hypo symptoms (code 65) & meal/exercise events (codes 66-71)
            sym_end = int(np.searchsorted(sym_ts, t_cur, side="left"))
            sym_start = int(np.searchsorted(sym_ts, t_24_start, side="left"))
            hypo_symptom_24h = int(sym_end - sym_start)

            me_end = int(np.searchsorted(me_ts, t_cur, side="left"))
            me_start = int(np.searchsorted(me_ts, t_24_start, side="left"))
            meal_exercise_events_24h = int(me_end - me_start)

            records.append(
                {
                    "unit_id": unit_id,
                    "timestamp": udf["timestamp"].iloc[row_i],
                    "record_source": record_source,
                    "target_bg": target_bg,
                    "target": target,
                    "last_prior_bg_ts": pd.Timestamp(last_bg_t, unit="s"),
                    # K1 (3)
                    "bg_last": last_bg,
                    "meas_code": int(codes[row_i]),
                    "hour_of_day": int(hours[row_i]),
                    # K2 (+7 = 10)
                    "hours_since_last_bg": float(hours_since_last_bg),
                    "bg_delta_last": bg_delta_last,
                    "bg_rate_per_hour": bg_rate_per_hour,
                    "bg_mean_24h": bg_mean_24h,
                    "bg_std_24h": bg_std_24h,
                    "bg_min_24h": bg_min_24h,
                    "bg_max_24h": bg_max_24h,
                    # K3 (+8 = 18)
                    "bg_count_24h": bg_count_24h,
                    "hypo_count_24h": hypo_count_24h,
                    "hypo_symptom_24h": hypo_symptom_24h,
                    "insulin_reg_24h": insulin_reg_24h,
                    "insulin_nph_24h": insulin_nph_24h,
                    "insulin_ultralente_24h": insulin_ultralente_24h,
                    "hours_since_last_insulin": hours_since_last_insulin,
                    "meal_exercise_events_24h": meal_exercise_events_24h,
                }
            )

    df = pd.DataFrame(records)
    return df


def compute_eda_train_stats(train_df: pd.DataFrame) -> dict[str, Any]:
    """Compute EDA summary statistics strictly on the 42 training patient units."""
    n_units = int(train_df["unit_id"].nunique())
    n_inst = int(len(train_df))
    pos_count = int(train_df["target"].sum())
    neg_count = n_inst - pos_count
    pos_rate = float(pos_count / max(n_inst, 1))

    q25_bg, med_bg, q75_bg = np.percentile(train_df["target_bg"], [25, 50, 75])

    unit_sources = train_df.groupby("unit_id")["record_source"].first()
    elec_units = int((unit_sources == "electronic").sum())
    paper_units = int((unit_sources == "paper").sum())
    elec_ratio = float(elec_units / max(n_units, 1))

    # Missingness 24h features
    miss_features = [
        ("bg_mean_24h", "K2"),
        ("bg_std_24h", "K2"),
        ("bg_min_24h", "K2"),
        ("bg_max_24h", "K2"),
        ("bg_rate_per_hour", "K2"),
        ("insulin_reg_24h", "K3"),
        ("insulin_nph_24h", "K3"),
        ("insulin_ultralente_24h", "K3"),
        ("hours_since_last_insulin", "K3"),
    ]
    missingness_24h = []
    for feat, scen in miss_features:
        pct = float(train_df[feat].isna().mean() * 100.0)
        missingness_24h.append(
            {"feature": feat, "scenario": scen, "missing_pct": round(pct, 2)}
        )
    mean_missing_24h_pct = float(np.mean([m["missing_pct"] for m in missingness_24h]))

    # Glucose by hour (0-23)
    glucose_by_hour = []
    for hr in range(24):
        sub = train_df[train_df["hour_of_day"] == hr]
        if len(sub) == 0:
            continue
        q25, med, q75 = np.percentile(sub["target_bg"], [25, 50, 75])
        glucose_by_hour.append(
            {
                "hour": int(hr),
                "count": int(len(sub)),
                "q25": round(float(q25), 1),
                "median": round(float(med), 1),
                "q75": round(float(q75), 1),
                "hypo_rate": round(float(sub["target"].mean()), 4),
            }
        )

    # Glucose by measurement type
    glucose_by_meas = []
    for code, label in sorted(MEASUREMENT_CODE_LABELS.items()):
        sub = train_df[train_df["meas_code"] == code]
        if len(sub) == 0:
            continue
        q05, q25, med, q75, q95 = np.percentile(sub["target_bg"], [5, 25, 50, 75, 95])
        glucose_by_meas.append(
            {
                "code": int(code),
                "label": label,
                "count": int(len(sub)),
                "min_whisker": round(float(q05), 1),
                "q25": round(float(q25), 1),
                "median": round(float(med), 1),
                "q75": round(float(q75), 1),
                "max_whisker": round(float(q95), 1),
                "hypo_rate": round(float(sub["target"].mean()), 4),
            }
        )

    # Record source breakdown
    record_source_breakdown = []
    for src, lbl in [("electronic", "Pencatat Elektronik"), ("paper", "Catatan Kertas")]:
        sub = train_df[train_df["record_source"] == src]
        record_source_breakdown.append(
            {
                "source": src,
                "label": lbl,
                "n_units": int(sub["unit_id"].nunique()),
                "n_instances": int(len(sub)),
                "hypo_rate": round(float(sub["target"].mean()), 4) if len(sub) else 0.0,
            }
        )

    return {
        "meta": {
            "schema_version": "1.0.0",
            "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "leakage_guard": {
                "scope": "train_only",
                "n_units": n_units,
                "holdout_excluded": True,
            },
        },
        "kpi": {
            "train_instances": n_inst,
            "train_positive_rate": round(pos_rate, 4),
            "median_bg_mg_dl": round(float(med_bg), 1),
            "iqr_bg_mg_dl": [round(float(q25_bg), 1), round(float(q75_bg), 1)],
            "electronic_unit_ratio": round(elec_ratio, 4),
            "mean_missing_24h_pct": round(mean_missing_24h_pct, 2),
        },
        "target_distribution": [
            {
                "label": "Normoglikemia (>= 70 mg/dL)",
                "class_id": 0,
                "count": neg_count,
                "pct": round(neg_count / max(n_inst, 1) * 100.0, 2),
            },
            {
                "label": "Hipoglikemia (< 70 mg/dL)",
                "class_id": 1,
                "count": pos_count,
                "pct": round(pos_count / max(n_inst, 1) * 100.0, 2),
            },
        ],
        "glucose_by_hour": glucose_by_hour,
        "glucose_by_measurement_type": glucose_by_meas,
        "record_source_breakdown": record_source_breakdown,
        "missingness_24h": missingness_24h,
        "editorial_notes": [
            "Seluruh visualisasi dan statistik EDA dihitung murni pada 42 unit pasien latih; 10 unit holdout dikunci penuh untuk mencegah kebocoran informasi.",
            "Catatan kertas menggunakan slot jam logis tetap (08:00, 12:00, 18:00, 22:00) dan memiliki frekuensi pencatatan lebih jarang dibanding perangkat elektronik.",
            "Missingness pada fitur variabilitas 24 jam (bg_std_24h) dan insulin 24 jam mencerminkan sifat alami catatan klinis harian yang jarang (sparse clinical logs).",
        ],
    }
