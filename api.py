"""FastAPI backend & SPA static server for GlucoGuard AIM-94.

Serves trained ML artifacts from artifacts/ (read-only, zero changes to src/ or artifacts/)
and serves the production React build from web/dist/ on a single port (8000).
"""

from __future__ import annotations

import json
import os
import re
import sys
from functools import lru_cache
from pathlib import Path
from typing import Any, Literal

import httpx
import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

PROJECT_ROOT = Path(__file__).resolve().parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from src.data_audit import load_and_audit_data
from src.feature_engineering import FEATURE_DICTIONARY, build_feature_dataset
from src.modeling import extract_dt_decision_path

ARTIFACTS_DIR = PROJECT_ROOT / "artifacts"
DIST_DIR = PROJECT_ROOT / "web" / "dist"

DISCLAIMER_TEXT = (
    "Instrumen peringatan awal ini ditujukan untuk riset dan edukasi akademik, "
    "bukan alat diagnosis medis atau penentu dosis insulin. Keputusan klinis harus "
    "selalu dikonfirmasi dengan pengukuran glukosa darah langsung dan konsultasi tenaga kesehatan."
)


class PredictRequest(BaseModel):
    scenario: Literal["K1", "K2", "K3"] = "K3"
    use_cv_threshold: bool = True
    features: dict[str, float] = Field(default_factory=dict)


class DiaryEntryContext(BaseModel):
    timestamp: str = ""
    glucose_mg_dl: float = Field(..., ge=20.0, le=600.0)
    measurement_label: str = ""
    insulin_reg: float = 0.0
    insulin_nph: float = 0.0
    insulin_ultralente: float = 0.0
    meal: str = "none"
    exercise: str = "none"
    hypo_symptom: bool = False
    notes: str = ""


class DiaryContext(BaseModel):
    total_entries: int = Field(0, ge=0)
    mean_mg_dl: float | None = None
    min_mg_dl: float | None = None
    max_mg_dl: float | None = None
    count_lt_70: int = Field(0, ge=0)
    count_lt_54: int = Field(0, ge=0)
    recent_entries: list[DiaryEntryContext] = Field(default_factory=list, max_length=10)


class AssistantRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=600)
    diary_context: DiaryContext | None = None


def _read_env_key(var_name: str, default: str = "") -> str:
    val = os.getenv(var_name)
    if val:
        return val.strip()
    env_file = PROJECT_ROOT / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8", errors="ignore").splitlines():
            s = line.strip()
            if not s or s.startswith("#") or "=" not in s:
                continue
            k, v = s.split("=", 1)
            if k.strip() == var_name:
                return v.strip().strip('"').strip("'")
    return default


_MEDICAL_REFUSAL_PATTERNS = [
    r"\bdosis\b",
    r"\bberapa\s+unit\b",
    r"\bsuntik\s+berapa\b",
    r"\btakaran\b",
    r"\b(tambah|kurangi|ubah|naikkan|turunkan|sesuaikan|penyesuaian)\s+(dosis|insulin|obat)\b",
    r"\bganti\s+obat\b",
    r"\bminum\s+obat\s+apa\b",
    r"\bresep\s+obat\b",
    r"\b(apakah\s+saya|saya\s+kena|saya\s+sakit|diagnosis\s+saya|didiagnosis)\b",
    r"\bpingsan\b",
    r"\bkejang\b",
    r"\btidak\s+sadar\b",
]

_REFUSAL_MESSAGE = (
    "Demi keselamatan Anda, saya tidak bisa memberikan saran dosis insulin, perubahan obat, "
    "atau memastikan diagnosis medis pribadi—keputusan seperti itu hanya aman bila dibahas langsung "
    "bersama dokter atau tenaga kesehatan yang memahami riwayat Anda.\n\n"
    "Jika saat ini Anda sedang merasa pusing, gemetar, keringat dingin, atau lemas, silakan klik "
    "tombol merah \"Gula Saya Rendah\" di bagian atas layar untuk panduan cepat, atau segera hubungi "
    "layanan darurat 119 bila gejala terasa berat."
)

_GENTLE_DOCTOR_REMINDER = (
    " Sebagai pengingat, GulaSiaga adalah alat edukasi—untuk keputusan kesehatan atau perubahan "
    "perawatan, tetap konsultasikan langsung dengan dokter atau tenaga kesehatan Anda ya."
)


