"""Modul 3: Evaluasi Komparatif Eksperimen E0–E5, Friedman/Wilcoxon-Holm & Bootstrap CI."""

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

exp = load_json_artifact("experiment_results.json")
cv_rows = exp["cv_matrix"]
ref_rows = exp["e5_reference_models"]
ho_rows = exp["holdout_bootstrap"]
stat_tests = exp["statistical_tests"]
e0_rows = exp["e0_baselines"]
e0_prev = next((b for b in e0_rows if b["id"] == "E0_prevalence"), e0_rows[0])
imp_rows = exp.get("e5_imputation_comparison", [])
src_rows = exp.get("e5_record_source_eval", [])
per_patient = exp.get("e3_per_patient_holdout", {})

render_page_header(
    title="Modul 3 — Komparasi Eksperimen E0–E5 & Uji Statistik",
    subtitle=(
        "Evaluasi 9 kombinasi utama (KNN 16, Decision Tree 48, Gaussian NB 9 × K1/K2/K3) pada Repeated "
        "Stratified Group 5-Fold × 3 dibandingkan baseline E0, rujukan E5, dan 10 unit holdout terkunci"
    ),
    badge_text="15 Folds Unik · 1.000× Cluster Bootstrap",
    badge_style="teal",
)

best_cv = max(cv_rows, key=lambda r: r["cv_pr_auc_mean"])
best_ho = next(
    (h for h in ho_rows if h["scenario"] == best_cv["scenario"] and h["role"] == "best_main"),
    ho_rows[0],
)
fried = stat_tests["friedman"]

c1, c2, c3, c4 = st.columns(4)
with c1:
    render_kpi_card(
        f"Terbaik CV ({best_cv['model']} {best_cv['scenario']})",
        f"{best_cv['cv_pr_auc_mean']:.4f}",
        f"SD 15-fold: ±{best_cv['cv_pr_auc_std']:.4f}",
    )
with c2:
    render_kpi_card(
        f"Holdout PR-AUC ({best_ho['scenario']})",
        f"{best_ho['pr_auc']['point']:.4f}",
        f"95% CI: [{best_ho['pr_auc']['ci_low']:.3f}, {best_ho['pr_auc']['ci_high']:.3f}]",
        delta_color=COLORS["secondary"],
    )
with c3:
    render_kpi_card(
        "Lift Holdout (vs Prevalensi)",
        f"{best_ho['lift']['point']:.2f}×",
        f"Recall: {best_ho['recall']['point']:.3f} · Prec: {best_ho['precision']['point']:.3f}",
    )
with c4:
    sig_lbl = "Signifikan (p < 0.05)" if fried["significant_005"] else "Tidak Signifikan"
    render_kpi_card(
        "Uji Friedman (15 Folds)",
        f"p = {fried['p_value']:.4f}",
        f"χ² = {fried['statistic']:.2f} · {sig_lbl}",
        delta_color=COLORS["safe"] if fried["significant_005"] else COLORS["warning"],
    )

st.markdown("")
st.markdown("#### Ringkasan Pemenang per Skenario (Model Arena)")
arena_cols = st.columns(3, gap="medium")
for col, scen in zip(arena_cols, ["K1", "K2", "K3"]):
    scen_best = max((r for r in cv_rows if r["scenario"] == scen), key=lambda r: r["cv_pr_auc_mean"])
    scen_ho = next(
        (h for h in ho_rows if h["scenario"] == scen and h["role"] == "best_main"),
        best_ho,
    )
    is_overall = scen_best["scenario"] == best_cv["scenario"] and scen_best["model"] == best_cv["model"]
    badge_cls = "gg-badge-teal" if is_overall else "gg-badge-blue"
    badge_txt = "Terbaik CV Keseluruhan" if is_overall else f"Terbaik {scen}"
    top_cls = "gg-arena-card gg-arena-card-top" if is_overall else "gg-arena-card"
    with col:
        st.markdown(
            f"""
            <div class="{top_cls}">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                    <span style="font-weight:600;color:#0F172A;font-size:0.96rem;">{scen_best['model']} ({scen})</span>
                    <span class="gg-badge {badge_cls}">{badge_txt}</span>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px;">
                    <div style="background:#FAF9F6;border-radius:8px;padding:8px 10px;border:1px solid #E7E5E0;">
                        <div style="font-size:0.74rem;color:#64748B;">CV PR-AUC</div>
                        <div class="mono" style="font-size:1.1rem;font-weight:600;color:#0F766E;">{scen_best['cv_pr_auc_mean']:.4f}</div>
                    </div>
                    <div style="background:#FAF9F6;border-radius:8px;padding:8px 10px;border:1px solid #E7E5E0;">
                        <div style="font-size:0.74rem;color:#64748B;">Holdout PR-AUC</div>
                        <div class="mono" style="font-size:1.1rem;font-weight:600;color:#0369A1;">{scen_ho['pr_auc']['point']:.4f}</div>
                    </div>
                </div>
                <div class="mono" style="font-size:0.74rem;color:#475569;margin-top:10px;">
                    Ambang CV: {scen_ho['threshold_used']:.2f} · Rec {scen_ho['recall']['point']:.3f} · Prec {scen_ho['precision']['point']:.3f}
                </div>
            </div>
            """,
            unsafe_allow_html=True,
        )

