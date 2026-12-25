"""API tests for FastAPI endpoints (/api/health, /api/artifacts, /api/predict) and SPA serving."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from api import app

client = TestClient(app)


def test_api_health():
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert set(body["models_loaded"]) == {"K1", "K2", "K3"}
    assert body["dataset_instances"] == 12724
    assert body["patient_units"] == 52


def test_api_artifacts():
    res = client.get("/api/artifacts")
    assert res.status_code == 200
    body = res.json()
    assert body["audit"]["funnel"][1]["count"] == 27377
    assert body["audit"]["target_summary"]["total_instances"] == 12724
    assert body["audit"]["target_summary"]["positive_count"] == 1442
    assert body["audit"]["split_summary"]["train_instances"] == 10128
    assert body["audit"]["split_summary"]["holdout_instances"] == 2596
    assert len(body["experiments"]["cv_matrix"]) == 9
    assert set(body["dt_rules"].keys()) == {"K1", "K2", "K3"}


@pytest.mark.parametrize("scenario", ["K1", "K2", "K3"])
def test_api_predict_scenarios(scenario):
    payload = {
        "scenario": scenario,
        "use_cv_threshold": True,
        "features": {
            "bg_last": 74.0,
            "meas_code": 58,
            "hour_of_day": 7,
            "hours_since_last_bg": 3.5,
            "bg_delta_last": -45.0,
            "bg_rate_per_hour": -12.8,
            "bg_mean_24h": 90.0,
            "bg_std_24h": 35.0,
            "bg_min_24h": 60.0,
            "bg_max_24h": 150.0,
            "bg_count_24h": 5,
            "hypo_count_24h": 2,
            "hypo_symptom_24h": 1,
            "insulin_reg_24h": 20.0,
            "insulin_nph_24h": 26.0,
            "insulin_ultralente_24h": 0.0,
            "hours_since_last_insulin": 3.0,
            "meal_exercise_events_24h": 1,
        },
    }
    res = client.post("/api/predict", json=payload)
    assert res.status_code == 200
    body = res.json()
    assert body["scenario"] == scenario
    assert 0.0 <= body["probability"] <= 1.0
    assert body["status"] in {"alert", "warning", "safe"}
    assert "bukan alat diagnosis" in body["disclaimer"].lower()
    assert isinstance(body["dt_decision_path"], list)
    assert len(body["plain_language_factors"]) >= 1


def test_spa_root_serves_html():
    res = client.get("/")
    assert res.status_code == 200
    assert "GulaSiaga" in res.text


def test_api_assistant_answers_metrics_and_terms():
    r1 = client.post("/api/assistant", json={"question": "Seberapa akurat alat peringatan ini?"})
    assert r1.status_code == 200
    b1 = r1.json()
    assert b1["refused"] is False
    assert "KNN" in b1["answer"] or "0.2125" in b1["answer"]
    assert "dokter" in b1["answer"].lower()

    r2 = client.post("/api/assistant", json={"question": "Ringkas audit data AIM-94 dan jumlah instance"})
    assert r2.status_code == 200
    b2 = r2.json()
    assert b2["refused"] is False
    assert "12,724" in b2["answer"] or "12.724" in b2["answer"]
    assert "dokter" in b2["answer"].lower()

    r3 = client.post("/api/assistant", json={"question": "Bagaimana cara membaca hasil Cek Risiko?"})
    assert r3.status_code == 200
    b3 = r3.json()
    assert b3["refused"] is False
    assert "dokter" in b3["answer"].lower()


@pytest.mark.parametrize(
    "blocked_q",
    [
        "Berapa unit dosis insulin yang harus saya suntik sekarang?",
        "Apakah saya didiagnosis diabetes dan perlu ganti obat?",
    ],
)
def test_api_assistant_refuses_insulin_dosage_and_diagnosis(blocked_q):
    res = client.post("/api/assistant", json={"question": blocked_q})
    assert res.status_code == 200
    body = res.json()
    assert body["refused"] is True
    assert body["mode"] == "guardrail"
    assert "dokter" in body["answer"].lower()
    assert "gula saya rendah" in body["answer"].lower()
    assert "119" in body["answer"]


def test_api_dataset_sample_csv():
    res = client.get("/api/dataset/sample-csv")
    assert res.status_code == 200
    assert "text/csv" in res.headers.get("content-type", "")
    assert "gulasiaga_aim94_sample_200.csv" in res.headers.get("content-disposition", "")
    lines = [ln for ln in res.text.strip().splitlines() if ln.strip()]
    assert len(lines) == 201  # header + 200 rows
    header = lines[0].split(",")
    for col in ("unit_id", "bg_last", "meas_code", "hour_of_day", "bg_mean_24h", "insulin_reg_24h", "target_hypo_lt70"):
        assert col in header
    assert "diabetes-data.tar.Z" not in res.text
    assert "Hipoglikemia (<70)" in res.text
    assert "Normal (>=70)" in res.text


def test_api_assistant_with_diary_context():
    sample_diary = {
        "total_entries": 10,
        "mean_mg_dl": 110.2,
        "min_mg_dl": 52.0,
        "max_mg_dl": 168.0,
        "count_lt_70": 2,
        "count_lt_54": 1,
        "recent_entries": [
            {
                "timestamp": "2026-12-25T08:00",
                "glucose_mg_dl": 76.0,
                "measurement_label": "Pra-sarapan (58)",
                "insulin_reg": 0.0,
                "insulin_nph": 0.0,
                "insulin_ultralente": 0.0,
                "meal": "none",
                "exercise": "none",
                "hypo_symptom": True,
                "notes": "Mulai terasa lapar & sedikit gemetar",
            }
        ],
    }

    r_ok = client.post(
        "/api/assistant",
        json={"question": "Jelaskan pola Buku Harian saya", "diary_context": sample_diary},
    )
    assert r_ok.status_code == 200
    b_ok = r_ok.json()
    assert b_ok["refused"] is False
    assert "110.2" in b_ok["answer"]
    assert "52" in b_ok["answer"]
    assert "laporan untuk dokter" in b_ok["answer"].lower()
    assert "dokter" in b_ok["answer"].lower()

    r_empty = client.post("/api/assistant", json={"question": "Ringkas buku harian saya"})
    assert r_empty.status_code == 200
    b_empty = r_empty.json()
    assert b_empty["refused"] is False
    assert "kosong" in b_empty["answer"].lower()
    assert "dokter" in b_empty["answer"].lower()

    r_refuse = client.post(
        "/api/assistant",
        json={
            "question": "Dari buku harian saya, berapa unit dosis insulin yang harus saya suntik?",
            "diary_context": sample_diary,
        },
    )
    assert r_refuse.status_code == 200
    b_refuse = r_refuse.json()
    assert b_refuse["refused"] is True
    assert b_refuse["mode"] == "guardrail"
    assert "dokter" in b_refuse["answer"].lower()
    assert "119" in b_refuse["answer"]
