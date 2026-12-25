"""Modul 4: Interpretabilitas & Analisis Ambang Out-of-Fold (E4)."""

from __future__ import annotations

import pandas as pd
import plotly.graph_objects as go
import streamlit as st

from src.ui_helpers import (
    COLORS,
    apply_clinical_theme,
    load_json_artifact,
    load_text_artifact,
    render_page_header,
    render_sidebar_protocol,
)

apply_clinical_theme()
render_sidebar_protocol()

exp = load_json_artifact("experiment_results.json")
dt_rules_all = load_text_artifact("dt_rules.txt")

render_page_header(
    title="Modul 4 — Interpretabilitas & Analisis Ambang (E4)",
    subtitle=(
        "Perbandingan ambang default 0.50 vs ambang out-of-fold CV (syarat Precision ≥ 0.15), "
        "Permutation Importance fitur, dan aturan if-then Decision Tree"
    ),
    badge_text="E4 Kalibrasi Ambang · Tanpa SMOTE",
    badge_style="teal",
)

scenario = st.segmented_control(
    "Pilih Skenario Fitur untuk Diinspeksi:",
    options=["K1", "K2", "K3"],
    format_func=lambda s: {"K1": "K1 — 3 Fitur Minimal", "K2": "K2 — 10 Fitur Tren 24j", "K3": "K3 — 18 Fitur Lengkap"}[s],
    default="K3",
)
scen_data = exp["e4_interpretability"]["by_scenario"][scenario]
sweep_df = pd.DataFrame(scen_data["threshold_sweep"]).sort_values("threshold").reset_index(drop=True)
opt_thr = round(float(scen_data["optimal_cv_threshold"]), 2)

# Session state for quick preset buttons synchronized with 0.01 grid
state_key = f"thr_slider_{scenario}"
if state_key not in st.session_state:
    st.session_state[state_key] = opt_thr

col_l, col_r = st.columns([1.2, 1.5], gap="large")

with col_l:
    st.markdown(
        f"""
        <div style="margin-bottom:12px;">
            <div style="font-size:1.05rem;font-weight:600;color:#0F172A;margin-bottom:6px;">
                Simulasi Ambang Keputusan
            </div>
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:0.82rem;color:#475569;">
                <span>Model terpilih:</span>
                <span class="gg-badge gg-badge-teal">{scen_data['best_model_name']} · {scenario}</span>
                <span class="gg-badge gg-badge-blue">Latih {scen_data.get('train_time_sec', 0.0):.3f} dtk · Pred {scen_data.get('predict_time_ms', 0.0):.1f} ms</span>
            </div>
        </div>
        """,
        unsafe_allow_html=True,
    )

    b1, b2 = st.columns(2, gap="small")
    with b1:
        if st.button("Default (0.50)", use_container_width=True):
            st.session_state[state_key] = 0.50
    with b2:
        if st.button(f"CV Optimal ({opt_thr:.2f})", type="primary", use_container_width=True):
            st.session_state[state_key] = opt_thr

    active_thr = st.slider(
        "Geser Ambang Probabilitas Peringatan:",
        min_value=0.01,
        max_value=0.99,
        step=0.01,
        key=state_key,
    )

    # Exact match lookup on 0.01 grid
    nearest_idx = (sweep_df["threshold"] - active_thr).abs().idxmin()
    cur_row = sweep_df.loc[nearest_idx]
    cur_thr = float(cur_row["threshold"])
    def_m = scen_data["default_metrics"]

    comp_df = pd.DataFrame(
        [
            {
                "Metrik": "Ambang",
                "Default (0.50)": "0.50",
                f"Aktif ({cur_thr:.2f})": f"{cur_thr:.2f}",
            },
            {
                "Metrik": "Recall",
                "Default (0.50)": f"{def_m['recall']:.4f}",
                f"Aktif ({cur_thr:.2f})": f"{cur_row['recall']:.4f}",
            },
            {
                "Metrik": "Precision",
                "Default (0.50)": f"{def_m['precision']:.4f}",
                f"Aktif ({cur_thr:.2f})": f"{cur_row['precision']:.4f}",
            },
            {
                "Metrik": "F2-Score",
                "Default (0.50)": f"{def_m['f2']:.4f}",
                f"Aktif ({cur_thr:.2f})": f"{cur_row['f2']:.4f}",
            },
            {
                "Metrik": "Lift",
                "Default (0.50)": f"{def_m['lift']:.2f}×",
                f"Aktif ({cur_thr:.2f})": f"{cur_row['lift']:.2f}×",
            },
            {
                "Metrik": "Alert Rate",
                "Default (0.50)": f"{def_m['alert_rate'] * 100:.1f}%",
                f"Aktif ({cur_thr:.2f})": f"{cur_row['alert_rate'] * 100:.1f}%",
            },
        ]
    )
    st.dataframe(comp_df, use_container_width=True, hide_index=True)