st.markdown("")
ctrl1, ctrl2 = st.columns([6, 4])
with ctrl1:
    metric_choice = st.segmented_control(
        "Pilih Metrik Grafik Komparasi CV (Ambang Out-of-Fold):",
        options=["pr_auc", "f2", "recall", "precision", "lift"],
        format_func=lambda x: {"pr_auc": "PR-AUC", "f2": "F2-Score", "recall": "Recall", "precision": "Precision", "lift": "Lift"}[x],
        default="pr_auc",
    )
with ctrl2:
    show_refs = st.toggle("Tampilkan Model Rujukan E5 (LR & RF) + Baseline E0", value=True)

fig = go.Figure()
model_colors = {"KNN": COLORS["secondary"], "DecisionTree": COLORS["primary"], "GaussianNB": "#64748B"}

for mname in ["KNN", "DecisionTree", "GaussianNB"]:
    ys = []
    for scen in ["K1", "K2", "K3"]:
        row = next(r for r in cv_rows if r["model"] == mname and r["scenario"] == scen)
        val = row["cv_pr_auc_mean"] if metric_choice == "pr_auc" else row["tuned_threshold_oof"][metric_choice]
        ys.append(val)
    fig.add_trace(
        go.Bar(
            name=mname,
            x=["K1 (3 Fitur)", "K2 (10 Fitur)", "K3 (18 Fitur)"],
            y=ys,
            text=[f"{v:.3f}" for v in ys],
            textposition="outside",
            marker_color=model_colors[mname],
        )
    )

if show_refs:
    if metric_choice == "pr_auc":
        fig.add_hline(
            y=e0_prev["cv_pr_auc"],
            line_dash="dot",
            line_color=COLORS["alert"],
            annotation_text=f"E0 Prevalensi ({e0_prev['cv_pr_auc']:.3f})",
        )
    for rrow in ref_rows:
        rval = rrow["cv_pr_auc"] if metric_choice == "pr_auc" else rrow["tuned_threshold_oof"][metric_choice]
        fig.add_trace(
            go.Scatter(
                x=["K3 (18 Fitur)"],
                y=[rval],
                mode="markers+text",
                name=f"E5 {rrow['model']}",
                text=[f"{rrow['model']}: {rval:.3f}"],
                textposition="top center",
                marker=dict(size=10, symbol="diamond", color=COLORS["warning"] if rrow["model"] == "RandomForest" else "#7C3AED"),
            )
        )

fig.update_layout(
    barmode="group",
    title=dict(text=f"Komparasi 9 Kombinasi Model ({metric_choice.upper()}) — CV 5-Fold × 3", x=0.02, y=0.95),
    yaxis=dict(title=metric_choice.upper(), gridcolor="#E7E5E0"),
    height=400,
    margin=dict(t=56, b=72, l=48, r=24),
    paper_bgcolor="#FFFFFF",
    plot_bgcolor="#FFFFFF",
    legend=dict(orientation="h", y=-0.22, x=0.5, xanchor="center"),
    font=dict(family="Plus Jakarta Sans", color=COLORS["text"]),
)
st.plotly_chart(fig, use_container_width=True)

tab1, tab2, tab3, tab4, tab5 = st.tabs(
    [
        "Matriks 9 Kombinasi & E0",
        "Holdout & Cluster Bootstrap CI",
        "Variasi Antar-Pasien (E3)",
        "E5 Imputasi & Elektronik vs Kertas",
        "Friedman & Wilcoxon-Holm",
    ]
)