def _is_disallowed_medical_query(question: str) -> bool:
    q = question.lower()
    return any(re.search(pat, q) for pat in _MEDICAL_REFUSAL_PATTERNS)


def _is_diary_query(question: str) -> bool:
    q = question.lower()
    return any(
        k in q
        for k in (
            "buku harian",
            "catatan saya",
            "catatan pribadi",
            "pola gula",
            "gula darah saya",
            "cek terakhir saya",
            "pengukuran saya",
            "riwayat saya",
            "ringkas buku",
            "ringkasan catatan",
        )
    )


def _format_diary_answer(diary: DiaryContext | None) -> str:
    if diary is None or diary.total_entries == 0:
        return (
            "Saat ini Buku Harian di perangkat Anda masih kosong, sehingga saya belum bisa "
            "membaca pola catatan pribadi Anda.\n\n"
            "Silakan buka halaman Buku Harian untuk menambahkan pengukuran gula darah Anda "
            "(atau klik \"Isi Data Contoh\" untuk mencoba), lalu aktifkan opsi \"Sertakan catatan Buku Harian\" "
            "dan tanyakan kembali ya."
            + _GENTLE_DOCTOR_REMINDER
        )

    mean_txt = f"{diary.mean_mg_dl:.1f} mg/dL" if diary.mean_mg_dl is not None else "—"
    min_txt = f"{diary.min_mg_dl:.0f} mg/dL" if diary.min_mg_dl is not None else "—"
    max_txt = f"{diary.max_mg_dl:.0f} mg/dL" if diary.max_mg_dl is not None else "—"

    lines = [
        f"Dari {diary.total_entries} catatan di Buku Harian perangkat Anda, rata-rata gula darah "
        f"tercatat sekitar {mean_txt} (terendah {min_txt}, tertinggi {max_txt}).",
        f"• Kejadian di bawah 70 mg/dL (Level 1): {diary.count_lt_70} kali"
        + (
            f", termasuk {diary.count_lt_54} kali di bawah 54 mg/dL (Level 2) yang perlu perhatian khusus."
            if diary.count_lt_54 > 0
            else "."
        ),
    ]

    if diary.recent_entries:
        last = diary.recent_entries[-1]
        ts = last.timestamp.replace("T", " ") if last.timestamp else "terbaru"
        meas = f" ({last.measurement_label})" if last.measurement_label else ""
        sym = " disertai gejala hipoglikemia" if last.hypo_symptom else ""
        lines.append(
            f"• Pengukuran terakhir ({ts}): {last.glucose_mg_dl:.0f} mg/dL{meas}{sym}."
        )
        sym_count = sum(1 for e in diary.recent_entries if e.hypo_symptom)
        if sym_count > 0:
            lines.append(
                f"• Pada {len(diary.recent_entries)} catatan terakhir, tercatat {sym_count} kali keluhan gejala hipoglikemia."
            )

    lines.append(
        "\nAgar lebih mudah dibahas saat kontrol, Anda dapat mengunduh ringkasan rapi melalui fitur "
        "Laporan untuk Dokter (PDF) di halaman Buku Harian."
    )
    return "\n".join(lines) + _GENTLE_DOCTOR_REMINDER


