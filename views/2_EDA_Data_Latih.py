"""Modul 2: Eksplorasi Data (Khusus 42 Unit Pasien Latih)."""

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

eda = load_json_artifact("eda_train_stats.json")
kpi = eda["kpi"]
guard = eda["meta"]["leakage_guard"]

render_page_header(
    title="Modul 2 — Eksplorasi Data Latih (EDA)",
    subtitle=(
        "Analisis distribusi target, profil glukosa per jam & jenis pengukuran, rasio pencatat "
        "elektronik vs kertas, dan tingkat missingness 24 jam"
    ),
    badge_text=f"Train-Only · {guard['n_units']} Unit · Holdout Terkunci",
    badge_style="blue",
)

c1, c2, c3, c4 = st.columns(4)
with c1:
    render_kpi_card(
        "Prevalensi Latih",
        f"{kpi['train_positive_rate'] * 100:.2f}%",
        f"Dari {kpi['train_instances']:,} instance latih",
        delta_color=COLORS["alert"],
    )
with c2:
    render_kpi_card(
        "Median Glukosa Target",
        f"{kpi['median_bg_mg_dl']:.0f} mg/dL",
        f"IQR: {kpi['iqr_bg_mg_dl'][0]:.0f}–{kpi['iqr_bg_mg_dl'][1]:.0f} mg/dL",
    )
with c3:
    render_kpi_card(
        "Rasio Pencatat Elektronik",
        f"{kpi['electronic_unit_ratio'] * 100:.1f}%",
        "Sisanya catatan kertas (slot jam tetap)",
        delta_color=COLORS["secondary"],
    )
with c4:
    render_kpi_card(
        "Rata-rata Missing 24 Jam",
        f"{kpi['mean_missing_24h_pct']:.1f}%",
        "Sifat alami catatan klinis harian jarang",
        delta_color=COLORS["warning"],
    )

st.markdown("")
r1c1, r1c2 = st.columns([4, 6])

with r1c1:
    td = pd.DataFrame(eda["target_distribution"])
    fig_t = go.Figure(
        go.Bar(
            x=td["label"],
            y=td["count"],
            text=[f"{c:,} ({p:.2f}%)" for c, p in zip(td["count"], td["pct"])],
            textposition="outside",
            marker_color=[COLORS["safe"], COLORS["alert"]],
        )
    )
    fig_t.update_layout(
        title="Distribusi Target pada 42 Unit Latih",
        yaxis_title="Jumlah Instance",
        height=330,
        margin=dict(l=20, r=20, t=45, b=20),
        paper_bgcolor="#FFFFFF",
        plot_bgcolor="#FFFFFF",
        font=dict(family="Plus Jakarta Sans", color=COLORS["text"]),
    )
    st.plotly_chart(fig_t, use_container_width=True)

with r1c2:
    gh = pd.DataFrame(eda["glucose_by_hour"])
    fig_h = go.Figure()
    fig_h.add_trace(
        go.Scatter(
            x=gh["hour"],
            y=gh["q75"],
            mode="lines",
            line=dict(width=0),
            showlegend=False,
            hoverinfo="skip",
        )
    )
    fig_h.add_trace(
        go.Scatter(
            x=gh["hour"],
            y=gh["q25"],
            mode="lines",
            line=dict(width=0),
            fill="tonexty",
            fillcolor="rgba(15, 118, 110, 0.16)",
            name="IQR (Q25–Q75)",
        )
    )
    fig_h.add_trace(
        go.Scatter(
            x=gh["hour"],
            y=gh["median"],
            mode="lines+markers",
            line=dict(color=COLORS["primary"], width=2.5),
            name="Median BG (mg/dL)",
        )
    )
    fig_h.add_hline(
        y=70,
        line_dash="dash",
        line_color=COLORS["alert"],
        annotation_text="Batas Hipoglikemia (70 mg/dL)",
        annotation_position="bottom right",
    )
    fig_h.update_layout(
        title="Profil Glukosa Darah per Jam (0–23) — Median & IQR",
        xaxis_title="Jam Pengukuran (0–23)",
        yaxis_title="Glukosa (mg/dL)",
        height=330,
        margin=dict(l=20, r=20, t=45, b=20),
        paper_bgcolor="#FFFFFF",
        plot_bgcolor="#FFFFFF",
        legend=dict(orientation="h", y=1.08, x=1, xanchor="right"),
        font=dict(family="Plus Jakarta Sans", color=COLORS["text"]),
    )
    st.plotly_chart(fig_h, use_container_width=True)

