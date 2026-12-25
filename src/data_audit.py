"""Data extraction, quality audit, and 52-patient-unit consolidation for UCI Diabetes AIM-94."""

from __future__ import annotations

import glob
import io
import os
import subprocess
import tarfile
import tempfile
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pandas as pd

VALID_CODES: dict[int, str] = {
    33: "Regular insulin dose",
    34: "NPH insulin dose",
    35: "UltraLente insulin dose",
    48: "Unspecified blood glucose measurement (48)",
    57: "Unspecified blood glucose measurement (57)",
    58: "Pre-breakfast blood glucose measurement",
    59: "Post-breakfast blood glucose measurement",
    60: "Pre-lunch blood glucose measurement",
    61: "Post-lunch blood glucose measurement",
    62: "Pre-supper blood glucose measurement",
    63: "Post-supper blood glucose measurement",
    64: "Pre-snack blood glucose measurement",
    65: "Hypoglycemic symptoms",
    66: "Typical meal ingestion",
    67: "More-than-usual meal ingestion",
    68: "Less-than-usual meal ingestion",
    69: "Typical exercise activity",
    70: "More-than-usual exercise activity",
    71: "Less-than-usual exercise activity",
    72: "Unspecified special event",
}

BG_CODES: set[int] = {48, 57, 58, 59, 60, 61, 62, 63, 64}
INSULIN_CODES: set[int] = {33, 34, 35}
# Kode 66 (Typical meal ingestion) dibuang sesuai Bab 3e proposal
MEAL_EXERCISE_CODES: set[int] = {67, 68, 69, 70, 71}
PAPER_SLOTS: set[tuple[int, int]] = {(8, 0), (12, 0), (18, 0), (22, 0)}


def _unlzw(data: bytes) -> bytes:
    """Pure-Python UNIX compress (.Z) LZW decompressor fallback for portability."""
    if len(data) < 3 or data[0] != 0x1F or data[1] != 0x9D:
        raise ValueError("Invalid .Z LZW header")
    flags = data[2]
    max_bits = flags & 0x1F
    block_mode = bool(flags & 0x80)
    if max_bits < 9 or max_bits > 16:
        raise ValueError(f"Unsupported LZW max_bits={max_bits}")

    pos = 3
    bit_buf = 0
    bit_count = 0
    code_size = 9
    max_code = (1 << code_size) - 1
    next_code = 257 if block_mode else 256
    table: list[bytes] = [bytes([i]) for i in range(256)]
    if block_mode:
        table.append(b"")

    out = bytearray()

    def read_code() -> int | None:
        nonlocal pos, bit_buf, bit_count
        while bit_count < code_size:
            if pos >= len(data):
                return None
            bit_buf |= data[pos] << bit_count
            bit_count += 8
            pos += 1
        code = bit_buf & ((1 << code_size) - 1)
        bit_buf >>= code_size
        bit_count -= code_size
        return code

    codes_in_group = 0
    prev_code = read_code()
    if prev_code is None:
        return b""
    codes_in_group += 1
    prev_str = table[prev_code]
    out.extend(prev_str)

    while True:
        code = read_code()
        if code is None:
            break
        codes_in_group += 1

        if block_mode and code == 256:
            rem = codes_in_group % 8
            if rem != 0:
                for _ in range(8 - rem):
                    if read_code() is None:
                        break
            codes_in_group = 0
            table = [bytes([i]) for i in range(256)] + [b""]
            code_size = 9
            max_code = (1 << code_size) - 1
            next_code = 257
            prev_code = read_code()
            if prev_code is None:
                break
            codes_in_group += 1
            prev_str = table[prev_code]
            out.extend(prev_str)
            continue

        if code < len(table):
            entry = table[code]
        elif code == next_code:
            entry = prev_str + prev_str[:1]
        else:
            raise ValueError(f"Corrupt LZW stream at code={code}")

        out.extend(entry)
        if next_code < (1 << max_bits):
            table.append(prev_str + entry[:1])
            next_code += 1
            if next_code > max_code and code_size < max_bits:
                code_size += 1
                max_code = (1 << code_size) - 1
        prev_str = entry

    return bytes(out)


def extract_archive(archive_path: str | Path, dest_dir: str | Path) -> Path:
    """Extract diabetes-data.tar.Z using system tar or pure-Python LZW fallback."""
    archive_path = Path(archive_path)
    dest_dir = Path(dest_dir)
    dest_dir.mkdir(parents=True, exist_ok=True)
    if not archive_path.exists():
        raise FileNotFoundError(f"Dataset archive not found: {archive_path}")

    try:
        res = subprocess.run(
            ["tar", "-xzf", str(archive_path), "-C", str(dest_dir)],
            capture_output=True,
            text=True,
            check=False,
        )
        if res.returncode == 0:
            candidate = dest_dir / "Diabetes-Data"
            if candidate.exists():
                return candidate
    except FileNotFoundError:
        pass

    raw_bytes = archive_path.read_bytes()
    tar_bytes = _unlzw(raw_bytes)
    with tarfile.open(fileobj=io.BytesIO(tar_bytes), mode="r:") as tf:
        tf.extractall(dest_dir)
    return dest_dir / "Diabetes-Data"


