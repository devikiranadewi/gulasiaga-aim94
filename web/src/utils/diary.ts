export interface DiaryEntry {
  id: string;
  timestamp: string; // YYYY-MM-DDTHH:mm (local)
  glucose: number; // Always stored internally in mg/dL
  measCode: number; // UCI AIM-94 codes: 48, 57-64
  insulinReg: number; // code 33
  insulinNph: number; // code 34
  insulinUltralente: number; // code 35
  meal: "none" | "typical" | "more" | "less";
  exercise: "none" | "typical" | "more" | "less";
  hypoSymptom: boolean; // code 65
  notes: string;
}

export const DIARY_STORAGE_KEY = "glucoguard_diary_entries_v1";

export const MEAS_CODE_OPTIONS: Array<{ code: number; label: string; short: string }> = [
  { code: 58, label: "58 — Sebelum Sarapan (Pre-breakfast)", short: "Pra-sarapan (58)" },
  { code: 59, label: "59 — Setelah Sarapan (Post-breakfast)", short: "Pasca-sarapan (59)" },
  { code: 60, label: "60 — Sebelum Makan Siang (Pre-lunch)", short: "Pra-makan siang (60)" },
  { code: 61, label: "61 — Setelah Makan Siang (Post-lunch)", short: "Pasca-makan siang (61)" },
  { code: 62, label: "62 — Sebelum Makan Malam (Pre-supper)", short: "Pra-makan malam (62)" },
  { code: 63, label: "63 — Setelah Makan Malam (Post-supper)", short: "Pasca-makan malam (63)" },
  { code: 64, label: "64 — Sebelum Camilan (Pre-snack)", short: "Pra-camilan (64)" },
  { code: 48, label: "48 — Pengukuran Umum (48)", short: "Umum (48)" },
  { code: 57, label: "57 — Pengukuran Umum (57)", short: "Umum (57)" },
];

export function formatLocalInputDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
}

export function loadDiaryEntries(): DiaryEntry[] {
  try {
    const raw = window.localStorage.getItem(DIARY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );
  } catch {
    return [];
  }
}

export function saveDiaryEntries(entries: DiaryEntry[]): void {
  const sorted = [...entries].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );
  window.localStorage.setItem(DIARY_STORAGE_KEY, JSON.stringify(sorted));
  window.dispatchEvent(new Event("gulasiaga-diary-updated"));
}