r2c1, r2c2 = st.columns([5, 5])

with r2c1:
    gm = pd.DataFrame(eda["glucose_by_measurement_type"])
    fig_m = go.Figure()
    for _, row in gm.iterrows():
        lbl = f"{row['label']} ({row['code']})"
        fig_m.add_trace(
            go.Box(
                x=[lbl],
                name=lbl,
                q1=[row["q25"]],
                median=[row["median"]],
                q3=[row["q75"]],
                lowerfence=[row["min_whisker"]],
                upperfence=[row["max_whisker"]],
                marker_color=COLORS["secondary"],
                showlegend=False,
            )
        )
    fig_m.add_hline(y=70, line_dash="dash", line_color=COLORS["alert"])
    fig_m.update_layout(
        title="Distribusi Glukosa per Jenis Pengukuran (P5–P95)",
        yaxis_title="Glukosa (mg/dL)",
        height=340,
        margin=dict(l=20, r=20, t=45, b=40),
        paper_bgcolor="#FFFFFF",
        plot_bgcolor="#FFFFFF",
        font=dict(family="Plus Jakarta Sans", color=COLORS["text"]),
    )
    st.plotly_chart(fig_m, use_container_width=True)

with r2c2:
    sub_tab1, sub_tab2 = st.tabs(["Persentase Missing 24 Jam", "Elektronik vs Kertas"])
    with sub_tab1:
        ms = pd.DataFrame(eda["missingness_24h"]).sort_values("missing_pct", ascending=True)
        fig_ms = go.Figure(
            go.Bar(
                y=ms["feature"],
                x=ms["missing_pct"],
                orientation="h",
                text=[f"{v:.1f}%" for v in ms["missing_pct"]],
                textposition="outside",
                marker_color=[COLORS["primary"] if s == "K2" else COLORS["warning"] for s in ms["scenario"]],
            )
        )
        fig_ms.update_layout(
            title="Persentase Missing Fitur Jendela 24 Jam (Train)",
            xaxis_title="Missing (%)",
            xaxis_range=[0, max(ms["missing_pct"].max() * 1.18, 10)],
            height=295,
            margin=dict(l=10, r=30, t=40, b=20),
            paper_bgcolor="#FFFFFF",
            plot_bgcolor="#FFFFFF",
            font=dict(family="Plus Jakarta Sans", color=COLORS["text"]),
        )
        st.plotly_chart(fig_ms, use_container_width=True)

    with sub_tab2:
        rs = pd.DataFrame(eda["record_source_breakdown"])
        fig_rs = go.Figure(
            go.Bar(
                x=rs["label"],
                y=rs["n_instances"],
                text=[
                    f"{n:,} inst ({u} unit | Hipo {r*100:.1f}%)"
                    for n, u, r in zip(rs["n_instances"], rs["n_units"], rs["hypo_rate"])
                ],
                textposition="outside",
                marker_color=[COLORS["primary"], COLORS["secondary"]],
            )
        )
        fig_rs.update_layout(
            title="Proporsi Pencatat Elektronik vs Catatan Kertas (42 Unit)",
            yaxis_title="Jumlah Instance",
            height=295,
            margin=dict(l=20, r=20, t=40, b=20),
            paper_bgcolor="#FFFFFF",
            plot_bgcolor="#FFFFFF",
            font=dict(family="Plus Jakarta Sans", color=COLORS["text"]),
        )
        st.plotly_chart(fig_rs, use_container_width=True)

notes_html = "".join(f"<li>{n}</li>" for n in eda["editorial_notes"])
st.markdown(
    f"""
    <div class="gg-card" style="background:#F8FAFC;">
        <div style="font-weight:600;color:#0F172A;margin-bottom:8px;">Catatan Klinis &amp; Transparansi Sinyal</div>
        <ul style="margin:0;padding-left:20px;font-size:0.86rem;color:#475569;line-height:1.6;">{notes_html}</ul>
    </div>
    """,
    unsafe_allow_html=True,
)