with tab1:
    st.markdown("##### Baseline Trivial (E0)")
    e0_df = pd.DataFrame(e0_rows).rename(
        columns={
            "name": "Baseline E0",
            "cv_pr_auc": "PR-AUC CV",
            "holdout_pr_auc": "PR-AUC Holdout",
            "recall": "Recall (HO)",
            "precision": "Precision (HO)",
            "f2": "F2 (HO)",
            "lift": "Lift (HO)",
        }
    )
    st.dataframe(
        e0_df[["Baseline E0", "PR-AUC CV", "PR-AUC Holdout", "Recall (HO)", "Precision (HO)", "F2 (HO)", "Lift (HO)"]],
        use_container_width=True,
        hide_index=True,
    )

    st.markdown("##### Matriks 9 Kombinasi Utama (E1–E2) & Model Rujukan (E5)")
    flat_cv = []
    for r in cv_rows:
        t = r["tuned_threshold_oof"]
        flat_cv.append(
            {
                "Skenario": r["scenario"],
                "Model": r["model"],
                "Grid": r.get("grid_size", "-"),
                "PR-AUC CV": r["cv_pr_auc_mean"],
                "SD Fold": r["cv_pr_auc_std"],
                "Ambang CV": t["threshold"],
                "Recall": t["recall"],
                "Precision": t["precision"],
                "F2": t["f2"],
                "Lift": t["lift"],
                "Latih (dtk)": r.get("train_time_sec", 0.0),
                "Prediksi (ms)": r.get("predict_time_ms", 0.0),
            }
        )
    for r in ref_rows:
        t = r["tuned_threshold_oof"]
        flat_cv.append(
            {
                "Skenario": "K3 (E5 Ref)",
                "Model": r["model"],
                "Grid": "-",
                "PR-AUC CV": r["cv_pr_auc"],
                "SD Fold": r["cv_pr_auc_std"],
                "Ambang CV": t["threshold"],
                "Recall": t["recall"],
                "Precision": t["precision"],
                "F2": t["f2"],
                "Lift": t["lift"],
                "Latih (dtk)": r.get("train_time_sec", 0.0),
                "Prediksi (ms)": r.get("predict_time_ms", 0.0),
            }
        )
    st.dataframe(pd.DataFrame(flat_cv), use_container_width=True, hide_index=True)

with tab2:
    col_hl, col_hr = st.columns([5.5, 4.5], gap="large")
    with col_hl:
        ho_table = []
        for h in ho_rows:
            ho_table.append(
                {
                    "Peran": "Utama" if h["role"] == "best_main" else "Rujukan E5",
                    "Skenario": h["scenario"],
                    "Model": h["model"],
                    "Ambang": h["threshold_used"],
                    "PR-AUC [95% CI]": f"{h['pr_auc']['point']:.3f} [{h['pr_auc']['ci_low']:.3f}, {h['pr_auc']['ci_high']:.3f}]",
                    "Recall [95% CI]": f"{h['recall']['point']:.3f} [{h['recall']['ci_low']:.3f}, {h['recall']['ci_high']:.3f}]",
                    "Prec [95% CI]": f"{h['precision']['point']:.3f} [{h['precision']['ci_low']:.3f}, {h['precision']['ci_high']:.3f}]",
                    "F2": h["f2"]["point"],
                    "Lift": h["lift"]["point"],
                }
            )
        st.dataframe(pd.DataFrame(ho_table), use_container_width=True, hide_index=True)

    with col_hr:
        labels = [f"{h['model']} ({h['scenario']})" for h in ho_rows]
        pts = [h["pr_auc"]["point"] for h in ho_rows]
        err_plus = [h["pr_auc"]["ci_high"] - h["pr_auc"]["point"] for h in ho_rows]
        err_minus = [h["pr_auc"]["point"] - h["pr_auc"]["ci_low"] for h in ho_rows]

        fig_ci = go.Figure(
            go.Scatter(
                x=pts,
                y=labels,
                mode="markers",
                error_x=dict(type="data", symmetric=False, array=err_plus, arrayminus=err_minus, color=COLORS["primary"]),
                marker=dict(size=10, color=COLORS["primary"]),
            )
        )
        fig_ci.add_vline(x=e0_prev["holdout_pr_auc"], line_dash="dot", line_color=COLORS["alert"])
        fig_ci.update_layout(
            title=dict(text="Forest Plot Holdout PR-AUC (1.000× Cluster Bootstrap)", x=0.02, y=0.95),
            xaxis=dict(title="PR-AUC Holdout", gridcolor="#E7E5E0"),
            height=330,
            margin=dict(t=56, b=40, l=24, r=24),
            paper_bgcolor="#FFFFFF",
            plot_bgcolor="#FFFFFF",
            font=dict(family="Plus Jakarta Sans", color=COLORS["text"]),
        )
        st.plotly_chart(fig_ci, use_container_width=True)