export function createSampleDiaryEntries(): DiaryEntry[] {
  const now = new Date();
  const hoursAgo = (h: number) => formatLocalInputDate(new Date(now.getTime() - h * 3600 * 1000));

  return [
    {
      id: "smp-1",
      timestamp: hoursAgo(120),
      glucose: 142,
      measCode: 58,
      insulinReg: 6,
      insulinNph: 14,
      insulinUltralente: 0,
      meal: "typical",
      exercise: "none",
      hypoSymptom: false,
      notes: "Pagi stabil sebelum sarapan",
    },
    {
      id: "smp-2",
      timestamp: hoursAgo(96),
      glucose: 168,
      measCode: 60,
      insulinReg: 8,
      insulinNph: 0,
      insulinUltralente: 0,
      meal: "more",
      exercise: "typical",
      hypoSymptom: false,
      notes: "Makan siang porsi lebih banyak, jalan sore 30 menit",
    },
    {
      id: "smp-3",
      timestamp: hoursAgo(72),
      glucose: 118,
      measCode: 62,
      insulinReg: 6,
      insulinNph: 12,
      insulinUltralente: 0,
      meal: "typical",
      exercise: "none",
      hypoSymptom: false,
      notes: "Makan malam teratur",
    },
    {
      id: "smp-4",
      timestamp: hoursAgo(48),
      glucose: 66,
      measCode: 58,
      insulinReg: 4,
      insulinNph: 14,
      insulinUltralente: 0,
      meal: "less",
      exercise: "none",
      hypoSymptom: true,
      notes: "Bangun tidur sedikit gemetar & keringat dingin",
    },
    {
      id: "smp-5",
      timestamp: hoursAgo(30),
      glucose: 134,
      measCode: 62,
      insulinReg: 6,
      insulinNph: 12,
      insulinUltralente: 0,
      meal: "typical",
      exercise: "none",
      hypoSymptom: false,
      notes: "Kembali normal setelah penyesuaian pola makan",
    },
    {
      id: "smp-6",
      timestamp: hoursAgo(20),
      glucose: 148,
      measCode: 58,
      insulinReg: 8,
      insulinNph: 16,
      insulinUltralente: 0,
      meal: "typical",
      exercise: "none",
      hypoSymptom: false,
      notes: "Dosis pagi rutin",
    },
    {
      id: "smp-7",
      timestamp: hoursAgo(14),
      glucose: 112,
      measCode: 60,
      insulinReg: 8,
      insulinNph: 0,
      insulinUltralente: 0,
      meal: "less",
      exercise: "more",
      hypoSymptom: false,
      notes: "Makan siang lebih sedikit, aktivitas fisik padat",
    },
    {
      id: "smp-8",
      timestamp: hoursAgo(8),
      glucose: 52,
      measCode: 62,
      insulinReg: 4,
      insulinNph: 10,
      insulinUltralente: 0,
      meal: "less",
      exercise: "none",
      hypoSymptom: true,
      notes: "Pusing & lemas (< 54 mg/dL), segera minum air gula",
    },
    {
      id: "smp-9",
      timestamp: hoursAgo(4),
      glucose: 86,
      measCode: 64,
      insulinReg: 4,
      insulinNph: 0,
      insulinUltralente: 0,
      meal: "less",
      exercise: "typical",
      hypoSymptom: false,
      notes: "Cek ulang menjelang istirahat",
    },
    {
      id: "smp-10",
      timestamp: hoursAgo(1.5),
      glucose: 76,
      measCode: 58,
      insulinReg: 0,
      insulinNph: 0,
      insulinUltralente: 0,
      meal: "none",
      exercise: "none",
      hypoSymptom: true,
      notes: "Mulai terasa lapar & sedikit gemetar",
    },
  ];
}

export function exportDiaryToCsv(entries: DiaryEntry[]): void {
  const header = [
    "Waktu",
    "Glukosa_mg_dL",
    "Kode_Pengukuran_AIM94",
    "Insulin_Reguler_Unit",
    "Insulin_NPH_Unit",
    "Insulin_UltraLente_Unit",
    "Pola_Makan",
    "Olahraga",
    "Gejala_Hipoglikemia",
    "Catatan",
  ];
  const rows = entries.map((e) => [
    e.timestamp.replace("T", " "),
    e.glucose,
    e.measCode,
    e.insulinReg,
    e.insulinNph,
    e.insulinUltralente,
    e.meal,
    e.exercise,
    e.hypoSymptom ? "Ya" : "Tidak",
    `"${(e.notes || "").replace(/"/g, '""')}"`,
  ]);
  const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `gulasiaga-buku-harian-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportDiaryBackupJson(entries: DiaryEntry[]): void {
  const payload = {
    app: "GulaSiaga",
    schema_version: 1,
    exported_at: new Date().toISOString(),
    entries,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `gulasiaga-cadangan-buku-harian-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

const VALID_MEAL_EX = new Set(["none", "typical", "more", "less"]);
const VALID_MEAS_CODES = new Set([48, 57, 58, 59, 60, 61, 62, 63, 64]);

export function parseAndValidateDiaryBackup(rawText: string): {
  entries: DiaryEntry[];
  error?: string;
} {
  let parsed: any;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { entries: [], error: "File cadangan bukan format JSON yang valid." };
  }

  const arr = Array.isArray(parsed)
    ? parsed
    : parsed && Array.isArray(parsed.entries)
    ? parsed.entries
    : null;

  if (!arr) {
    return {
      entries: [],
      error: "Struktur file cadangan tidak dikenali (daftar catatan tidak ditemukan).",
    };
  }
  if (arr.length === 0) {
    return { entries: [], error: "File cadangan tidak berisi catatan apa pun." };
  }

  const sanitized: DiaryEntry[] = [];
  for (let i = 0; i < arr.length; i++) {
    const item = arr[i];
    if (!item || typeof item !== "object") continue;
    const ts = typeof item.timestamp === "string" ? item.timestamp.trim() : "";
    const g = Number(item.glucose);
    if (!ts || Number.isNaN(new Date(ts).getTime()) || Number.isNaN(g) || g < 20 || g > 600) {
      continue;
    }
    const mc = Number(item.measCode);
    sanitized.push({
      id: typeof item.id === "string" && item.id.trim() ? item.id : `restored-${Date.now()}-${i}`,
      timestamp: ts,
      glucose: Number(g.toFixed(1)),
      measCode: VALID_MEAS_CODES.has(mc) ? mc : 58,
      insulinReg: Math.max(0, Number(item.insulinReg) || 0),
      insulinNph: Math.max(0, Number(item.insulinNph) || 0),
      insulinUltralente: Math.max(0, Number(item.insulinUltralente) || 0),
      meal: VALID_MEAL_EX.has(item.meal) ? item.meal : "none",
      exercise: VALID_MEAL_EX.has(item.exercise) ? item.exercise : "none",
      hypoSymptom: Boolean(item.hypoSymptom),
      notes: typeof item.notes === "string" ? item.notes.slice(0, 300) : "",
    });
  }

  if (sanitized.length === 0) {
    return {
      entries: [],
      error: "Tidak ada catatan glukosa valid (20–600 mg/dL) yang dapat dipulihkan dari file ini.",
    };
  }
  return { entries: sanitized };
}

