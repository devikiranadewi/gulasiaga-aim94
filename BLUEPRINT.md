# BLUEPRINT & Project Memory — GlucoGuard AIM-94

Dokumen acuan final untuk tahap dokumentasi, penyusunan laporan akhir, dan rekaman video presentasi **Mata Kuliah Penambangan Data (UDINUS 2026)**.

---

## 1. Ringkasan PRD & Arsitektur
- **Produk:** GlucoGuard AIM-94 — Web penelitian & demonstrasi peringatan dini hipoglikemia (`next BG < 70 mg/dL`) berbasis dataset asli **UCI Diabetes AIM-94**.
- **Stack:** Streamlit `1.58.0`, scikit-learn `1.8.0`, Plotly `7.1.0`, SciPy `1.17.1`, joblib `1.5.3` (Python `3.13`).
- **Protokol Anti-Leakage:**
  - Split 80:20 berbasis unit pasien (`42` unit latih / `10` unit holdout terkunci, `random_state=42`, `overlap_units=0`).
  - 18 fitur kumulatif (`K1=3`, `K2=10`, `K3=18`) ketat `< T`.
  - Tanpa SMOTE; ketidakseimbangan kelas ditangani lewat `class_weight` dan ambang *out-of-fold* (`Precision >= 0.15`).
  - Artifacts dilatih offline (`src/train_all.py`) sehingga web responsif saat demo tanpa retrain live.
- **Tautan Deployment & Repositori:**
  - **GitHub Repository:** `[TBD — isi setelah git init & push]`
  - **Streamlit Community Cloud:** `[TBD — deploy dari app.py + requirements.txt + artifacts/]`
  - **Paket Offline Windows (ZIP):** Jalankan 1-klik melalui `run_local.bat` (`http://localhost:8501`).

---

## 2. Ringkasan DESIGN.md (Clinical Editorial Teal)
- **Palet Warna:** Primary Teal `#0F766E` (`#CCFBF1`), Medical Blue `#0369A1` (`#E0F2FE`), Canvas `#F4F7F9`, Card `#FFFFFF`, Border `#E2E8F0`, Text `#0F172A` / `#475569` / `#64748B`, Alert `#DC2626`, Warning `#D97706`, Safe `#059669`.
- **Tipografi:** `Plus Jakarta Sans` (heading/body) + `JetBrains Mono` (KPI, tabel, aturan if-then Decision Tree).
- **Komponen Inti:** KPI Metric Card, Scenario Switcher (`K1/K2/K3`), Risk Alert Panel + panel gelap monospace aturan pemicu, dan **Mandatory Medical Disclaimer Banner**.

---

## 3. Ringkasan Hasil Riil Eksperimen E0–E5 (`diabetes-data.tar.Z`)
- **Audit Data:** `29.330` baris mentah → `27.381` baris valid → `52` unit pasien → `12.719` instance (`1.443` positif / `11,35%`).
  - Train (42 unit): `9.851` instance (prevalensi `10,35%`).
  - Holdout (10 unit terkunci): `2.868` instance (prevalensi `14,75%`).
- **E0 Baselines:** Prevalensi No-Skill PR-AUC `0.1035` (CV) / `0.1475` (Holdout); Dummy Stratified Holdout PR-AUC `0.1458` (Lift `0.87×`).
- **E1–E3 (9 Kombinasi Utama — CV Repeated Stratified Group 5-Fold × 3):**
  - **K1:** DecisionTree `0.1907` (thr `0.53`, Rec `0.4275`, Prec `0.1588`, F2 `0.3194`) | KNN `0.1669` | GaussianNB `0.1134`
  - **K2:** DecisionTree `0.1804` (thr `0.17`, Rec `0.2961`, Prec `0.1667`, F2 `0.2563`) | KNN `0.1697` | GaussianNB `0.1432`
  - **K3:** DecisionTree `0.1804` (thr `0.14`, Rec `0.4461`, Prec `0.1658`, F2 `0.3334`) | KNN `0.1677` | GaussianNB `0.1581`
