"""Modul 5: Simulator Peringatan Dini Interaktif K1/K2/K3 + Disclaimer Medis Wajib."""

from __future__ import annotations

import numpy as np
import streamlit as st

from src.feature_engineering import MEASUREMENT_CODE_LABELS
from src.modeling import extract_dt_decision_path
from src.ui_helpers import (
    COLORS,
    apply_clinical_theme,
    load_json_artifact,
    load_model_package,
    render_medical_disclaimer,
    render_page_header,
    render_sidebar_protocol,
)

apply_clinical_theme()
render_sidebar_protocol()

audit = load_json_artifact("audit_summary.json")
feat_meta = {f["name"]: f for f in audit["feature_dictionary"]}

render_page_header(
    title="Modul 5 — Simulator Peringatan Dini Hipoglikemia",
    subtitle=(
        "Simulasi inferensi real-time berbasis pipeline .joblib terlatih — pilih skenario ketersediaan "
        "data (K1 / K2 / K3) untuk mengevaluasi risiko glukosa berikutnya < 70 mg/dL"
    ),
    badge_text="Inferensi Pipeline .joblib · Human-in-the-Loop",
    badge_style="teal",
)

# Scenario Switcher + Quick Demo Presets
top_l, top_r = st.columns([5.5, 4.5])
with top_l:
    scenario = st.segmented_control(
        "Skenario Ketersediaan Data Pasien:",
        options=["K1", "K2", "K3"],
        format_func=lambda s: {
            "K1": "K1 — Minimal (3 Fitur)",
            "K2": "K2 — Tren 24j (10 Fitur)",
            "K3": "K3 — Lengkap (18 Fitur)",
        }[s],
        default="K3",
    )

PRESETS = {
    "high": {
        "bg_last": 74.0,
        "meas_code": 58,
        "hour_of_day": 7,
        "hours_since_last_bg": 3.5,
        "bg_delta_last": -48.0,
        "bg_rate_per_hour": -13.7,
        "bg_mean_24h": 92.0,
        "bg_std_24h": 38.0,
        "bg_min_24h": 62.0,
        "bg_max_24h": 152.0,
        "bg_count_24h": 5,
        "hypo_count_24h": 2,
        "hypo_symptom_24h": 1,
        "insulin_reg_24h": 24.0,
        "insulin_nph_24h": 30.0,
        "insulin_ultralente_24h": 0.0,
        "hours_since_last_insulin": 3.0,
        "meal_exercise_events_24h": 1,
    },
    "borderline": {
        "bg_last": 102.0,
        "meas_code": 60,
        "hour_of_day": 12,
        "hours_since_last_bg": 4.0,
        "bg_delta_last": -22.0,
        "bg_rate_per_hour": -5.5,
        "bg_mean_24h": 124.0,
        "bg_std_24h": 30.0,
        "bg_min_24h": 78.0,
        "bg_max_24h": 176.0,
        "bg_count_24h": 4,
        "hypo_count_24h": 0,
        "hypo_symptom_24h": 0,
        "insulin_reg_24h": 14.0,
        "insulin_nph_24h": 20.0,
        "insulin_ultralente_24h": 0.0,
        "hours_since_last_insulin": 4.5,
        "meal_exercise_events_24h": 1,
    },
    "safe": {
        "bg_last": 185.0,
        "meas_code": 62,
        "hour_of_day": 18,
        "hours_since_last_bg": 5.0,
        "bg_delta_last": 26.0,
        "bg_rate_per_hour": 5.2,
        "bg_mean_24h": 192.0,
        "bg_std_24h": 24.0,
        "bg_min_24h": 148.0,
        "bg_max_24h": 238.0,
        "bg_count_24h": 4,
        "hypo_count_24h": 0,
        "hypo_symptom_24h": 0,
        "insulin_reg_24h": 8.0,
        "insulin_nph_24h": 14.0,
        "insulin_ultralente_24h": 0.0,
        "hours_since_last_insulin": 6.0,
        "meal_exercise_events_24h": 2,
    },
}

