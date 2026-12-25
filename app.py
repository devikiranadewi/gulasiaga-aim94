"""GlucoGuard AIM-94 — Router st.navigation & Halaman Ringkasan Eksekutif Editorial."""

from __future__ import annotations

import streamlit as st

from src.ui_helpers import (
    apply_clinical_theme,
    load_json_artifact,
    render_kpi_card,
    render_medical_disclaimer,
    render_sidebar_protocol,
)

st.set_page_config(
    page_title="GlucoGuard AIM-94 — Prediksi Dini Hipoglikemia",
    page_icon=":material/monitor_heart:",
    layout="wide",
    initial_sidebar_state="expanded",
)


def render_ringkasan() -> None:
    apply_clinical_theme()
    render_sidebar_protocol()

    audit = load_json_artifact("audit_summary.json")
    exp = load_json_artifact("experiment_results.json")

    best_cv = max(exp["cv_matrix"], key=lambda r: r["cv_pr_auc_mean"])
    best_ho = next(
        (h for h in exp["holdout_bootstrap"] if h["scenario"] == best_cv["scenario"] and h["role"] == "best_main"),
        exp["holdout_bootstrap"][0],
    )
    target_s = audit["target_summary"]
    split_s = audit["split_summary"]
    funnel = audit["funnel"]

    # 1. Strip Alur Pipeline 4 Tahap (terinspirasi GraduAItion)
    st.markdown(
        f"""
        <div class="gg-pipeline-strip">
            <div class="gg-pipeline-step">
                <div class="gg-pipeline-num">01 · Arsip UCI AIM-94</div>
                <div class="gg-pipeline-title">{funnel[0]['count']:,} baris → {funnel[2]['count']} unit</div>
                <div class="gg-pipeline-sub">{funnel[1]['count']:,} baris valid pasca audit</div>
            </div>
            <div class="gg-pipeline-step">
                <div class="gg-pipeline-num">02 · Fitur Kausal &lt; T</div>
                <div class="gg-pipeline-title">18 fitur kumulatif</div>
                <div class="gg-pipeline-sub">Skenario K1 (3), K2 (10), K3 (18)</div>
            </div>
            <div class="gg-pipeline-step">
                <div class="gg-pipeline-num">03 · Validasi E0–E5</div>
                <div class="gg-pipeline-title">CV 5-Fold × 3 · Tanpa SMOTE</div>
                <div class="gg-pipeline-sub">{split_s['train_units']} unit latih / {split_s['holdout_units']} holdout</div>
            </div>
            <div class="gg-pipeline-step">
                <div class="gg-pipeline-num">04 · Simulator Klinis</div>
                <div class="gg-pipeline-title">Pipeline .joblib + Aturan DT</div>
                <div class="gg-pipeline-sub">Siap inferensi lokal &amp; demo offline</div>
            </div>
        </div>
        """,
        unsafe_allow_html=True,
    )

    # 2. Hero 2 Kolom Editorial
    hero_l, hero_r = st.columns([1.25, 1], gap="large")

    with hero_l:
        st.markdown(
            """
            <div class="gg-hero-card">
                <div class="gg-hero-eyebrow">Penambangan Data · UDINUS 2026 · UCI Diabetes AIM-94</div>
                <h1 class="gg-hero-headline">
                    Peringatan Dini <span class="gg-hero-accent">Hipoglikemia</span> Berbasis Catatan Klinis
                </h1>
                <p style="font-size:0.95rem;color:#475569;line-height:1.65;margin:0 0 16px 0;">
                    GlucoGuard AIM-94 mengevaluasi risiko glukosa darah berikutnya turun di bawah
                    <strong>70 mg/dL</strong> menggunakan 18 fitur kausal ketat sebelum waktu prediksi
                    <code>T</code>, pemisahan 80:20 berbasis unit pasien tanpa kebocoran data, serta
                    kalibrasi ambang out-of-fold tanpa SMOTE.
                </p>
                <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
                    <span class="gg-badge gg-badge-teal">Artifacts Terlatih · Offline Ready</span>
                    <span class="gg-badge gg-badge-safe">Overlap Unit = 0</span>
                    <span class="gg-badge gg-badge-blue">1.000× Bootstrap CI</span>
                </div>
            </div>
            """,
            unsafe_allow_html=True,
        )
        cta1, cta2 = st.columns(2, gap="small")
        with cta1:
            if st.button("Buka Simulator Prediksi →", type="primary", use_container_width=True):
                st.switch_page("views/5_Simulator_Prediksi.py")
        with cta2:
            if st.button("Lihat Evaluasi Model E0–E5", use_container_width=True):
                st.switch_page("views/3_Evaluasi_Model.py")

    with hero_r:
        prev_cv = exp["e0_baselines"][0]["cv_pr_auc"]
        st.markdown(
            f"""
            <div class="gg-hero-card" style="border-left:4px solid #0F766E;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
                    <span style="font-size:0.84rem;font-weight:600;color:#0F172A;">Snapshot Model Terbaik</span>
                    <span class="gg-badge gg-badge-teal">{best_cv['model']} · {best_cv['scenario']}</span>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px;">
                    <div style="background:#FAF9F6;border:1px solid #E7E5E0;border-radius:8px;padding:12px;">
                        <div style="font-size:0.76rem;color:#64748B;">CV PR-AUC (15 Folds)</div>
                        <div class="mono" style="font-size:1.35rem;font-weight:600;color:#0F766E;">{best_cv['cv_pr_auc_mean']:.4f}</div>
                        <div class="mono" style="font-size:0.72rem;color:#475569;">vs prevalensi {prev_cv:.4f}</div>
                    </div>
                    <div style="background:#FAF9F6;border:1px solid #E7E5E0;border-radius:8px;padding:12px;">
                        <div style="font-size:0.76rem;color:#64748B;">Holdout PR-AUC</div>
                        <div class="mono" style="font-size:1.35rem;font-weight:600;color:#0369A1;">{best_ho['pr_auc']['point']:.4f}</div>
                        <div class="mono" style="font-size:0.72rem;color:#475569;">CI [{best_ho['pr_auc']['ci_low']:.3f}, {best_ho['pr_auc']['ci_high']:.3f}]</div>
                    </div>
                </div>
                <div style="font-size:0.78rem;color:#475569;margin-bottom:6px;font-weight:500;">
                    Contoh Sinyal Pemicu (Ambang CV {best_ho['threshold_used']:.2f})
                </div>
                <div class="gg-code-panel" style="padding:12px 14px;font-size:0.76rem;">IF bg_last &lt;= 88.5 AND hypo_count_24h &gt;= 1
  THEN P(BG_next &lt; 70) meningkat signifikan
  Holdout Recall: {best_ho['recall']['point']:.3f} | Precision: {best_ho['precision']['point']:.3f}</div>
            </div>
            """,
            unsafe_allow_html=True,
        )

    st.markdown("")
    c1, c2, c3, c4 = st.columns(4)
    with c1:
        render_kpi_card(
            "Unit Pasien & Instance",
            f"{split_s['train_units'] + split_s['holdout_units']} Unit",
            f"{target_s['total_instances']:,} instance ({split_s['train_units']} latih / {split_s['holdout_units']} holdout)",
        )
    with c2:
        render_kpi_card(
            "Prevalensi Hipoglikemia",
            f"{target_s['positive_rate'] * 100:.2f}%",
            f"{target_s['positive_count']:,} kasus BG < 70 mg/dL",
            delta_color="#DC2626",
        )
    with c3:
        render_kpi_card(
            f"Best CV PR-AUC ({best_cv['model']} {best_cv['scenario']})",
            f"{best_cv['cv_pr_auc_mean']:.4f}",
            f"Baseline prevalensi: {prev_cv:.4f} (5-Fold × 3)",
        )
    with c4:
        render_kpi_card(
            f"Holdout PR-AUC ({best_ho['scenario']})",
            f"{best_ho['pr_auc']['point']:.4f}",
            f"95% CI: [{best_ho['pr_auc']['ci_low']:.3f}, {best_ho['pr_auc']['ci_high']:.3f}]",
            delta_color="#0369A1",
        )

    st.markdown("### Peta Alur Eksperimen & Navigasi 5 Modul")
    nav_cols = st.columns(5)
    modules = [
        ("1. Audit & Dataset", "views/1_Audit_dan_Dataset.py", "Alur 29.330 baris ke 52 unit, temuan audit dan kamus 18 fitur (< T)"),
        ("2. EDA Data Latih", "views/2_EDA_Data_Latih.py", "Eksplorasi khusus 42 unit latih: target, jam, sumber dan missingness"),
        ("3. Evaluasi E0–E5", "views/3_Evaluasi_Model.py", "9 kombinasi utama, E0/E5, Friedman/Wilcoxon-Holm dan 95% CI holdout"),
        ("4. Interpretabilitas", "views/4_Interpretabilitas.py", "Slider ambang E4 (0.5 vs CV >= 0.15), aturan DT dan Permutation Importance"),
        ("5. Simulator Prediksi", "views/5_Simulator_Prediksi.py", "Inferensi real-time K1/K2/K3 dari pipeline .joblib dan alasan pemicu"),
    ]
    for col, (title, page_path, desc) in zip(nav_cols, modules):
        with col:
            st.markdown(
                f"""
                <div class="gg-card" style="min-height:136px;">
                    <div style="font-weight:600;color:#0F766E;font-size:0.95rem;margin-bottom:8px;">{title}</div>
                    <div style="font-size:0.84rem;color:#475569;line-height:1.5;">{desc}</div>
                </div>
                """,
                unsafe_allow_html=True,
            )
            st.page_link(page_path, label="Buka Modul →", use_container_width=True)

    render_medical_disclaimer()


pages = [
    st.Page(render_ringkasan, title="Ringkasan", icon=":material/monitor_heart:", default=True),
    st.Page("views/1_Audit_dan_Dataset.py", title="Audit & Dataset", icon=":material/fact_check:", url_path="Audit_dan_Dataset"),
    st.Page("views/2_EDA_Data_Latih.py", title="EDA Data Latih", icon=":material/query_stats:", url_path="EDA_Data_Latih"),
    st.Page("views/3_Evaluasi_Model.py", title="Evaluasi Model", icon=":material/leaderboard:", url_path="Evaluasi_Model"),
    st.Page("views/4_Interpretabilitas.py", title="Interpretabilitas", icon=":material/tune:", url_path="Interpretabilitas"),
    st.Page("views/5_Simulator_Prediksi.py", title="Simulator Prediksi", icon=":material/medical_services:", url_path="Simulator_Prediksi"),
]

nav = st.navigation(pages)
nav.run()