def _offline_assistant_answer(
    question: str,
    data: dict[str, Any],
    diary_context: DiaryContext | None = None,
) -> str:
    """Warm, plain-Indonesian offline Q&A grounded strictly in local artifacts/*.json."""
    if _is_diary_query(question):
        return _format_diary_answer(diary_context)

    q = question.lower()
    audit = data["audit"]
    exp = data["experiments"]
    best_cv = max(exp["cv_matrix"], key=lambda r: r["cv_pr_auc_mean"])
    best_ho = next(
        (h for h in exp["holdout_bootstrap"] if h["scenario"] == best_cv["scenario"] and h["role"] == "best_main"),
        exp["holdout_bootstrap"][0],
    )
    recall_pct = round(best_ho["recall"]["point"] * 100)

    if any(k in q for k in ("cara membaca", "baca hasil", "membaca hasil", "cek risiko")):
        return (
            "Hasil Cek Risiko menampilkan perkiraan peluang gula darah turun di bawah 70 mg/dL "
            "pada pengukuran berikutnya, dibagi menjadi 3 status yang mudah dibaca:\n"
            "• Risiko Rendah (Aman): skor jauh di bawah garis batas peringatan.\n"
            "• Waspada: skor mulai mendekati garis batas, baik untuk lebih memperhatikan pola makan & aktivitas.\n"
            "• Peringatan Dini: skor melewati batas siaga—bukan berarti pasti terjadi, melainkan pengingat "
            "untuk mengecek ulang gula darah lebih dekat dengan jadwal berikutnya.\n\n"
            + _GENTLE_DOCTOR_REMINDER.strip()
        )

    if any(k in q for k in ("akurat", "akurasi", "terbaik", "model", "knn", "decision tree", "naive bayes", "hasil", "friedman", "holdout")):
        return (
            f"Pada pengujian di 10 pasien terpisah yang datanya belum pernah dilihat saat pelatihan, "
            f"model terbaik kami ({best_cv['model']} · {best_cv['scenario']}) berhasil menangkap sekitar "
            f"{recall_pct}% kejadian gula darah rendah dengan batas siaga {best_ho['threshold_used']:.2f} "
            f"(skor PR-AUC uji {best_ho['pr_auc']['point']:.4f} vs CV {best_cv['cv_pr_auc_mean']:.4f}, "
            f"lebih tinggi dibanding angka dasar prevalensi 11,33%).\n\n"
            "Seperti alarm asap yang sengaja disetel peka agar bahaya tidak terlewat, sistem ini kadang "
            "tetap memunculkan peringatan saat gula darah sebenarnya aman. Karena itu, pengecekan langsung "
            "dengan alat ukur gula darah tetap yang paling utama."
            + _GENTLE_DOCTOR_REMINDER
        )

    if any(k in q for k in ("pr-auc", "prauc", "f2", "lift", "recall", "precision", "metrik", "ambang")):
        return (
            "Beberapa istilah metrik di halaman riset bisa dibayangkan dengan analogi sederhana:\n"
            "• Ambang peringatan: ibarat tingkat kepekaan alarm—makin rendah angkanya, makin cepat alarm berbunyi agar gula turun tidak terlewat.\n"
            "• PR-AUC & F2-Score: ukuran seberapa baik model menemukan kejadian yang jarang (11,33%) tanpa terlalu sering memberi alarm palsu.\n"
            "• Lift: menunjukkan seberapa lebih tajam peringatan model dibanding menebak secara acak.\n\n"
            + _GENTLE_DOCTOR_REMINDER.strip()
        )

    if any(k in q for k in ("k1", "k2", "k3", "skenario", "fitur", "18", "kausal", "cepat", "riwayat", "lengkap")):
        return (
            "GulaSiaga menyediakan 3 pilihan mode sesuai kelengkapan catatan yang Anda miliki:\n"
            "• Mode Cepat (3 data): cukup isi gula darah terakhir, jadwal cek, dan jam—paling praktis.\n"
            "• Mode Riwayat (10 data): ditambah tren naik-turun dan ringkasan gula darah 24 jam terakhir.\n"
            "• Mode Lengkap (18 data): ditambah catatan dosis insulin, aktivitas, dan gejala 24 jam terakhir.\n\n"
            "Anda juga bisa mengisi otomatis dari Buku Harian tanpa mengetik ulang."
            + _GENTLE_DOCTOR_REMINDER
        )

    if any(k in q for k in ("audit", "dataset", "aim-94", "baris", "unit", "split", "kebocoran", "leakage")):
        return (
            f"Data riset berasal dari arsip catatan harian pasien diabetes UCI AIM-94. Dari "
            f"{audit['funnel'][0]['count']:,} baris mentah, setelah dibersihkan tersisa "
            f"{audit['funnel'][1]['count']:,} catatan valid milik {audit['funnel'][2]['count']} pasien, "
            f"yang membentuk {audit['target_summary']['total_instances']:,} titik pengukuran berlabel "
            f"({audit['target_summary']['positive_count']:,} kejadian gula rendah = 11,33%).\n\n"
            f"Data dipisah ketat per pasien ({audit['split_summary']['train_units']} pasien latih dan "
            f"{audit['split_summary']['holdout_units']} pasien uji) agar hasil pengujian benar-benar jujur."
            + _GENTLE_DOCTOR_REMINDER
        )

    if any(k in q for k in ("hipoglikemia", "gula darah rendah", "ada", "level", "70", "54", "15-15", "gejala")):
        return (
            "Hipoglikemia adalah kondisi saat kadar gula darah turun terlalu rendah. Menurut panduan ADA 2025, "
            "ada 3 tingkat yang perlu dikenali:\n"
            "• Level 1 (< 70 mg/dL atau < 3,9 mmol/L): batas peringatan awal untuk mulai waspada dan mengecek ulang.\n"
            "• Level 2 (< 54 mg/dL atau < 3,0 mmol/L): penurunan bermakna yang perlu segera ditangani.\n"
            "• Level 3 (Berat): bila muncul bingung berat, kejang, sulit menelan, atau tidak sadar—segera hubungi 119.\n\n"
            "Anda bisa membuka tombol \"Gula Saya Rendah\" di bagian atas kapan saja untuk melihat panduan cepat Aturan 15-15."
            + _GENTLE_DOCTOR_REMINDER
        )

    return (
        "Saya bisa membantu menjelaskan istilah gula darah rendah (hipoglikemia), cara membaca hasil "
        "Cek Risiko, perbedaan Mode Cepat/Riwayat/Lengkap, atau seberapa akurat model peringatan ini "
        f"(model terbaik {best_cv['model']} menangkap sekitar {recall_pct}% kejadian gula rendah pada uji terpisah). "
        "Silakan pilih salah satu pertanyaan cepat di bawah ini ya."
        + _GENTLE_DOCTOR_REMINDER
    )