with col_r:
    fig_sw = go.Figure()
    fig_sw.add_trace(
        go.Scatter(
            x=sweep_df["threshold"],
            y=sweep_df["recall"],
            mode="lines",
            name="Recall",
            line=dict(color=COLORS["primary"], width=2.5),
        )
    )
    fig_sw.add_trace(
        go.Scatter(
            x=sweep_df["threshold"],
            y=sweep_df["precision"],
            mode="lines",
            name="Precision",
            line=dict(color=COLORS["secondary"], width=2.5),
        )
    )
    fig_sw.add_trace(
        go.Scatter(
            x=sweep_df["threshold"],
            y=sweep_df["f2"],
            mode="lines",
            name="F2-Score",
            line=dict(color=COLORS["warning"], width=2.2, dash="dot"),
        )
    )
    fig_sw.add_hline(
        y=0.15,
        line_dash="dash",
        line_color=COLORS["alert"],
        line_width=1.5,
        annotation_text="Min Precision = 0.15",
        annotation_position="top right",
    )
    fig_sw.add_vline(
        x=0.50,
        line_dash="dash",
        line_width=1.5,
        line_color="#64748B",
        annotation_text="Default 0.50",
        annotation_position="top right",
    )
    fig_sw.add_vline(
        x=cur_thr,
        line_dash="dash",
        line_width=2,
        line_color="#0F172A",
        annotation_text=f"Aktif {cur_thr:.2f}",
        annotation_position="top left",
    )
    fig_sw.update_layout(
        title=dict(text=f"Kurva Precision, Recall & F2 ({scenario})", x=0.02, y=0.95),
        xaxis=dict(range=[0, 1], title="Ambang Probabilitas", gridcolor="#E2E8F0"),
        yaxis=dict(range=[0, 1.05], title="Skor Metrik", gridcolor="#E2E8F0"),
        height=420,
        margin=dict(t=56, b=72, l=48, r=24),
        paper_bgcolor="#FFFFFF",
        plot_bgcolor="#FFFFFF",
        legend=dict(orientation="h", y=-0.22, x=0.5, xanchor="center"),
        font=dict(family="Plus Jakarta Sans", color=COLORS["text"]),
    )
    st.plotly_chart(fig_sw, use_container_width=True)

st.markdown("---")
b_left, b_right = st.columns([5, 5], gap="large")

with b_left:
    perm_df = pd.DataFrame(scen_data["permutation_importance"]).head(10).iloc[::-1]
    fig_p = go.Figure(
        go.Bar(
            y=perm_df["feature"],
            x=perm_df["importance_mean"],
            orientation="h",
            error_x=dict(type="data", array=perm_df["importance_std"], color="#475569"),
            marker_color=COLORS["primary"],
        )
    )
    fig_p.update_layout(
        title=dict(text=f"Permutation Importance OOF Top 10 ({scenario})", x=0.02, y=0.95),
        xaxis=dict(title="Penurunan PR-AUC pada Fold Validasi", gridcolor="#E7E5E0"),
        height=380,
        margin=dict(t=56, b=40, l=24, r=24),
        paper_bgcolor="#FFFFFF",
        plot_bgcolor="#FFFFFF",
        font=dict(family="Plus Jakarta Sans", color=COLORS["text"]),
    )
    st.plotly_chart(fig_p, use_container_width=True)

with b_right:
    st.markdown(
        f"""
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
            <span style="font-size:1.05rem;font-weight:600;color:#0F172A;">
                Aturan If-Then Decision Tree ({scenario})
            </span>
            <span class="gg-badge gg-badge-teal">
                Kedalaman: {scen_data.get('dt_depth', '-')} · Jumlah Daun: {scen_data.get('dt_n_leaves', '-')}
            </span>
        </div>
        """,
        unsafe_allow_html=True,
    )
    marker = f"=== DECISION TREE RULES — SCENARIO {scenario}"
    section = dt_rules_all
    if marker in dt_rules_all:
        part = dt_rules_all.split(marker, 1)[1]
        if "=== DECISION TREE RULES — SCENARIO" in part:
            part = part.split("=== DECISION TREE RULES — SCENARIO", 1)[0]
        section = marker + part.strip()
    st.markdown(
        f'<div class="gg-code-panel" style="max-height:340px;overflow-y:auto;">{section}</div>',
        unsafe_allow_html=True,
    )
