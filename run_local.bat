@echo off
chcp 65001 >nul
title GlucoGuard AIM-94 - Web Prediksi Dini Hipoglikemia
echo ============================================================
echo   GlucoGuard AIM-94 (FastAPI + React Static Build)
echo   Web Prediksi Dini Hipoglikemia - UCI Diabetes AIM-94
echo ============================================================
echo.

cd /d "%~dp0"

where python >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Python tidak ditemukan di PATH. Silakan instal Python 3.10+ terlebih dahulu.
    pause
    exit /b 1
)

python -c "import fastapi, uvicorn, sklearn, scipy, joblib" >nul 2>nul
if %errorlevel% neq 0 (
    if not exist ".venv" (
        echo [1/3] Membuat virtual environment lokal (.venv)...
        python -m venv .venv
    )
    call ".venv\Scripts\activate.bat"
    python -c "import fastapi, uvicorn, sklearn, scipy, joblib" >nul 2>nul
    if %errorlevel% neq 0 (
        echo [2/3] Menginstal dependensi Python dari requirements.txt...
        pip install -r requirements.txt
    )
)

if not exist "artifacts\experiment_results.json" (
    echo [INFO] Artifacts belum tersedia. Menjalankan training offline (src/train_all.py)...
    python src\train_all.py
)

echo [3/3] Menjalankan server GlucoGuard AIM-94 di http://localhost:8000 ...
echo       Browser akan terbuka otomatis. Tekan Ctrl+C untuk menghentikan server.
echo.
start "" "http://localhost:8000"
python -m uvicorn api:app --host 127.0.0.1 --port 8000
pause