@lru_cache(maxsize=1)
def _load_all_artifacts() -> dict[str, Any]:
    audit = json.loads((ARTIFACTS_DIR / "audit_summary.json").read_text(encoding="utf-8"))
    eda = json.loads((ARTIFACTS_DIR / "eda_train_stats.json").read_text(encoding="utf-8"))
    experiments = json.loads((ARTIFACTS_DIR / "experiment_results.json").read_text(encoding="utf-8"))
    dt_rules_raw = (ARTIFACTS_DIR / "dt_rules.txt").read_text(encoding="utf-8")

    # Split dt_rules.txt cleanly by scenario
    dt_rules_by_scenario: dict[str, str] = {}
    for scen in ("K1", "K2", "K3"):
        marker = f"=== DECISION TREE RULES — SCENARIO {scen}"
        if marker in dt_rules_raw:
            part = dt_rules_raw.split(marker, 1)[1]
            if "=== DECISION TREE RULES — SCENARIO" in part:
                part = part.split("=== DECISION TREE RULES — SCENARIO", 1)[0]
            dt_rules_by_scenario[scen] = (marker + part).strip()
        else:
            dt_rules_by_scenario[scen] = dt_rules_raw

    models_meta: dict[str, Any] = {}
    for scen in ("K1", "K2", "K3"):
        pkg = _load_model_package(scen)
        models_meta[scen] = {
            "scenario": pkg["scenario"],
            "model_name": pkg["model_name"],
            "best_params": pkg["best_params"],
            "feature_names": pkg["feature_names"],
            "optimal_threshold": pkg["optimal_threshold"],
            "default_threshold": pkg["default_threshold"],
            "train_prevalence": pkg["train_prevalence"],
        }

    return {
        "audit": audit,
        "eda": eda,
        "experiments": experiments,
        "dt_rules": dt_rules_by_scenario,
        "models_meta": models_meta,
    }


@lru_cache(maxsize=3)
def _load_model_package(scenario: str) -> dict[str, Any]:
    path = ARTIFACTS_DIR / "models" / f"best_{scenario.lower()}.joblib"
    if not path.exists():
        raise FileNotFoundError(f"Model artifact not found: {path}")
    return joblib.load(path)