if "sim_values" not in st.session_state:
    st.session_state["sim_values"] = dict(PRESETS["high"])

with top_r:
    st.caption("Preset Cepat untuk Demonstrasi:")
    p1, p2, p3 = st.columns(3)
    if p1.button("Risiko Tinggi", use_container_width=True):
        st.session_state["sim_values"] = dict(PRESETS["high"])
    if p2.button("Batas Ambang", use_container_width=True):
        st.session_state["sim_values"] = dict(PRESETS["borderline"])
    if p3.button("Normoglikemia", use_container_width=True):
        st.session_state["sim_values"] = dict(PRESETS["safe"])

pkg = load_model_package(scenario)
feature_names: list[str] = pkg["feature_names"]
vals = st.session_state["sim_values"]

form_col, result_col = st.columns([5.2, 4.8])

with form_col:
    st.markdown(f"#### Input Fitur Skenario `{scenario}` ({len(feature_names)} Fitur)")
    inputs: dict[str, float] = {}

    # K1 section (always shown)
    with st.container(border=True):
        st.markdown("**Bagian K1 — Konteks Pengukuran Minimal (3 Fitur)**")
        k1c1, k1c2, k1c3 = st.columns(3)
        inputs["bg_last"] = k1c1.number_input(
            "Glukosa Terakhir (mg/dL)",
            min_value=20.0,
            max_value=500.0,
            value=float(vals["bg_last"]),
            step=1.0,
        )
        code_opts = sorted(MEASUREMENT_CODE_LABELS.keys())
        cur_code = int(vals["meas_code"])
        inputs["meas_code"] = float(
            k1c2.selectbox(
                "Jenis Pengukuran",
                options=code_opts,
                index=code_opts.index(cur_code) if cur_code in code_opts else 2,
                format_func=lambda c: f"{c} - {MEASUREMENT_CODE_LABELS[c]}",
            )
        )
        inputs["hour_of_day"] = float(
            k1c3.slider("Jam (0–23)", min_value=0, max_value=23, value=int(vals["hour_of_day"]))
        )

    # K2 section
    if scenario in {"K2", "K3"}:
        with st.container(border=True):
            st.markdown("**Bagian K2 — Tren & Riwayat Glukosa 24 Jam (+7 Fitur)**")
            a1, a2, a3 = st.columns(3)
            inputs["hours_since_last_bg"] = a1.number_input(
                "Jeda BG Terakhir (jam)", 0.1, 168.0, float(vals["hours_since_last_bg"]), 0.5
            )
            inputs["bg_delta_last"] = a2.number_input(
                "Delta BG Terakhir (mg/dL)", -300.0, 300.0, float(vals["bg_delta_last"]), 1.0
            )
            inputs["bg_rate_per_hour"] = a3.number_input(
                "Laju BG (mg/dL/jam)", -150.0, 150.0, float(vals["bg_rate_per_hour"]), 0.5
            )
            b1, b2, b3, b4 = st.columns(4)
            inputs["bg_mean_24h"] = b1.number_input("Mean BG 24j", 30.0, 450.0, float(vals["bg_mean_24h"]), 1.0)
            inputs["bg_std_24h"] = b2.number_input("SD BG 24j", 0.0, 200.0, float(vals["bg_std_24h"]), 1.0)
            inputs["bg_min_24h"] = b3.number_input("Min BG 24j", 20.0, 400.0, float(vals["bg_min_24h"]), 1.0)
            inputs["bg_max_24h"] = b4.number_input("Max BG 24j", 40.0, 500.0, float(vals["bg_max_24h"]), 1.0)

    # K3 section
    if scenario == "K3":
        with st.container(border=True):
            st.markdown("**Bagian K3 — Insulin, Gejala & Aktivitas 24 Jam (+8 Fitur)**")
            c1, c2, c3, c4 = st.columns(4)
            inputs["bg_count_24h"] = float(c1.number_input("Jml Cek BG 24j", 0, 20, int(vals["bg_count_24h"])))
            inputs["hypo_count_24h"] = float(c2.number_input("Episode Hipo 24j", 0, 10, int(vals["hypo_count_24h"])))
            inputs["hypo_symptom_24h"] = float(c3.number_input("Gejala Hipo 24j", 0, 10, int(vals["hypo_symptom_24h"])))
            inputs["meal_exercise_events_24h"] = float(
                c4.number_input("Makan/Olahraga 24j", 0, 15, int(vals["meal_exercise_events_24h"]))
            )
            d1, d2, d3, d4 = st.columns(4)
            inputs["insulin_reg_24h"] = d1.number_input("Insulin Reg 24j", 0.0, 120.0, float(vals["insulin_reg_24h"]), 1.0)
            inputs["insulin_nph_24h"] = d2.number_input("Insulin NPH 24j", 0.0, 120.0, float(vals["insulin_nph_24h"]), 1.0)
            inputs["insulin_ultralente_24h"] = d3.number_input(
                "Insulin Ultra 24j", 0.0, 120.0, float(vals["insulin_ultralente_24h"]), 1.0
            )
            inputs["hours_since_last_insulin"] = d4.number_input(
                "Jeda Insulin (jam)", 0.0, 168.0, float(vals["hours_since_last_insulin"]), 0.5
            )

    use_cv_thr = st.toggle(
        f"Gunakan Ambang CV Optimal ({pkg['optimal_threshold']:.2f}, Precision ≥ 0.15) alih-alih Default 0.50",
        value=True,
    )