def load_and_audit_data(
    archive_path: str | Path,
    overlap_threshold: int = 30,
) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Extract, audit, deduplicate, and consolidate 70 AIM-94 files into 52 patient units.

    Exact proposal rules (Bab 3a & 3c):
      - 29,330 raw rows across 70 files
      - 45 invalid dates dropped
      - 154 undocumented codes (0, 4, 36, 56) dropped
      - 7 "0Hi"/"0Lo" values recoded to 600.0 / 20.0
      - 1 unparseable value ("0'''") dropped
      - 3 blood glucose values outside [20, 600] dropped
      - 9 insulin doses > 100 (or < 0) dropped
      - 1,741 exact duplicates dropped
      - Files sharing >= 30 identical records merged -> 52 patient units, 27,377 valid rows
        (12,776 glucose, 13,516 insulin, 1,085 other)
    """
    with tempfile.TemporaryDirectory() as tmpdir:
        base_dir = extract_archive(archive_path, tmpdir)
        files = sorted(glob.glob(str(base_dir / "data-[0-9][0-9]")))
        if len(files) != 70:
            raise ValueError(f"Expected 70 patient files data-01..data-70, found {len(files)}")

        raw_rows = 0
        bad_dt = 0
        bad_code = 0
        bad_val = 0
        recoded_hilo = 0
        bad_bg_range = 0
        bad_ins_range = 0
        raw_valid_count = 0
        per_file_records: dict[str, set[tuple[datetime, int, float]]] = {}

        for fpath in files:
            fname = os.path.basename(fpath)
            per_file_records[fname] = set()
            with open(fpath, "r", encoding="utf-8", errors="replace") as fh:
                for line in fh:
                    s = line.strip()
                    if not s:
                        continue
                    raw_rows += 1
                    parts = s.split("\t")
                    dt_s = parts[0] if len(parts) > 0 else ""
                    tm_s = parts[1] if len(parts) > 1 else ""
                    try:
                        dt = datetime.strptime(f"{dt_s} {tm_s}", "%m-%d-%Y %H:%M")
                    except ValueError:
                        bad_dt += 1
                        continue

                    code_s = parts[2] if len(parts) > 2 else ""
                    try:
                        code = int(code_s)
                    except ValueError:
                        bad_code += 1
                        continue
                    if code not in VALID_CODES:
                        bad_code += 1
                        continue

                    val_s = parts[3].strip() if len(parts) > 3 else ""
                    if val_s in {"0Hi", "0Lo"}:
                        val = 600.0 if val_s == "0Hi" else 20.0
                        recoded_hilo += 1
                    else:
                        try:
                            val = float(val_s)
                        except ValueError:
                            bad_val += 1
                            continue

                    if code in BG_CODES and (val < 20.0 or val > 600.0):
                        bad_bg_range += 1
                        continue
                    if code in INSULIN_CODES and (val < 0.0 or val > 100.0):
                        bad_ins_range += 1
                        continue

                    raw_valid_count += 1
                    per_file_records[fname].add((dt, code, val))

    # Consolidate overlapping files into 52 patient units via Union-Find (overlap >= 30)
    fnames = sorted(per_file_records.keys())
    parent = {f: f for f in fnames}

    def find(x: str) -> str:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for i in range(len(fnames)):
        set_i = per_file_records[fnames[i]]
        for j in range(i + 1, len(fnames)):
            if len(set_i & per_file_records[fnames[j]]) >= overlap_threshold:
                ra, rb = find(fnames[i]), find(fnames[j])
                if ra != rb:
                    parent[rb] = ra

    components: dict[str, list[str]] = defaultdict(list)
    for f in fnames:
        components[find(f)].append(f)

    sorted_groups = sorted(components.values(), key=lambda g: sorted(g)[0])

    rows_out: list[dict[str, Any]] = []
    unit_profiles: list[dict[str, Any]] = []
    cross_file_dups = 0

    for idx, group_files in enumerate(sorted_groups, start=1):
        group_files = sorted(group_files)
        unit_id = f"U{idx:02d}"
        union_records: set[tuple[datetime, int, float]] = set()
        raw_sum_in_group = 0
        for gf in group_files:
            raw_sum_in_group += len(per_file_records[gf])
            union_records |= per_file_records[gf]
        cross_file_dups += raw_sum_in_group - len(union_records)

        slot_hits = sum(
            1 for dt, _, _ in union_records if (dt.hour, dt.minute) in PAPER_SLOTS
        )
        slot_ratio = slot_hits / max(len(union_records), 1)
        record_source = "paper" if slot_ratio >= 0.70 else "electronic"

        for dt, code, val in sorted(union_records, key=lambda r: (r[0], r[1], r[2])):
            rows_out.append(
                {
                    "unit_id": unit_id,
                    "timestamp": dt,
                    "code": code,
                    "value": val,
                    "record_source": record_source,
                }
            )

        unit_profiles.append(
            {
                "unit_id": unit_id,
                "merged_files": group_files,
                "n_source_files": len(group_files),
                "record_source": record_source,
                "paper_slot_ratio": round(slot_ratio, 4),
                "valid_rows": len(union_records),
            }
        )

    events_df = pd.DataFrame(rows_out)
    events_df["timestamp"] = pd.to_datetime(events_df["timestamp"])
    events_df = events_df.sort_values(["unit_id", "timestamp", "code"]).reset_index(drop=True)

    intra_file_dups = raw_valid_count - sum(len(v) for v in per_file_records.values())
    total_dups_removed = intra_file_dups + cross_file_dups
    valid_rows_count = int(len(events_df))
    n_bg_rows = int(events_df["code"].isin(BG_CODES).sum())
    n_ins_rows = int(events_df["code"].isin(INSULIN_CODES).sum())
    n_other_rows = valid_rows_count - n_bg_rows - n_ins_rows

    audit_findings = [
        {
            "code": "AUD-01",
            "category": "Tanggal/Waktu Invalid",
            "description": "Tanggal tidak eksis atau format baris tanggal/jam rusak (termasuk pecahan baris).",
            "affected_rows": int(bad_dt),
            "action": "Dihapus saat parsing timestamp",
        },
        {
            "code": "AUD-02",
            "category": "Kode Tak Terdokumentasi",
            "description": "Kode kejadian di luar kamus UCI AIM-94 (kode 0, 4, 36, 56).",
            "affected_rows": int(bad_code),
            "action": "Dihapus dari deret kejadian",
        },
        {
            "code": "AUD-03",
            "category": "Nilai Non-Numerik Tak Valid",
            "description": "Nilai rusak tidak dapat diinterpretasikan (\"0'''\").",
            "affected_rows": int(bad_val),
            "action": "Dihapus saat konversi numerik",
        },
        {
            "code": "AUD-04",
            "category": "Rekode Nilai Ekstrem Sensor",
            "description": "Nilai glukometer \"0Hi\" dan \"0Lo\" direkode ke batas pengukuran 600 & 20 mg/dL.",
            "affected_rows": int(recoded_hilo),
            "action": "Dikodekan ke 600 & 20 (dipertahankan)",
        },
        {
            "code": "AUD-05",
            "category": "Glukosa di Luar Rentang [20, 600]",
            "description": "Pengukuran glukosa darah < 20 mg/dL atau > 600 mg/dL.",
            "affected_rows": int(bad_bg_range),
            "action": "Dihapus sebagai nilai tak fisiologis",
        },
        {
            "code": "AUD-06",
            "category": "Dosis Insulin > 100 Unit",
            "description": "Catatan dosis insulin di luar rentang klinis wajar [0, 100] unit.",
            "affected_rows": int(bad_ins_range),
            "action": "Dihapus sebagai outlier dosis",
        },
        {
            "code": "AUD-07",
            "category": "Duplikat Identik & Konsolidasi Unit",
            "description": (
                f"Rekaman identik dalam file ({intra_file_dups}) & lintas file ({cross_file_dups}); "
                f"70 berkas berbagi >= {overlap_threshold} record identik digabung menjadi {len(unit_profiles)} unit pasien."
            ),
            "affected_rows": int(total_dups_removed),
            "action": "Deduplikasi & penggabungan unit pasien",
        },
    ]

    audit_report: dict[str, Any] = {
        "meta": {
            "schema_version": "1.1.0",
            "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "dataset_name": "UCI Diabetes AIM-94",
            "random_state": 42,
            "target_definition": "next_bg_mg_dl < 70.0",
            "strict_temporal_rule": "event_timestamp < T",
            "overlap_threshold": overlap_threshold,
        },
        "raw_rows": int(raw_rows),
        "valid_rows": valid_rows_count,
        "valid_breakdown": {
            "glucose_rows": n_bg_rows,
            "insulin_rows": n_ins_rows,
            "other_rows": n_other_rows,
        },
        "n_source_files": len(files),
        "n_patient_units": len(unit_profiles),
        "audit_findings": audit_findings,
        "patient_units": unit_profiles,
    }
    return events_df, audit_report