export function buildDiaryContextForAssistant(entries: DiaryEntry[]) {
  if (!entries || entries.length === 0) {
    return {
      total_entries: 0,
      mean_mg_dl: null,
      min_mg_dl: null,
      max_mg_dl: null,
      count_lt_70: 0,
      count_lt_54: 0,
      recent_entries: [],
    };
  }
  const vals = entries.map((e) => e.glucose);
  const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
  const recent = entries.slice(-10).map((e) => ({
    timestamp: e.timestamp,
    glucose_mg_dl: e.glucose,
    measurement_label:
      MEAS_CODE_OPTIONS.find((m) => m.code === e.measCode)?.short ?? `Kode ${e.measCode}`,
    insulin_reg: e.insulinReg,
    insulin_nph: e.insulinNph,
    insulin_ultralente: e.insulinUltralente,
    meal: e.meal,
    exercise: e.exercise,
    hypo_symptom: e.hypoSymptom,
    notes: e.notes,
  }));

  return {
    total_entries: entries.length,
    mean_mg_dl: Number(mean.toFixed(1)),
    min_mg_dl: Number(Math.min(...vals).toFixed(1)),
    max_mg_dl: Number(Math.max(...vals).toFixed(1)),
    count_lt_70: vals.filter((v) => v < 70).length,
    count_lt_54: vals.filter((v) => v < 54).length,
    recent_entries: recent,
  };
}

export interface DiaryFeatureResult {
  features: Record<string, number>;
  summary: {
    totalPrior: number;
    count24h: number;
    meal6hCount: number;
    lastTimestamp: string;
  };
}

/**
 * Compute strictly causal (< T) 18 features from local diary entries for Cek Risiko (K2/K3).
 */
