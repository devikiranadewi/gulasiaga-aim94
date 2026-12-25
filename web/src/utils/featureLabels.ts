export const FEATURE_HUMAN_LABELS: Record<string, string> = {
  bg_last: "Gula Darah Terakhir",
  meas_code: "Jadwal Pengukuran",
  hour_of_day: "Jam Pengukuran",
  hours_since_last_bg: "Jeda Cek Terakhir",
  bg_delta_last: "Perubahan Gula Terakhir",
  bg_rate_per_hour: "Laju Perubahan Gula",
  bg_mean_24h: "Rata-rata Gula 24 Jam",
  bg_std_24h: "Variabilitas Gula 24 Jam",
  bg_min_24h: "Gula Terendah 24 Jam",
  bg_max_24h: "Gula Tertinggi 24 Jam",
  bg_count_24h: "Frekuensi Cek 24 Jam",
  hypo_count_24h: "Episode Hipo 24 Jam",
  hypo_symptom_24h: "Gejala Hipo 24 Jam",
  insulin_reg_24h: "Insulin Reguler 24 Jam",
  insulin_nph_24h: "Insulin NPH 24 Jam",
  insulin_ultralente_24h: "Insulin UltraLente 24 Jam",
  hours_since_last_insulin: "Jeda Insulin Terakhir",
  meal_exercise_events_24h: "Makan & Olahraga 24 Jam",
};

export function humanizeFeature(name: string): string {
  return FEATURE_HUMAN_LABELS[name] ?? name;
}