def _build_plain_language_factors(features: dict[str, float], scenario: str) -> list[dict[str, str]]:
    """Translate key numeric inputs into clear, everyday Indonesian explanations."""
    factors: list[dict[str, str]] = []
    bg_last = float(features.get("bg_last", 120.0))
    if bg_last < 70:
        factors.append({
            "title": f"Glukosa terakhir sudah rendah ({bg_last:.0f} mg/dL)",
            "detail": "Nilai di bawah 70 mg/dL menandakan kondisi hipoglikemia aktual yang berisiko berlanjut.",
            "tone": "alert",
        })
    elif bg_last < 95:
        factors.append({
            "title": f"Glukosa terakhir mendekati batas bawah ({bg_last:.0f} mg/dL)",
            "detail": "Berada dekat ambang 70 mg/dL sehingga penurunan kecil saja dapat memicu hipoglikemia.",
            "tone": "warning",
        })
    elif bg_last > 180:
        factors.append({
            "title": f"Glukosa terakhir relatif tinggi ({bg_last:.0f} mg/dL)",
            "detail": "Margin terhadap batas 70 mg/dL masih cukup lebar pada pengukuran sebelumnya.",
            "tone": "safe",
        })
    else:
        factors.append({
            "title": f"Glukosa terakhir dalam rentang target ({bg_last:.0f} mg/dL)",
            "detail": "Berada pada kisaran aman 95–180 mg/dL sebelum waktu prediksi.",
            "tone": "safe",
        })

    if scenario in ("K2", "K3"):
        delta = float(features.get("bg_delta_last", 0.0))
        bg_min = float(features.get("bg_min_24h", bg_last))
        if delta <= -30:
            factors.append({
                "title": f"Tren glukosa turun tajam ({delta:+.0f} mg/dL)",
                "detail": "Penurunan cepat antara dua pengukuran terakhir meningkatkan peluang glukosa turun di bawah 70 mg/dL.",
                "tone": "alert",
            })
        elif delta < 0:
            factors.append({
                "title": f"Tren glukosa menurun perlahan ({delta:+.0f} mg/dL)",
                "detail": "Arah glukosa sedang turun dibanding pengukuran sebelumnya.",
                "tone": "warning",
            })
        if bg_min < 70:
            factors.append({
                "title": f"Pernah menyentuh {bg_min:.0f} mg/dL dalam 24 jam terakhir",
                "detail": "Riwayat nilai rendah dalam 24 jam terakhir merupakan salah satu sinyal risiko terkuat.",
                "tone": "alert",
            })

    if scenario == "K3":
        hypo_cnt = int(round(float(features.get("hypo_count_24h", 0))))
        ins_reg = float(features.get("insulin_reg_24h", 0.0))
        ins_nph = float(features.get("insulin_nph_24h", 0.0))
        if hypo_cnt >= 1:
            factors.append({
                "title": f"{hypo_cnt} episode hipoglikemia dalam 24 jam terakhir",
                "detail": "Episode hipoglikemia berulang memperbesar kemungkinan kejadian serupa pada pengukuran berikutnya.",
                "tone": "alert",
            })
        if (ins_reg + ins_nph) >= 40:
            factors.append({
                "title": f"Total dosis insulin 24 jam cukup tinggi ({ins_reg + ins_nph:.0f} unit)",
                "detail": "Akumulasi dosis insulin Regular dan NPH dalam 24 jam perlu diimbangi pemantauan glukosa teratur.",
                "tone": "warning",
            })

    return factors[:4]


app = FastAPI(
    title="GulaSiaga API (UCI AIM-94)",
    version="1.1.0",
    description="API peringatan dini hipoglikemia (< 70 mg/dL) berbasis dataset UCI Diabetes AIM-94.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict[str, Any]:
    data = _load_all_artifacts()
    return {
        "status": "ok",
        "version": "1.1.0",
        "models_loaded": list(data["models_meta"].keys()),
        "dataset_instances": data["audit"]["target_summary"]["total_instances"],
        "patient_units": data["audit"]["funnel"][2]["count"],
    }


@lru_cache(maxsize=1)
def _build_sample_csv_text(n_rows: int = 200) -> str:
    """Build a stratified 200-row CSV sample of cleaned 18-feature instances without raw paths."""
    archive_path = PROJECT_ROOT / "data" / "raw" / "diabetes-data.tar.Z"
    if not archive_path.exists():
        raise FileNotFoundError("Dataset archive not found.")
    events_df, _ = load_and_audit_data(archive_path)
    feat_df = build_feature_dataset(events_df)
    feature_cols = [f["name"] for f in FEATURE_DICTIONARY]

    pos_df = feat_df[feat_df["target"] == 1]
    neg_df = feat_df[feat_df["target"] == 0]
    n_pos = min(len(pos_df), max(1, round(n_rows * (len(pos_df) / max(len(feat_df), 1)))))
    n_neg = min(len(neg_df), max(1, n_rows - n_pos))

    sampled = (
        pd.concat(
            [pos_df.sample(n=n_pos, random_state=42), neg_df.sample(n=n_neg, random_state=42)],
            ignore_index=True,
        )
        .sample(frac=1.0, random_state=42)
        .reset_index(drop=True)
    )
    out = sampled[["unit_id", "record_source", *feature_cols]].copy()
    for col in out.select_dtypes(include=["float64", "float32"]).columns:
        out[col] = out[col].round(2)
    out["target_hypo_lt70"] = sampled["target"].astype(int)
    out["label_klinis"] = np.where(sampled["target"] == 1, "Hipoglikemia (<70)", "Normal (>=70)")
    return out.to_csv(index=False)


@app.get("/api/artifacts")
def get_artifacts() -> dict[str, Any]:
    return _load_all_artifacts()


@app.get("/api/dataset/sample-csv")
def download_dataset_sample_csv() -> Response:
    try:
        csv_text = _build_sample_csv_text(200)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return Response(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="gulasiaga_aim94_sample_200.csv"',
            "Cache-Control": "public, max-age=3600",
        },
    )