export function computeFeaturesFromDiary(
  entries: DiaryEntry[],
  targetTime: Date = new Date()
): DiaryFeatureResult | null {
  const tMs = targetTime.getTime();
  const prior = entries
    .filter((e) => new Date(e.timestamp).getTime() < tMs)
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  if (prior.length === 0) return null;

  const last = prior[prior.length - 1];
  const lastMs = new Date(last.timestamp).getTime();
  const hoursSinceLastBg = Math.min(Math.max((tMs - lastMs) / 3600000, 0.1), 24.0);

  let bgDeltaLast = 0;
  let bgRatePerHour = 0;
  if (prior.length >= 2) {
    const prev2 = prior[prior.length - 2];
    const prev2Ms = new Date(prev2.timestamp).getTime();
    bgDeltaLast = last.glucose - prev2.glucose;
    const dtH = (lastMs - prev2Ms) / 3600000;
    bgRatePerHour = dtH > 0 ? bgDeltaLast / dtH : 0;
  }

  const win24Start = tMs - 24 * 3600000;
  const win6Start = tMs - 6 * 3600000;
  const in24 = prior.filter((e) => new Date(e.timestamp).getTime() >= win24Start);
  const in6 = prior.filter((e) => new Date(e.timestamp).getTime() >= win6Start);

  const bgVals24 = in24.map((e) => e.glucose);
  const bgCount24h = bgVals24.length;
  const bgMean24h =
    bgCount24h > 0 ? bgVals24.reduce((s, v) => s + v, 0) / bgCount24h : last.glucose;
  const bgMin24h = bgCount24h > 0 ? Math.min(...bgVals24) : last.glucose;
  const bgMax24h = bgCount24h > 0 ? Math.max(...bgVals24) : last.glucose;
  const bgStd24h =
    bgCount24h >= 2
      ? Math.sqrt(
          bgVals24.reduce((s, v) => s + (v - bgMean24h) ** 2, 0) / (bgCount24h - 1)
        )
      : 0;

  const hypoCount24h = bgVals24.filter((v) => v < 70).length;
  const hypoSymptom24h = in24.filter((e) => e.hypoSymptom).length;

  const insReg24h = in24.reduce((s, e) => s + (e.insulinReg || 0), 0);
  const insNph24h = in24.reduce((s, e) => s + (e.insulinNph || 0), 0);
  const insUltra24h = in24.reduce((s, e) => s + (e.insulinUltralente || 0), 0);

  const priorIns = prior.filter(
    (e) => (e.insulinReg || 0) + (e.insulinNph || 0) + (e.insulinUltralente || 0) > 0
  );
  const hoursSinceLastIns =
    priorIns.length > 0
      ? Math.max((tMs - new Date(priorIns[priorIns.length - 1].timestamp).getTime()) / 3600000, 0.1)
      : 12.0;

  // Non-typical meal (kode 67/68; kode 66 dibuang) in 6h/24h + exercise (kode 69-71) in 24h
  const meal6hCount = in6.filter((e) => e.meal === "more" || e.meal === "less").length;
  const mealEx24h = in24.filter(
    (e) =>
      e.meal === "more" ||
      e.meal === "less" ||
      e.exercise === "typical" ||
      e.exercise === "more" ||
      e.exercise === "less"
  ).length;

  return {
    features: {
      bg_last: Number(last.glucose.toFixed(1)),
      meas_code: last.measCode,
      hour_of_day: targetTime.getHours(),
      hours_since_last_bg: Number(hoursSinceLastBg.toFixed(2)),
      bg_delta_last: Number(bgDeltaLast.toFixed(1)),
      bg_rate_per_hour: Number(bgRatePerHour.toFixed(2)),
      bg_mean_24h: Number(bgMean24h.toFixed(1)),
      bg_std_24h: Number(bgStd24h.toFixed(1)),
      bg_min_24h: Number(bgMin24h.toFixed(1)),
      bg_max_24h: Number(bgMax24h.toFixed(1)),
      bg_count_24h: bgCount24h,
      hypo_count_24h: hypoCount24h,
      hypo_symptom_24h: hypoSymptom24h,
      insulin_reg_24h: Number(insReg24h.toFixed(1)),
      insulin_nph_24h: Number(insNph24h.toFixed(1)),
      insulin_ultralente_24h: Number(insUltra24h.toFixed(1)),
      hours_since_last_insulin: Number(hoursSinceLastIns.toFixed(2)),
      meal_exercise_events_24h: mealEx24h,
    },
    summary: {
      totalPrior: prior.length,
      count24h: bgCount24h,
      meal6hCount,
      lastTimestamp: last.timestamp.replace("T", " "),
    },
  };
}
