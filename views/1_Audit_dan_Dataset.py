"""Modul 1: Audit Kualitas Data & Kamus 18 Fitur (< T)."""

from __future__ import annotations

import pandas as pd
import plotly.graph_objects as go
import streamlit as st

from src.ui_helpers import (
    COLORS,
    apply_clinical_theme,
    load_json_artifact,
    render_kpi_card,
    render_page_header,
    render_sidebar_protocol,
)

apply_clinical_theme()
render_sidebar_protocol()

audit = load_json_artifact("audit_summary.json")
funnel = audit["funnel"]
target_s = audit["target_summary"]
split_s = audit["split_summary"]

render_page_header(
    title="Modul 1 — Audit Kualitas Data & Kamus 18 Fitur",
    subtitle=(
        "Verifikasi integritas data mentah UCI Diabetes AIM-94, konsolidasi 70 file menjadi 52 unit pasien, "
        "dan spesifikasi 18 fitur kumulatif ketat < T (K1, K2, K3)"
    ),
    badge_text="Zero Leakage Verified · Overlap Unit = 0",
    badge_style="safe",
)

# 4 KPI Cards
c1, c2, c3, c4 = st.columns(4)
with c1:
    render_kpi_card(
        "Baris Mentah → Valid",
        f"{funnel[0]['count']:,} → {funnel[1]['count']:,}",
        f"{funnel[1]['pct_of_raw']:.2f}% dipertahankan pasca audit",
    )
with c2:
    render_kpi_card(
        "Unit Pasien Terkonsolidasi",
        f"{funnel[2]['count']} Unit",
        f"Dari 70 file mentah ({split_s['train_units']} Latih / {split_s['holdout_units']} Holdout)",
    )
with c3:
    render_kpi_card(
        "Instance Prediksi (< T)",
        f"{target_s['total_instances']:,}",
        f"Train: {split_s['train_instances']:,} | Holdout: {split_s['holdout_instances']:,}",
    )
with c4:
    render_kpi_card(
        "Kelas Positif (< 70 mg/dL)",
        f"{target_s['positive_rate'] * 100:.2f}%",
        f"{target_s['positive_count']:,} positif / {target_s['negative_count']:,} negatif",
        delta_color=COLORS["alert"],
    )

st.markdown("")
tab1, tab2, tab3 = st.tabs(
    ["Alur & Temuan Audit", "Kamus 18 Fitur (K1 / K2 / K3)", "Profil 52 Unit Pasien"]
)

with tab1:
    col_l, col_r = st.columns([4.5, 5.5])
    with col_l:
        fig = go.Figure(
            go.Funnel(
                y=[f["label"] for f in funnel],
                x=[f["count"] for f in funnel],
                textinfo="value+percent initial",
                marker={
                    "color": [COLORS["secondary"], COLORS["primary"], "#0D9488", "#115E59"],
                    "line": {"width": 1, "color": "#FFFFFF"},
                },
            )
        )
        fig.update_layout(
            title="Alur Reduksi & Konsolidasi Dataset AIM-94",
            margin=dict(l=10, r=20, t=45, b=10),
            height=360,
            paper_bgcolor="#FFFFFF",
            plot_bgcolor="#FFFFFF",
            font=dict(family="Plus Jakarta Sans", color=COLORS["text"]),
        )
        st.plotly_chart(fig, use_container_width=True)

    with col_r:
        st.markdown("#### Tabel Temuan Audit Kualitas Data")
        findings_df = pd.DataFrame(audit["audit_findings"]).rename(
            columns={
                "code": "Kode",
                "category": "Kategori",
                "description": "Temuan Audit",
                "affected_rows": "Baris Terdampak",
                "action": "Tindakan",
            }
        )
        st.dataframe(findings_df, use_container_width=True, hide_index=True, height=315)

with tab2:
    scen_filter = st.segmented_control(
        "Filter Cakupan Skenario Fitur Kumulatif:",
        options=["Semua (18)", "K1 (3 Fitur)", "K2 (10 Fitur)", "K3 (18 Fitur)"],
        default="Semua (18)",
    )
    feat_df = pd.DataFrame(audit["feature_dictionary"])
    if scen_filter == "K1 (3 Fitur)":
        feat_df = feat_df[feat_df["scenario_min"] == "K1"]
    elif scen_filter == "K2 (10 Fitur)":
        feat_df = feat_df[feat_df["scenario_min"].isin(["K1", "K2"])]

    show_cols = ["order", "name", "scenario_min", "dtype", "unit", "window", "description"]
    st.dataframe(
        feat_df[show_cols].rename(
            columns={
                "order": "#",
                "name": "Nama Fitur",
                "scenario_min": "Grup",
                "dtype": "Tipe",
                "unit": "Satuan",
                "window": "Jendela Kausal (< T)",
                "description": "Definisi Klinis",
            }
        ),
        use_container_width=True,
        hide_index=True,
        height=440,
    )

with tab3:
    units_df = pd.DataFrame(audit["patient_units"])
    units_df["merged_files"] = units_df["merged_files"].apply(lambda x: ", ".join(x))
    units_df["positive_rate"] = (units_df["positive_rate"] * 100).round(2)
    split_filter = st.radio(
        "Filter Split Unit Pasien:",
        ["Semua (52)", "Train (42)", "Holdout (10)"],
        horizontal=True,
    )
    if split_filter == "Train (42)":
        units_df = units_df[units_df["split"] == "train"]
    elif split_filter == "Holdout (10)":
        units_df = units_df[units_df["split"] == "holdout"]

    st.dataframe(
        units_df[
            ["unit_id", "split", "record_source", "n_source_files", "merged_files", "valid_rows", "instances", "positive_rate"]
        ].rename(
            columns={
                "unit_id": "Unit",
                "split": "Split",
                "record_source": "Sumber Catatan",
                "n_source_files": "Jml File",
                "merged_files": "File Tergabung",
                "valid_rows": "Baris Valid",
                "instances": "Instance",
                "positive_rate": "Positif (%)",
            }
        ),
        use_container_width=True,
        hide_index=True,
        height=420,
    )
