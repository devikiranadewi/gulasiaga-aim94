import React, { useMemo, useRef, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowRight, Download, FileText, HardDriveDownload, Plus, Sparkles, Trash2, Upload } from "lucide-react";
import type { PageKey } from "../types";
import {
  createSampleDiaryEntries,
  exportDiaryBackupJson,
  exportDiaryToCsv,
  formatLocalInputDate,
  loadDiaryEntries,
  MEAS_CODE_OPTIONS,
  parseAndValidateDiaryBackup,
  saveDiaryEntries,
  type DiaryEntry,
} from "../utils/diary";
import { DoctorReportView } from "../components/DoctorReportView";
import { InteractiveCard } from "../components/InteractiveCard";
import { AnimatedNumber } from "../components/AnimatedNumber";
import { RevealSection } from "../hooks/useReveal";
import { usePreferences } from "../context/PreferencesContext";

interface DiaryPageProps {
  onNavigate: (page: PageKey) => void;
}

const MEAL_LABELS: Record<DiaryEntry["meal"], string> = {
  none: "Tidak dicatat",
  typical: "Porsi biasa",
  more: "Lebih banyak",
  less: "Lebih sedikit",
};

const EXERCISE_LABELS: Record<DiaryEntry["exercise"], string> = {
  none: "Tidak olahraga",
  typical: "Olahraga biasa",
  more: "Lebih berat",
  less: "Lebih ringan",
};