@app.post("/api/predict")
def predict_risk(req: PredictRequest) -> dict[str, Any]:
    try:
        pkg = _load_model_package(req.scenario)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    feature_names: list[str] = pkg["feature_names"]
    audit = _load_all_artifacts()["audit"]
    defaults = {f["name"]: float(f["ui_default"]) for f in audit["feature_dictionary"]}

    resolved: dict[str, float] = {}
    vec: list[float] = []
    for fname in feature_names:
        val = req.features.get(fname, defaults.get(fname, 0.0))
        fval = float(val) if val is not None else np.nan
        resolved[fname] = fval
        vec.append(fval)

    x_arr = np.array([vec], dtype=float)
    prob = float(pkg["pipeline"].predict_proba(x_arr)[0, 1])
    thr = float(pkg["optimal_threshold"] if req.use_cv_threshold else pkg["default_threshold"])
    train_prev = float(pkg["train_prevalence"])
    lift = round(prob / max(train_prev, 1e-6), 2)

    if prob >= thr:
        status = "alert"
        status_label = "Peringatan Dini Hipoglikemia"
        status_summary = "Skor risiko melebihi ambang peringatan aktif. Disarankan pemantauan glukosa lebih dekat."
        advisory = (
            "Lakukan verifikasi glukosa kapiler lebih dekat dengan jadwal berikutnya, kenali gejala awal "
            "(gemetar, keringat dingin, pusing), dan diskusikan pola penurunan glukosa bersama tenaga kesehatan."
        )
    elif prob >= thr * 0.75:
        status = "warning"
        status_label = "Waspada (Mendekati Ambang)"
        status_summary = "Skor risiko berada di bawah ambang peringatan namun cukup dekat dengan batas keputusan."
        advisory = (
            "Pantau arah tren glukosa pada pengukuran berikutnya, terutama bila masih ada efek insulin aktif "
            "atau aktivitas fisik yang lebih berat dari biasanya."
        )
    else:
        status = "safe"
        status_label = "Risiko Rendah (Aman)"
        status_summary = "Skor risiko berada jauh di bawah ambang peringatan aktif saat ini."
        advisory = (
            "Lanjutkan jadwal pemantauan glukosa harian rutin sesuai rencana perawatan yang telah disepakati "
            "bersama tenaga kesehatan."
        )

    dt_path = extract_dt_decision_path(pkg["dt_rule_explainer"], x_arr[0], feature_names)
    plain_factors = _build_plain_language_factors(resolved, req.scenario)

    return {
        "scenario": req.scenario,
        "model_name": pkg["model_name"],
        "best_params": pkg["best_params"],
        "probability": round(prob, 4),
        "threshold_used": round(thr, 2),
        "optimal_threshold": round(float(pkg["optimal_threshold"]), 2),
        "default_threshold": round(float(pkg["default_threshold"]), 2),
        "train_prevalence": train_prev,
        "lift_vs_prevalence": lift,
        "status": status,
        "status_label": status_label,
        "status_summary": status_summary,
        "advisory": advisory,
        "plain_language_factors": plain_factors,
        "dt_decision_path": dt_path,
        "disclaimer": DISCLAIMER_TEXT,
    }


