"""Shared Clinical Editorial Teal styling, KPI cards, Disclaimer banner, and artifact loaders."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import joblib
import streamlit as st

PROJECT_ROOT = Path(__file__).resolve().parent.parent
ARTIFACTS_DIR = PROJECT_ROOT / "artifacts"

# DESIGN.md Color Tokens
COLORS = {
    "primary": "#0F766E",
    "primary_hover": "#0D5E58",
    "primary_soft": "#CCFBF1",
    "secondary": "#0369A1",
    "secondary_soft": "#E0F2FE",
    "canvas": "#FAF9F6",
    "card": "#FFFFFF",
    "card_alt": "#F5F3EE",
    "border": "#E7E5E0",
    "border_strong": "#D6D3CD",
    "text": "#0F172A",
    "muted": "#475569",
    "subtle": "#64748B",
    "alert": "#DC2626",
    "alert_soft": "#FEE2E2",
    "warning": "#D97706",
    "warning_soft": "#FEF3C7",
    "safe": "#059669",
    "safe_soft": "#D1FAE5",
}


def apply_clinical_theme() -> None:
    """Inject DESIGN.md typography (Plus Jakarta Sans & JetBrains Mono) and card styles."""
    st.markdown(
        """
        <style>
        @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Playfair+Display:ital,wght@0,600;0,700;1,600&family=Plus+Jakarta+Sans:wght@400;500;600&display=swap');

        html, body, [class*="css"] {
            font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
            color: #0F172A;
        }
        .stApp {
            background-color: #FAF9F6;
        }
        code, pre, .mono {
            font-family: 'JetBrains Mono', monospace !important;
            font-variant-numeric: tabular-nums;
        }
        .gg-serif {
            font-family: 'Playfair Display', Georgia, serif;
        }
        .gg-header {
            background: #FFFFFF;
            border: 1px solid #E7E5E0;
            border-left: 4px solid #0F766E;
            border-radius: 12px;
            padding: 20px 24px;
            margin-bottom: 16px;
        }
        .gg-header-top {
            display: flex;
            justify-content: space-between;
            align-items: center;
            flex-wrap: wrap;
            gap: 8px;
        }
        .gg-title {
            font-family: 'Playfair Display', Georgia, serif;
            font-size: 1.6rem;
            font-weight: 600;
            color: #0F172A;
            margin: 0;
            letter-spacing: -0.01em;
            line-height: 1.25;
        }
        .gg-subtitle {
            font-size: 0.92rem;
            font-weight: 400;
            color: #475569;
            margin: 8px 0 0 0;
            line-height: 1.5;
        }
        .gg-pipeline-strip {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 12px;
            margin-bottom: 16px;
        }
        .gg-pipeline-step {
            background: #FFFFFF;
            border: 1px solid #E7E5E0;
            border-radius: 10px;
            padding: 12px 16px;
        }
        .gg-pipeline-num {
            font-family: 'JetBrains Mono', monospace;
            font-size: 0.74rem;
            font-weight: 600;
            color: #0F766E;
            margin-bottom: 4px;
        }
        .gg-pipeline-title {
            font-size: 0.88rem;
            font-weight: 600;
            color: #0F172A;
        }
        .gg-pipeline-sub {
            font-size: 0.78rem;
            color: #64748B;
            margin-top: 2px;
        }
        .gg-hero-card {
            background: #FFFFFF;
            border: 1px solid #E7E5E0;
            border-radius: 16px;
            padding: 24px;
            height: 100%;
        }
        .gg-hero-eyebrow {
            font-family: 'JetBrains Mono', monospace;
            font-size: 0.76rem;
            font-weight: 500;
            color: #0F766E;
            margin-bottom: 8px;
        }
        .gg-hero-headline {
            font-family: 'Playfair Display', Georgia, serif;
            font-size: 2.1rem;
            font-weight: 600;
            color: #0F172A;
            line-height: 1.2;
            margin: 0 0 12px 0;
        }
        .gg-hero-accent {
            color: #0F766E;
        }
        .gg-arena-card {
            background: #FFFFFF;
            border: 1px solid #E7E5E0;
            border-radius: 12px;
            padding: 16px 20px;
            height: 100%;
        }
        .gg-arena-card-top {
            border-top: 3px solid #0F766E;
        }
        .gg-prob-track {
            position: relative;
            height: 12px;
            background: #F1F5F9;
            border-radius: 6px;
            margin: 12px 0 8px 0;
            overflow: visible;
        }
        .gg-prob-fill {
            height: 100%;
            border-radius: 6px;
        }
        .gg-prob-marker {
            position: absolute;
            top: -4px;
            bottom: -4px;
            width: 2px;
            background: #0F172A;
        }
        .gg-badge {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 4px 8px;
            border-radius: 6px;
            font-size: 0.78rem;
            font-weight: 500;
            font-family: 'JetBrains Mono', monospace;
            font-variant-numeric: tabular-nums;
        }
        .gg-badge-teal { background: #F0FDFA; color: #0F766E; border: 1px solid #CCFBF1; }
        .gg-badge-blue { background: #F0F9FF; color: #0369A1; border: 1px solid #E0F2FE; }
        .gg-badge-safe { background: #ECFDF5; color: #059669; border: 1px solid #D1FAE5; }
        .gg-badge-alert { background: #FEF2F2; color: #DC2626; border: 1px solid #FEE2E2; }
        .gg-badge-warn { background: #FFFBEB; color: #B45309; border: 1px solid #FEF3C7; }

        .gg-kpi-card {
            background: #FFFFFF;
            border: 1px solid #E7E5E0;
            border-radius: 12px;
            padding: 16px 20px;
            height: 100%;
        }
        .gg-kpi-label {
            font-size: 0.82rem;
            font-weight: 500;
            color: #475569;
            margin-bottom: 8px;
        }
        .gg-kpi-value {
            font-family: 'JetBrains Mono', monospace;
            font-variant-numeric: tabular-nums;
            font-size: 1.5rem;
            font-weight: 600;
            color: #0F172A;
            line-height: 1.2;
        }
        .gg-kpi-delta {
            font-family: 'JetBrains Mono', monospace;
            font-variant-numeric: tabular-nums;
            font-size: 0.76rem;
            color: #0F766E;
            margin-top: 8px;
        }
        .gg-card {
            background: #FFFFFF;
            border: 1px solid #E7E5E0;
            border-radius: 12px;
            padding: 20px 24px;
            margin-bottom: 16px;
        }
        .gg-code-panel {
            background: #0F172A;
            color: #E2E8F0;
            font-family: 'JetBrains Mono', monospace;
            font-variant-numeric: tabular-nums;
            font-size: 0.82rem;
            line-height: 1.55;
            border-radius: 12px;
            padding: 16px 20px;
            overflow-x: auto;
            white-space: pre-wrap;
        }
        .gg-disclaimer {
            background: #FFFBEB;
            border: 1px solid #FDE68A;
            border-left: 4px solid #D97706;
            border-radius: 12px;
            padding: 16px 20px;
            margin-top: 16px;
            color: #78350F;
            font-size: 0.88rem;
            line-height: 1.5;
        }
        .gg-sidebar-box {
            background: #F5F3EE;
            border: 1px solid #E7E5E0;
            border-radius: 8px;
            padding: 12px 16px;
            font-size: 0.8rem;
            color: #475569;
            margin-top: 12px;
        }
        .gg-sidebar-row {
            display: flex;
            justify-content: space-between;
            align-items: baseline;
            gap: 8px;
            padding: 4px 0;
            border-bottom: 1px solid #F1F5F9;
        }
        .gg-sidebar-row:last-child {
            border-bottom: none;
            padding-bottom: 0;
        }
        .gg-sidebar-key {
            font-family: 'Plus Jakarta Sans', sans-serif;
            font-size: 0.78rem;
            color: #64748B;
        }
        .gg-sidebar-val {
            font-family: 'JetBrains Mono', monospace;
            font-variant-numeric: tabular-nums;
            font-size: 0.76rem;
            font-weight: 500;
            color: #0F172A;
            text-align: right;
        }
        .stButton > button {
            white-space: nowrap;
            min-height: 40px;
            padding-left: 10px;
            padding-right: 10px;
        }
        </style>
        """,
        unsafe_allow_html=True,
    )


def render_sidebar_protocol() -> None:
    """Render persistent protocol summary as clean 2-column key-value list in sidebar."""
    with st.sidebar:
        st.markdown(
            """
            <div class="gg-sidebar-box">
                <div style="font-weight:600;color:#0F766E;margin-bottom:8px;font-size:0.82rem;">Protokol Riset AIM-94</div>
                <div class="gg-sidebar-row"><span class="gg-sidebar-key">Split</span><span class="gg-sidebar-val">42 / 10 Unit</span></div>
                <div class="gg-sidebar-row"><span class="gg-sidebar-key">Validasi</span><span class="gg-sidebar-val">5-Fold × 3</span></div>
                <div class="gg-sidebar-row"><span class="gg-sidebar-key">Kausalitas</span><span class="gg-sidebar-val">Ketat &lt; T</span></div>
                <div class="gg-sidebar-row"><span class="gg-sidebar-key">Imbalance</span><span class="gg-sidebar-val">Tanpa SMOTE</span></div>
                <div class="gg-sidebar-row"><span class="gg-sidebar-key">Target</span><span class="gg-sidebar-val">BG &lt; 70 mg/dL</span></div>
            </div>
            """,
            unsafe_allow_html=True,
        )


def render_page_header(title: str, subtitle: str, badge_text: str, badge_style: str = "teal") -> None:
    st.markdown(
        f"""
        <div class="gg-header">
            <div class="gg-header-top">
                <h1 class="gg-title">{title}</h1>
                <span class="gg-badge gg-badge-{badge_style}">{badge_text}</span>
            </div>
            <p class="gg-subtitle">{subtitle}</p>
        </div>
        """,
        unsafe_allow_html=True,
    )


def render_kpi_card(label: str, value: str, delta: str = "", delta_color: str = "#0F766E") -> None:
    st.markdown(
        f"""
        <div class="gg-kpi-card">
            <div class="gg-kpi-label">{label}</div>
            <div class="gg-kpi-value">{value}</div>
            <div class="gg-kpi-delta" style="color:{delta_color};">{delta}</div>
        </div>
        """,
        unsafe_allow_html=True,
    )


def render_medical_disclaimer() -> None:
    st.markdown(
        """
        <div class="gg-disclaimer">
            <strong>Disclaimer Medis Wajib:</strong> Instrumen peringatan awal untuk riset &amp; edukasi,
            bukan alat diagnosis medis atau penentu dosis insulin. Keputusan klinis harus selalu
            dikonfirmasi dengan pengukuran glukosa darah langsung dan konsultasi tenaga kesehatan.
        </div>
        """,
        unsafe_allow_html=True,
    )


@st.cache_data(show_spinner=False)
def load_json_artifact(filename: str) -> dict[str, Any]:
    path = ARTIFACTS_DIR / filename
    if not path.exists():
        raise FileNotFoundError(
            f"Artifact {path} tidak ditemukan. Jalankan `python src/train_all.py` terlebih dahulu."
        )
    return json.loads(path.read_text(encoding="utf-8"))


@st.cache_data(show_spinner=False)
def load_text_artifact(filename: str) -> str:
    path = ARTIFACTS_DIR / filename
    if not path.exists():
        return "Aturan Decision Tree belum tersedia. Jalankan `python src/train_all.py`."
    return path.read_text(encoding="utf-8")


@st.cache_resource(show_spinner=False)
def load_model_package(scenario: str) -> dict[str, Any]:
    path = ARTIFACTS_DIR / "models" / f"best_{scenario.lower()}.joblib"
    if not path.exists():
        raise FileNotFoundError(
            f"Model {path} tidak ditemukan. Jalankan `python src/train_all.py` terlebih dahulu."
        )
    return joblib.load(path)