with tab3:
    pp_scen = st.segmented_control(
        "Pilih Skenario untuk Variasi Antar-Pasien Holdout (10 Unit):",
        options=["K1", "K2", "K3"],
        default="K3",
        key="pp_scen_ctrl",
    )
    if pp_scen in per_patient:
        pp_data = per_patient[pp_scen]
        ps = pp_data["summary"]
        st.markdown(
            f"**Ringkasan Variasi 10 Unit Holdout ({pp_scen}):** Median PR-AUC `{ps['pr_auc_median']:.4f}` "
            f"(IQR `{ps['pr_auc_iqr'][0]:.4f}–{ps['pr_auc_iqr'][1]:.4f}`, Min `{ps['pr_auc_min']:.4f}`, Max `{ps['pr_auc_max']:.4f}`), "
            f"Median Recall `{ps['recall_median']:.4f}`."
        )
        pp_df = pd.DataFrame(pp_data["per_unit"]).rename(
            columns={
                "unit_id": "Unit",
                "record_source": "Sumber",
                "n_instances": "Instance",
                "n_positive": "Positif",
                "prevalence": "Prevalensi",
                "pr_auc": "PR-AUC",
                "recall": "Recall",
                "precision": "Precision",
                "f2": "F2",
                "lift": "Lift",
            }
        )
        st.dataframe(
            pp_df[["Unit", "Sumber", "Instance", "Positif", "Prevalensi", "PR-AUC", "Recall", "Precision", "F2", "Lift"]],
            use_container_width=True,
            hide_index=True,
        )

with tab4:
    c_imp, c_src = st.columns(2, gap="large")
    with c_imp:
        st.markdown("##### Perbandingan Metode Imputasi (K2 & K3 — CV 15 Folds)")
        if imp_rows:
            imp_df = pd.DataFrame(imp_rows).rename(
                columns={
                    "scenario": "Skenario",
                    "model": "Model",
                    "label": "Metode Imputasi",
                    "cv_pr_auc_mean": "PR-AUC CV",
                    "cv_pr_auc_std": "SD",
                    "recall": "Recall",
                    "precision": "Precision",
                    "f2": "F2",
                    "cv_time_sec": "Waktu CV (dtk)",
                }
            )
            st.dataframe(
                imp_df[["Skenario", "Model", "Metode Imputasi", "PR-AUC CV", "SD", "Recall", "Precision", "F2", "Waktu CV (dtk)"]],
                use_container_width=True,
                hide_index=True,
            )
    with c_src:
        st.markdown("##### Subgrup Pencatat Elektronik vs Catatan Kertas (Holdout)")
        if src_rows:
            src_df = pd.DataFrame(src_rows).rename(
                columns={
                    "scenario": "Skenario",
                    "model": "Model",
                    "label": "Sumber Catatan",
                    "n_units": "Unit",
                    "n_instances": "Instance",
                    "prevalence": "Prev",
                    "pr_auc": "PR-AUC",
                    "recall": "Recall",
                    "precision": "Precision",
                    "f2": "F2",
                }
            )
            st.dataframe(
                src_df[["Skenario", "Sumber Catatan", "Unit", "Instance", "Prev", "PR-AUC", "Recall", "Precision", "F2"]],
                use_container_width=True,
                hide_index=True,
            )

with tab5:
    st.markdown(
        f"**Hasil Uji Friedman (PR-AUC 15 Fold Unik):** `χ² = {fried['statistic']:.4f}`, "
        f"`p-value = {fried['p_value']:.6f}` ({'Signifikan pada α = 0.05' if fried['significant_005'] else 'Tidak signifikan pada α = 0.05'})."
    )
    ph_df = pd.DataFrame(stat_tests["wilcoxon_holm"]).rename(
        columns={
            "model_a": "Model A",
            "model_b": "Model B",
            "mean_diff": "Selisih Rerata (A−B)",
            "p_raw": "p-raw",
            "p_holm": "p-Holm",
            "significant_005": "Signifikan (α=0.05)",
        }
    )
    st.dataframe(ph_df, use_container_width=True, hide_index=True, height=320)