export const DiaryPage: React.FC<DiaryPageProps> = ({ onNavigate }) => {
  const { unit, toDisplay, fromDisplay, formatGlucose, level1, level2 } = usePreferences();
  const [viewMode, setViewMode] = useState<"diary" | "report">("diary");
  const [entries, setEntries] = useState<DiaryEntry[]>(() => loadDiaryEntries());
  const [timestamp, setTimestamp] = useState<string>(() => formatLocalInputDate(new Date()));
  const [glucose, setGlucose] = useState<string>("110");
  const [measCode, setMeasCode] = useState<number>(58);
  const [insulinReg, setInsulinReg] = useState<string>("0");
  const [insulinNph, setInsulinNph] = useState<string>("0");
  const [insulinUltralente, setInsulinUltralente] = useState<string>("0");
  const [meal, setMeal] = useState<DiaryEntry["meal"]>("typical");
  const [exercise, setExercise] = useState<DiaryEntry["exercise"]>("none");
  const [hypoSymptom, setHypoSymptom] = useState<boolean>(false);
  const [notes, setNotes] = useState<string>("");
  const [backupNotice, setBackupNotice] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  const persist = (next: DiaryEntry[]) => {
    saveDiaryEntries(next);
    setEntries(loadDiaryEntries());
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const rawInput = parseFloat(glucose);
    if (Number.isNaN(rawInput)) return;
    const gMgdl = fromDisplay(rawInput);
    if (gMgdl < 20 || gMgdl > 600) return;
    const item: DiaryEntry = {
      id: `ent-${Date.now()}`,
      timestamp,
      glucose: Number(gMgdl.toFixed(1)),
      measCode,
      insulinReg: Math.max(0, parseFloat(insulinReg) || 0),
      insulinNph: Math.max(0, parseFloat(insulinNph) || 0),
      insulinUltralente: Math.max(0, parseFloat(insulinUltralente) || 0),
      meal,
      exercise,
      hypoSymptom,
      notes: notes.trim(),
    };
    persist([...entries, item]);
    setNotes("");
    setHypoSymptom(false);
    setTimestamp(formatLocalInputDate(new Date()));
  };

  const handleDeleteOne = (id: string) => {
    persist(entries.filter((e) => e.id !== id));
  };

  const handleClearAll = () => {
    if (entries.length === 0) return;
    if (window.confirm("Hapus semua catatan di Buku Harian perangkat ini?")) {
      persist([]);
    }
  };

  const handleFillSample = () => {
    persist(createSampleDiaryEntries());
    setBackupNotice({ tone: "ok", text: "10 catatan contoh berhasil dimuat ke Buku Harian perangkat ini." });
  };

  const handleSaveBackup = () => {
    if (entries.length === 0) return;
    exportDiaryBackupJson(entries);
    setBackupNotice({
      tone: "ok",
      text: `Cadangan berisi ${entries.length} catatan berhasil disimpan sebagai file .json.`,
    });
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const { entries: restored, error } = parseAndValidateDiaryBackup(text);
      if (error) {
        setBackupNotice({ tone: "err", text: error });
        return;
      }
      persist(restored);
      setBackupNotice({
        tone: "ok",
        text: `Berhasil memulihkan ${restored.length} catatan dari file cadangan (${file.name}).`,
      });
    } catch {
      setBackupNotice({ tone: "err", text: "Gagal membaca file cadangan. Coba ulangi dengan file .json yang valid." });
    }
  };

  const stats = useMemo(() => {
    if (entries.length === 0) {
      return { count: 0, mean: 0, lt70: 0, lt54: 0 };
    }
    const vals = entries.map((e) => e.glucose);
    const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
    return {
      count: vals.length,
      mean,
      lt70: vals.filter((v) => v < 70).length,
      lt54: vals.filter((v) => v < 54).length,
    };
  }, [entries]);

  const chartData = useMemo(
    () =>
      entries.map((e) => ({
        label: e.timestamp.slice(5, 16).replace("T", " "),
        glucose: toDisplay(e.glucose),
        meas: MEAS_CODE_OPTIONS.find((m) => m.code === e.measCode)?.short ?? `Kode ${e.measCode}`,
      })),
    [entries, toDisplay]
  );

  const reversedEntries = useMemo(() => [...entries].reverse(), [entries]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="no-print bg-white border border-[#E7E5E0] border-l-4 border-l-[#0F766E] rounded-2xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#0F172A]">
            Buku Harian Glukosa &amp; Insulin
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Catat pemantauan mandiri harian Anda. Tersimpan pribadi hanya di perangkat ini (tidak
            dikirim ke server) dan dapat dicetak sebagai Laporan untuk Dokter.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            onClick={handleFillSample}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F0FDFA] hover:bg-[#CCFBF1] border border-[#CCFBF1] text-[#0F766E] text-xs font-semibold transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Isi Data Contoh
          </button>
          <button
            onClick={() => exportDiaryToCsv(entries)}
            disabled={entries.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-[#FAF9F6] border border-[#E7E5E0] text-[#0F172A] text-xs font-medium disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor CSV
          </button>
          <button
            onClick={handleSaveBackup}
            disabled={entries.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-[#FAF9F6] border border-[#E7E5E0] text-[#0F172A] text-xs font-medium disabled:opacity-40"
          >
            <HardDriveDownload className="w-3.5 h-3.5 text-[#0F766E]" />
            Simpan Cadangan (.json)
          </button>
          <button
            onClick={() => restoreInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-[#FAF9F6] border border-[#E7E5E0] text-[#0F172A] text-xs font-medium"
          >
            <Upload className="w-3.5 h-3.5 text-[#0369A1]" />
            Pulihkan Cadangan (.json)
          </button>
          <input
            ref={restoreInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleRestoreFile}
            className="hidden"
            aria-label="Pilih file cadangan JSON Buku Harian"
          />
          <button
            onClick={handleClearAll}
            disabled={entries.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] text-[#DC2626] text-xs font-medium disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Hapus Semua
          </button>
        </div>
      </div>

      {backupNotice && (
        <div
          role="status"
          className={`no-print rounded-xl px-4 py-3 text-xs flex items-center justify-between gap-3 border ${
            backupNotice.tone === "ok"
              ? "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
          }`}
        >
          <span>{backupNotice.text}</span>
          <button
            onClick={() => setBackupNotice(null)}
            className="font-semibold underline shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Sub-Tab Switcher: Catatan Harian vs Laporan untuk Dokter */}
      <div className="no-print flex flex-wrap gap-2 border-b border-[#E7E5E0] pb-2">
        <button
          onClick={() => setViewMode("diary")}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            viewMode === "diary"
              ? "bg-[#0F766E] text-white"
              : "bg-white border border-[#E7E5E0] text-[#475569] hover:text-[#0F172A]"
          }`}
        >
          Catatan Harian
        </button>
        <button
          onClick={() => setViewMode("report")}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            viewMode === "report"
              ? "bg-[#0F766E] text-white"
              : "bg-white border border-[#E7E5E0] text-[#475569] hover:text-[#0F172A]"
          }`}
        >
          <FileText className="w-4 h-4" />
          Laporan untuk Dokter (7/14/30 Hari)
        </button>
      </div>

      {viewMode === "report" ? (
        <DoctorReportView entries={entries} />
      ) : (
        <>

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <InteractiveCard className="bg-white border border-[#E7E5E0] rounded-xl p-4">
          <div className="text-xs text-[#64748B]">Total Catatan Lokal</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A] mt-1">
            <AnimatedNumber value={stats.count} decimals={0} />
          </div>
          <div className="text-[11px] text-[#0F766E] mt-1">Tersimpan di browser ini</div>
        </InteractiveCard>
        <InteractiveCard className="bg-white border border-[#E7E5E0] rounded-xl p-4">
          <div className="text-xs text-[#64748B]">Rata-rata Glukosa</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A] mt-1">
            {stats.count > 0 ? (
              <AnimatedNumber value={toDisplay(stats.mean)} decimals={1} suffix={` ${unit}`} />
            ) : (
              "—"
            )}
          </div>
          <div className="text-[11px] text-[#64748B] mt-1">Seluruh catatan tersimpan</div>
        </InteractiveCard>
        <InteractiveCard className="bg-white border border-[#E7E5E0] rounded-xl p-4">
          <div className="text-xs text-[#64748B]">Level 1 (&lt; {level1} {unit})</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#D97706] mt-1">
            <AnimatedNumber value={stats.lt70} decimals={0} />
          </div>
          <div className="text-[11px] text-[#B45309] mt-1">
            {stats.count > 0 ? `${((stats.lt70 / stats.count) * 100).toFixed(1)}% dari total` : "Belum ada data"}
          </div>
        </InteractiveCard>
        <InteractiveCard className="bg-white border border-[#E7E5E0] rounded-xl p-4">
          <div className="text-xs text-[#64748B]">Level 2 (&lt; {level2} {unit})</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#DC2626] mt-1">
            <AnimatedNumber value={stats.lt54} decimals={0} />
          </div>
          <div className="text-[11px] text-[#DC2626] mt-1">Perlu perhatian klinis</div>
        </InteractiveCard>
      </div>

      {/* Grafik Tren Glukosa */}
      <RevealSection delayMs={50}>
      <div className="bg-white border border-[#E7E5E0] rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Grafik Tren Glukosa Darah (Batas Level 1: {level1} &amp; Level 2: {level2} {unit})
            </h2>
            <p className="text-xs text-[#64748B]">
              Garis putus-putus kuning menandai {level1} {unit} dan merah menandai {level2} {unit}.
            </p>
          </div>
          {entries.length > 0 && (
            <button
              onClick={() => onNavigate("cek-risiko")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F766E] hover:bg-[#0D5E58] text-white text-xs font-medium"
            >
              Analisis di Cek Risiko
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {chartData.length > 0 ? (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 12, right: 20, left: 0, bottom: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E0" />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                <YAxis domain={[unit === "mmol/L" ? 1.5 : 30, "auto"]} tick={{ fontSize: 11 }} unit=" " />
                <Tooltip
                  formatter={(v: any) => [`${v} ${unit}`, "Glukosa"]}
                  labelFormatter={(l) => `Waktu: ${l}`}
                />
                <ReferenceLine
                  y={level1}
                  stroke="#D97706"
                  strokeDasharray="4 4"
                  label={{ value: `Level 1 (${level1} ${unit})`, fill: "#B45309", fontSize: 11, position: "insideTopRight" }}
                />
                <ReferenceLine
                  y={level2}
                  stroke="#DC2626"
                  strokeDasharray="4 4"
                  label={{ value: `Level 2 (${level2} ${unit})`, fill: "#DC2626", fontSize: 11, position: "insideBottomRight" }}
                />
                <Line
                  type="monotone"
                  dataKey="glucose"
                  name={`Glukosa (${unit})`}
                  stroke="#0F766E"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: "#0F766E" }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="py-12 text-center bg-[#FAF9F6] border border-dashed border-[#D6D3CD] rounded-xl text-sm text-[#64748B]">
            Belum ada catatan glukosa. Tambahkan catatan di bawah atau klik{" "}
            <button onClick={handleFillSample} className="text-[#0F766E] font-semibold underline">
              Isi Data Contoh
            </button>{" "}
            untuk melihat grafik tren.
          </div>
        )}
      </div>
      </RevealSection>

      {/* Form Input + Daftar Catatan */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleAdd}
          className="lg:col-span-5 bg-white border border-[#E7E5E0] rounded-2xl p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-[#0F172A]">Tambah Catatan Baru</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Waktu Pengukuran
              </label>
              <input
                type="datetime-local"
                required
                value={timestamp}
                onChange={(e) => setTimestamp(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] font-mono text-xs focus:outline-none focus:border-[#0F766E]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Kadar Glukosa <span className="font-mono text-[#64748B]">({unit})</span>
              </label>
              <input
                type="number"
                required
                min={unit === "mmol/L" ? 1.1 : 20}
                max={unit === "mmol/L" ? 33.3 : 600}
                step={unit === "mmol/L" ? 0.1 : 1}
                value={glucose}
                onChange={(e) => setGlucose(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] font-mono text-sm focus:outline-none focus:border-[#0F766E]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">
              Jadwal Pengukuran
            </label>
            <select
              value={measCode}
              onChange={(e) => setMeasCode(parseInt(e.target.value, 10))}
              className="w-full px-3 py-2 rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] text-xs focus:outline-none focus:border-[#0F766E]"
            >
              {MEAS_CODE_OPTIONS.map((o) => (
                <option key={o.code} value={o.code}>
                  {o.short}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">
                Reguler (unit)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={insulinReg}
                onChange={(e) => setInsulinReg(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">
                NPH (unit)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={insulinNph}
                onChange={(e) => setInsulinNph(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">
                UltraLente (unit)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={insulinUltralente}
                onChange={(e) => setInsulinUltralente(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] font-mono text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Pola Makan</label>
              <select
                value={meal}
                onChange={(e) => setMeal(e.target.value as DiaryEntry["meal"])}
                className="w-full px-3 py-2 rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] text-xs"
              >
                {Object.entries(MEAL_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Olahraga</label>
              <select
                value={exercise}
                onChange={(e) => setExercise(e.target.value as DiaryEntry["exercise"])}
                className="w-full px-3 py-2 rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] text-xs"
              >
                {Object.entries(EXERCISE_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#0F172A] cursor-pointer">
            <input
              type="checkbox"
              checked={hypoSymptom}
              onChange={(e) => setHypoSymptom(e.target.checked)}
              className="w-4 h-4 accent-[#DC2626] rounded"
            />
            Mengalami gejala hipoglikemia (gemetar, keringat dingin, pusing, lemas)
          </label>

          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Catatan Khusus</label>
            <input
              type="text"
              placeholder="Mis. terlambat makan, aktivitas fisik lebih padat..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] text-xs"
            />
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D5E58] text-white text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" />
            Simpan ke Buku Harian
          </button>
        </form>

        {/* Riwayat Catatan */}
        <div className="lg:col-span-7 bg-white border border-[#E7E5E0] rounded-2xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#0F172A]">
              Riwayat Catatan ({entries.length})
            </h2>
            <span className="font-mono text-xs text-[#64748B]">Terbaru di atas</span>
          </div>

          {reversedEntries.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#64748B]">
              Belum ada catatan tersimpan di perangkat ini.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
              {reversedEntries.map((item) => {
                const isL2 = item.glucose < 54;
                const isL1 = item.glucose < 70 && item.glucose >= 54;
                const badgeCls = isL2
                  ? "bg-[#FEE2E2] text-[#DC2626]"
                  : isL1
                  ? "bg-[#FEF3C7] text-[#B45309]"
                  : "bg-[#ECFDF5] text-[#059669]";
                const measShort =
                  MEAS_CODE_OPTIONS.find((m) => m.code === item.measCode)?.short ?? `Kode ${item.measCode}`;
                return (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`font-mono text-sm font-semibold px-2 py-0.5 rounded ${badgeCls}`}>
                          {formatGlucose(item.glucose)}
                        </span>
                        <span className="font-mono text-xs text-[#475569]">
                          {item.timestamp.replace("T", " ")}
                        </span>
                        <span className="text-xs text-[#64748B]">· {measShort}</span>
                        {item.hypoSymptom && (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]">
                            Gejala Hipo
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#475569] flex flex-wrap gap-x-3 gap-y-0.5">
                        {(item.insulinReg > 0 || item.insulinNph > 0 || item.insulinUltralente > 0) && (
                          <span className="font-mono">
                            Insulin: R {item.insulinReg} / NPH {item.insulinNph} / UL {item.insulinUltralente} u
                          </span>
                        )}
                        {item.meal !== "none" && <span>Makan: {MEAL_LABELS[item.meal]}</span>}
                        {item.exercise !== "none" && <span>Aktivitas: {EXERCISE_LABELS[item.exercise]}</span>}
                      </div>
                      {item.notes && (
                        <div className="text-xs text-[#64748B]">{item.notes}</div>
                      )}
                    </div>
                    <button
                      onClick={() => handleDeleteOne(item.id)}
                      aria-label="Hapus catatan"
                      className="p-1.5 rounded-lg text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2] shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

        </>
      )}
    </div>
  );
};