@app.post("/api/assistant")
def assistant_qa(req: AssistantRequest) -> dict[str, Any]:
    question = req.question.strip()
    if _is_disallowed_medical_query(question):
        return {
            "answer": _REFUSAL_MESSAGE,
            "refused": True,
            "mode": "guardrail",
            "disclaimer": DISCLAIMER_TEXT,
        }

    data = _load_all_artifacts()
    offline_facts = _offline_assistant_answer(question, data, diary_context=req.diary_context)
    api_key = _read_env_key("GEMINI_API_KEY")
    if api_key:
        model_id = _read_env_key("GEMINI_MODEL", "gemini-2.5-flash")
        diary_block = ""
        if req.diary_context and req.diary_context.total_entries > 0:
            diary_block = (
                "\n\nRingkasan Buku Harian perangkat pengguna (hanya untuk edukasi, BUKAN untuk saran dosis/obat):\n"
                + _format_diary_answer(req.diary_context)
            )
        system_prompt = (
            "Anda adalah Asisten Edukasi GulaSiaga. Jawablah dengan bahasa Indonesia sehari-hari yang "
            "hangat, sopan, tenang, singkat (maksimal 2-3 paragraf pendek atau 3-4 poin), dan mudah "
            "dipahami orang awam. Hindari jargon statistik kaku; gunakan analogi sederhana bila menjelaskan "
            "istilah seperti PR-AUC, F2, atau ambang peringatan. "
            "Jika pengguna bertanya soal Buku Harian pribadinya dan ringkasan catatan disertakan, jelaskan "
            "pola angkanya secara hangat, sarankan fitur Laporan untuk Dokter (PDF), dan tetap jangan "
            "memberi rekomendasi dosis insulin, perubahan obat, atau diagnosis pribadi. "
            "SELALU akhiri setiap jawaban dengan pengingat lembut agar pengguna tetap berkonsultasi ke "
            "dokter atau tenaga kesehatan untuk keputusan medis. "
            "TOLAK DENGAN HANGAT NAMUN TEGAS segala pertanyaan dosis insulin, penyesuaian obat, atau "
            "diagnosis medis pribadi, arahkan ke dokter, dan ingatkan tombol Gula Saya Rendah / 119 bila "
            "sedang merasa pusing, gemetar, atau lemas. Jangan pernah mengarang angka baru."
        )
        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_id}:generateContent"
            resp = httpx.post(
                url,
                params={"key": api_key},
                json={
                    "system_instruction": {"parts": [{"text": system_prompt}]},
                    "contents": [
                        {
                            "role": "user",
                            "parts": [
                                {
                                    "text": (
                                        f"Fakta lokal artifacts:\n{offline_facts}"
                                        f"{diary_block}\n\nPertanyaan pengguna: {question}"
                                    )
                                }
                            ],
                        }
                    ],
                },
                timeout=12.0,
            )
            if resp.status_code == 200:
                payload = resp.json()
                text = (
                    payload.get("candidates", [{}])[0]
                    .get("content", {})
                    .get("parts", [{}])[0]
                    .get("text", "")
                    .strip()
                )
                if text:
                    return {
                        "answer": text,
                        "refused": False,
                        "mode": "llm_guardrailed",
                        "disclaimer": DISCLAIMER_TEXT,
                    }
        except Exception:
            pass

    return {
        "answer": offline_facts,
        "refused": False,
        "mode": "offline_artifacts",
        "disclaimer": DISCLAIMER_TEXT,
    }


# Serve Vite production static assets if built
if (DIST_DIR / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(DIST_DIR / "assets")), name="assets")


@app.get("/{full_path:path}")
def serve_spa(full_path: str):
    if full_path.startswith("api/"):
        return JSONResponse({"detail": "Not Found"}, status_code=404)
    if DIST_DIR.exists():
        candidate = DIST_DIR / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        index_file = DIST_DIR / "index.html"
        if index_file.exists():
            return FileResponse(index_file)
    return JSONResponse(
        {
            "message": "GlucoGuard AIM-94 API aktif. Build frontend belum ditemukan di web/dist/.",
            "docs": "/docs",
            "health": "/api/health",
        }
    )