# Inference
x_vec = np.array([[inputs[f] for f in feature_names]], dtype=float)
prob = float(pkg["pipeline"].predict_proba(x_vec)[0, 1])
thr = float(pkg["optimal_threshold"] if use_cv_thr else pkg["default_threshold"])
is_alert = prob >= thr
local_lift = prob / max(float(pkg["train_prevalence"]), 1e-6)

with result_col:
    st.markdown("#### Risk Alert Panel")
    if is_alert:
        status_title = "Peringatan dini hipoglikemia"
        status_color = COLORS["alert"]
        status_desc = "Probabilitas melebihi ambang aktif. Disarankan pemantauan glukosa lebih ketat."
        advisory_bg = "#FEF2F2"
        advisory_border = "#FECACA"
        advisory_text = (
            "Saran pemantauan edukatif: Lakukan verifikasi glukosa kapiler lebih dekat dengan jadwal "
            "berikutnya, perhatikan gejala awal hipoglikemia, dan diskusikan pola penurunan glukosa "
            "dengan tenaga kesehatan."
        )
    elif prob >= thr * 0.75:
        status_title = "Waspada (mendekati ambang)"
        status_color = COLORS["warning"]
        status_desc = "Probabilitas berada di bawah ambang peringatan namun cukup dekat dengan batas keputusan."
        advisory_bg = "#FFFBEB"
        advisory_border = "#FDE68A"
        advisory_text = (
            "Saran pemantauan edukatif: Pantau tren perubahan glukosa pada pengukuran berikutnya "
            "terutama jika terdapat riwayat insulin aktif atau penurunan BG cepat."
        )
    else:
        status_title = "Risiko rendah (normoglikemia)"
        status_color = COLORS["safe"]
        status_desc = "Probabilitas berada jauh di bawah ambang peringatan aktif."
        advisory_bg = "#ECFDF5"
        advisory_border = "#A7F3D0"
        advisory_text = (
            "Saran pemantauan edukatif: Lanjutkan jadwal pemantauan glukosa rutin sesuai arahan "
            "tenaga kesehatan yang merawat."
        )

    prob_pct = min(max(prob * 100.0, 0.0), 100.0)
    thr_pct = min(max(thr * 100.0, 0.0), 100.0)

    # Contextual clinical readouts for key inputs
    bg_ctx = (
        "Mendekati batas < 70 mg/dL"
        if inputs["bg_last"] < 90
        else ("Rentang target" if inputs["bg_last"] <= 180 else "Di atas 180 mg/dL")
    )

    st.markdown(
        f"""
        <div class="gg-card" style="border:1px solid #E7E5E0;border-left:4px solid {status_color};background:#FFFFFF;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <span class="mono" style="font-size:0.78rem;font-weight:500;color:#475569;">
                    Model: {pkg['model_name']} ({scenario})
                </span>
                <span class="gg-badge gg-badge-teal">BG terakhir: {inputs['bg_last']:.0f} mg/dL · {bg_ctx}</span>
            </div>
            <div class="gg-serif" style="font-size:1.4rem;font-weight:600;color:{status_color};margin:0 0 6px 0;">
                {status_title}
            </div>
            <div style="font-size:0.88rem;color:#475569;margin-bottom:14px;line-height:1.5;">{status_desc}</div>

            <div style="margin-bottom:14px;">
                <div style="display:flex;justify-content:space-between;font-size:0.76rem;color:#475569;">
                    <span>Skor probabilitas terhadap ambang aktif ({thr:.2f})</span>
                    <span class="mono" style="font-weight:600;color:{status_color};">{prob_pct:.1f}%</span>
                </div>
                <div class="gg-prob-track">
                    <div class="gg-prob-fill" style="width:{prob_pct:.1f}%;background:{status_color};"></div>
                    <div class="gg-prob-marker" style="left:{thr_pct:.1f}%;" title="Ambang aktif {thr:.2f}"></div>
                </div>
                <div class="mono" style="display:flex;justify-content:space-between;font-size:0.7rem;color:#64748B;">
                    <span>0.00</span>
                    <span>Garis hitam = Ambang {thr:.2f}</span>
                    <span>1.00</span>
                </div>
            </div>

            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:14px;">
                <div style="background:#FAF9F6;border-radius:8px;padding:12px;border:1px solid #E7E5E0;">
                    <div style="font-size:0.78rem;color:#475569;margin-bottom:4px;">Probabilitas</div>
                    <div class="mono" style="font-size:1.35rem;font-weight:600;color:{status_color};">{prob:.3f}</div>
                </div>
                <div style="background:#FAF9F6;border-radius:8px;padding:12px;border:1px solid #E7E5E0;">
                    <div style="font-size:0.78rem;color:#475569;margin-bottom:4px;">Ambang aktif</div>
                    <div class="mono" style="font-size:1.35rem;font-weight:600;color:#0F172A;">{thr:.2f}</div>
                </div>
                <div style="background:#FAF9F6;border-radius:8px;padding:12px;border:1px solid #E7E5E0;">
                    <div style="font-size:0.78rem;color:#475569;margin-bottom:4px;">Rasio vs prevalensi</div>
                    <div class="mono" style="font-size:1.35rem;font-weight:600;color:#0369A1;">{local_lift:.2f}×</div>
                </div>
            </div>

            <div style="background:{advisory_bg};border:1px solid {advisory_border};border-radius:8px;padding:12px 14px;font-size:0.84rem;color:#0F172A;line-height:1.5;">
                {advisory_text}
            </div>
        </div>
        """,
        unsafe_allow_html=True,
    )

    # Extract Decision Tree path explainer
    st.markdown("#### Alasan Fitur & Jalur Aturan If-Then Pemicu")
    rules = extract_dt_decision_path(pkg["dt_rule_explainer"], x_vec[0], feature_names)
    rule_lines = "\n".join(f"  {i + 1}. IF {r}" for i, r in enumerate(rules)) if rules else "  (Node akar langsung)"
    panel_text = (
        f"Skenario     : {scenario} ({len(feature_names)} fitur)\n"
        f"Pipeline     : {pkg['model_name']} | Params: {pkg['best_params']}\n"
        f"Prevalensi   : {pkg['train_prevalence'] * 100:.2f}% (Train 42 Unit)\n"
        f"Jalur Aturan Decision Tree Pemicu:\n{rule_lines}\n"
        f"  => THEN P(BG_next < 70) = {prob:.3f} [{'ALERT' if is_alert else 'SAFE'}]"
    )
    st.markdown(f'<div class="gg-code-panel">{panel_text}</div>', unsafe_allow_html=True)

render_medical_disclaimer()
