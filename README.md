# GlucoGuard AIM-94 — Web Prediksi Dini Hipoglikemia

Aplikasi web penelitian dan demonstrasi peringatan dini hipoglikemia (`glukosa berikutnya < 70 mg/dL`) berbasis dataset asli **UCI Diabetes AIM-94** (52 unit pasien terkonsolidasi, split 80:20 berbasis unit pasien, fitur ketat `< T`, tanpa SMOTE).

## Fitur Utama (5 Halaman Streamlit)
1. **Audit & Dataset (`pages/1_Audit_dan_Dataset.py`)**: Alur audit `29.330` baris mentah hingga 52 unit pasien, tabel temuan audit kualitas data, dan kamus 18 fitur kumulatif (`K1`, `K2`, `K3`).
2. **EDA Data Latih (`pages/2_EDA_Data_Latih.py`)**: Visualisasi eksplorasi ketat pada 42 unit pasien latih (10 unit holdout terkunci penuh).
3. **Evaluasi Model E0–E5 (`pages/3_Evaluasi_Model.py`)**: Komparasi 9 kombinasi utama (`KNN`, `Decision Tree`, `Gaussian NB` × `K1/K2/K3`), baseline trivial `E0`, model rujukan `E5` (`Logistic Regression`, `Random Forest`), uji non-parametrik Friedman & Wilcoxon-Holm, serta 95% CI bootstrap 1.000× pada holdout.
4. **Interpretabilitas & Ambang E4 (`pages/4_Interpretabilitas.py`)**: Slider perbandingan ambang `0.50` vs ambang CV out-of-fold (`Precision >= 0.15`), Permutation Importance, dan aturan *if-then* Decision Tree.
5. **Simulator Prediksi (`pages/5_Simulator_Prediksi.py`)**: Form input dinamis K1/K2/K3 yang memanggil pipeline `.joblib` terlatih, menampilkan skor risiko, status peringatan, alasan fitur/aturan pemicu, dan disclaimer medis wajib.

## Menjalankan Secara Lokal (Windows — 1 Klik)
Klik ganda file `run_local.bat` atau jalankan melalui terminal:
```bash
pip install -r requirements.txt
streamlit run app.py
```

## Reproduksi Training Offline & Pengujian
```bash
python src/train_all.py
pytest -v
```

## Catatan Medis
> **Disclaimer:** Instrumen peringatan awal ini ditujukan untuk riset dan edukasi akademik (Mata Kuliah Penambangan Data, UDINUS 2026), **bukan** alat diagnosis medis atau penentu dosis insulin.