- **E5 Model Rujukan (K3):**
  - LogisticRegression: CV PR-AUC `0.1889` → Holdout `0.3003` [95% CI: `0.2615, 0.3447`] (Rec `0.8345`, Prec `0.1965`).
  - RandomForest: CV PR-AUC `0.2192` → Holdout `0.2804` [95% CI: `0.2449, 0.3254`] (Rec `0.7967`, Prec `0.2023`).
- **Holdout Terkunci 10 Unit — Model Utama Terbaik (1.000× Bootstrap 95% CI):**
  - K1 DecisionTree (thr `0.53`): PR-AUC `0.2099` [`0.1839, 0.2375`], Rec `0.6265`, Prec `0.1994`.
  - K2 DecisionTree (thr `0.17`): PR-AUC `0.2217` [`0.1964, 0.2545`], Rec `0.3712`, Prec `0.2419`.
  - K3 DecisionTree (thr `0.14`): PR-AUC `0.2092` [`0.1848, 0.2375`], Rec `0.5343`, Prec `0.2140`.
- **Uji Statistik:** Friedman `χ² = 50.7733` (`p < 0.0001`), Wilcoxon-Holm `8/36` pasangan signifikan (`α = 0.05`).

---

## 4. Poin Skrip Demo Video Tugas Besar (5–7 Menit, 1920×1080)
1. **0:00–1:00 — Landing & Modul 1 (Audit & Dataset):** Perkenalkan masalah klinis hipoglikemia (`< 70 mg/dL`), tunjukkan funnel `29.330 → 27.381 → 52 unit → 12.719 instance`, badge `Zero Leakage Verified`, tabel temuan audit, dan filter kamus 18 fitur (`K1/K2/K3` ketat `< T`).
2. **1:00–2:00 — Modul 2 (EDA Data Latih):** Sorot badge `Train-Only • 42 Unit • Holdout Terkunci`, distribusi target imbalanced, profil glukosa per jam dengan garis 70 mg/dL, perbandingan elektronik vs kertas, dan persentase missingness 24 jam.
3. **2:00–3:30 — Modul 3 (Evaluasi E0–E5):** Tunjukkan grafik 9 kombinasi vs baseline E0 dan rujukan E5 (LR & RF), buka tab Forest Plot 95% CI bootstrap holdout 1.000×, dan tab uji Friedman/Wilcoxon-Holm.
4. **3:30–4:45 — Modul 4 (Interpretabilitas & Ambang E4):** Klik preset `Default 0.50` lalu `CV Optimal (Precision >= 0.15)` untuk mendemonstrasikan lonjakan Recall tanpa SMOTE, lalu tampilkan Permutation Importance dan panel aturan *if-then* Decision Tree.
5. **4:45–6:00 — Modul 5 (Simulator Prediksi):** Klik preset `Risiko Tinggi` lalu `Normoglikemia`, ganti skenario `K1 → K2 → K3` untuk membuktikan form input & pipeline `.joblib` dinamis, baca jalur aturan pemicu, dan tutup dengan **Disclaimer Medis Wajib**.

---

## 5. Checklist Status Proyek
- [x] Pipeline audit data, fitur `< T` (18 fitur), CV E0–E5, & bootstrap 1.000× (`src/`)
- [x] Artifacts terlatih (`artifacts/*.json`, `dt_rules.txt`, `models/best_k{1,2,3}.joblib`)
- [x] 5 Halaman Streamlit + `app.py`, `notebooks/eksperimen_aim94.ipynb`, `requirements.txt`, `run_local.bat`
- [x] Unit & integration tests (`pytest -v`: 15 passed)
- [x] Verifikasi preview web `http://localhost:8501` (seluruh 5 halaman 0 error)
- [ ] Opsional QA follow-up: perbaiki duplikasi `rep=0/1` di `get_repeated_stratified_group_splits()`, tambah `x=[label]` pada boxplot Modul 2, dan cek Python global di `run_local.bat`
- [ ] Push ke GitHub & deploy ke Streamlit Community Cloud (isi URL pada Bagian 1)
