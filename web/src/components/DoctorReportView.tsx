import React, { useMemo, useState } from "react";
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
import { FileText, Printer } from "lucide-react";
import { MEAS_CODE_OPTIONS, type DiaryEntry } from "../utils/diary";
import { InteractiveCard } from "../components/InteractiveCard";
import { AnimatedNumber } from "../components/AnimatedNumber";
import { usePreferences } from "../context/PreferencesContext";

interface DoctorReportViewProps {
  entries: DiaryEntry[];
}

type DayRange = 7 | 14 | 30;

export const DoctorReportView: React.FC<DoctorReportViewProps> = ({ entries }) => {
  const { unit, toDisplay, formatGlucose, level1, level2 } = usePreferences();
  const [days, setDays] = useState<DayRange>(7);

  const now = useMemo(() => new Date(), []);
  const startDate = useMemo(() => new Date(now.getTime() - days * 24 * 3600 * 1000), [now, days]);

  const filtered = useMemo(() => {
    const startMs = startDate.getTime();
    return entries
      .filter((e) => new Date(e.timestamp).getTime() >= startMs)
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  }, [entries, startDate]);

  const summary = useMemo(() => {
    if (filtered.length === 0) {
      return {
        count: 0,
        mean: 0,
        min: 0,
        max: 0,
        lt70: 0,
        lt70Pct: 0,
        lt54: 0,
        lt54Pct: 0,
        symptoms: 0,
      };
    }
    const vals = filtered.map((e) => e.glucose);
    const count = vals.length;
    const mean = vals.reduce((s, v) => s + v, 0) / count;
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const lt70 = vals.filter((v) => v < 70).length;
    const lt54 = vals.filter((v) => v < 54).length;
    const symptoms = filtered.filter((e) => e.hypoSymptom).length;
    return {
      count,
      mean,
      min,
      max,
      lt70,
      lt70Pct: (lt70 / count) * 100,
      lt54,
      lt54Pct: (lt54 / count) * 100,
      symptoms,
    };
  }, [filtered]);

  const chartData = useMemo(
    () =>
      filtered.map((e) => ({
        label: e.timestamp.slice(5, 16).replace("T", " "),
        glucose: toDisplay(e.glucose),
      })),
    [filtered, toDisplay]
  );

  const fmtDate = (d: Date) =>
    d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });

  return (
    <div className="space-y-5">
      {/* Control Bar (hidden on print) */}
      <div className="no-print bg-white border border-[#E7E5E0] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-medium text-[#475569]">Rentang Laporan:</span>
          {([7, 14, 30] as DayRange[]).map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                days === d
                  ? "bg-[#0F766E] text-white"
                  : "bg-[#FAF9F6] border border-[#E7E5E0] text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              {d} Hari Terakhir
            </button>
          ))}
        </div>

        <button
          onClick={() => window.print()}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold disabled:opacity-40 transition-colors"
        >
          <Printer className="w-4 h-4" />
          Unduh PDF (Cetak A4)
        </button>
      </div>

      {/* Printable A4 Report Sheet */}
      <div className="report-sheet bg-white border border-[#E7E5E0] rounded-2xl p-6 sm:p-8 space-y-6">
        {/* Document Header */}
        <div className="border-b border-[#E7E5E0] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[#0F766E] font-medium mb-1">
              <FileText className="w-3.5 h-3.5" />
              GulaSiaga · Ringkasan Pemantauan Mandiri
            </div>
            <h2 className="font-serif text-2xl font-semibold text-[#0F172A]">
              Laporan untuk Dokter ({days} Hari Terakhir)
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Periode: <span className="font-mono text-[#0F172A]">{fmtDate(startDate)}</span> –{" "}
              <span className="font-mono text-[#0F172A]">{fmtDate(now)}</span>
            </p>
          </div>
          <div className="text-xs text-[#64748B] font-mono sm:text-right">
            <div>Dicetak: {fmtDate(now)}</div>
            <div>Satuan: {unit}</div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-12 text-center bg-[#FAF9F6] border border-dashed border-[#D6D3CD] rounded-xl text-sm text-[#64748B]">
            Belum ada catatan dalam {days} hari terakhir. Tambahkan catatan atau klik{" "}
            <strong>Isi Data Contoh</strong> pada tab Buku Harian.
          </div>
        ) : (
          <>
            {/* Ringkasan Klinis */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <InteractiveCard className="bg-[#FAF9F6] border border-[#E7E5E0] rounded-xl p-3">
                <div className="text-[11px] text-[#64748B]">Jumlah Cek</div>
                <div className="font-mono tabular-nums text-xl font-semibold text-[#0F172A] mt-0.5">
                  <AnimatedNumber value={summary.count} decimals={0} />
                </div>
              </InteractiveCard>
              <InteractiveCard className="bg-[#FAF9F6] border border-[#E7E5E0] rounded-xl p-3">
                <div className="text-[11px] text-[#64748B]">Rata-rata BG</div>
                <div className="font-mono tabular-nums text-xl font-semibold text-[#0F766E] mt-0.5">
                  <AnimatedNumber value={toDisplay(summary.mean)} decimals={1} />
                </div>
                <div className="font-mono text-[10px] text-[#64748B]">{unit}</div>
              </InteractiveCard>
              <InteractiveCard className="bg-[#FAF9F6] border border-[#E7E5E0] rounded-xl p-3">
                <div className="text-[11px] text-[#64748B]">Min / Maks</div>
                <div className="font-mono tabular-nums text-lg font-semibold text-[#0F172A] mt-0.5">
                  {formatGlucose(summary.min, false)}–{formatGlucose(summary.max, false)}
                </div>
                <div className="font-mono text-[10px] text-[#64748B]">{unit}</div>
              </InteractiveCard>
              <InteractiveCard className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3">
                <div className="text-[11px] text-[#B45309]">Level 1 (&lt; {level1})</div>
                <div className="font-mono tabular-nums text-xl font-semibold text-[#B45309] mt-0.5">
                  <AnimatedNumber value={summary.lt70} decimals={0} />
                </div>
                <div className="font-mono text-[10px] text-[#B45309]">
                  {summary.lt70Pct.toFixed(1)}%
                </div>
              </InteractiveCard>
              <InteractiveCard className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3">
                <div className="text-[11px] text-[#DC2626]">Level 2 (&lt; {level2})</div>
                <div className="font-mono tabular-nums text-xl font-semibold text-[#DC2626] mt-0.5">
                  <AnimatedNumber value={summary.lt54} decimals={0} />
                </div>
                <div className="font-mono text-[10px] text-[#DC2626]">
                  {summary.lt54Pct.toFixed(1)}%
                </div>
              </InteractiveCard>
              <InteractiveCard className="bg-[#FAF9F6] border border-[#E7E5E0] rounded-xl p-3">
                <div className="text-[11px] text-[#64748B]">Gejala Hipo</div>
                <div className="font-mono tabular-nums text-xl font-semibold text-[#0F172A] mt-0.5">
                  <AnimatedNumber value={summary.symptoms} decimals={0} />
                </div>
                <div className="font-mono text-[10px] text-[#64748B]">kejadian</div>
              </InteractiveCard>
            </div>

            {/* Grafik Tren */}
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A] mb-2">
                Grafik Tren Glukosa ({days} Hari)
              </h3>
              <div className="h-60 border border-[#E7E5E0] rounded-xl p-3 bg-[#FAF9F6]/50">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E0" />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                    <YAxis domain={[unit === "mmol/L" ? 1.5 : 30, "auto"]} tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(v: any) => [`${v} ${unit}`, "Glukosa"]} />
                    <ReferenceLine
                      y={level1}
                      stroke="#D97706"
                      strokeDasharray="4 4"
                      label={{ value: `${level1} ${unit}`, fill: "#B45309", fontSize: 10, position: "insideTopRight" }}
                    />
                    <ReferenceLine
                      y={level2}
                      stroke="#DC2626"
                      strokeDasharray="4 4"
                      label={{ value: `${level2} ${unit}`, fill: "#DC2626", fontSize: 10, position: "insideBottomRight" }}
                    />
                    <Line
                      type="monotone"
                      dataKey="glucose"
                      stroke="#0F766E"
                      strokeWidth={2.2}
                      dot={{ r: 3.5, fill: "#0F766E" }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Tabel Log Ringkas */}
            <div className="overflow-x-auto">
              <h3 className="text-sm font-semibold text-[#0F172A] mb-2">
                Tabel Catatan Ringkas ({filtered.length} Pengukuran)
              </h3>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E7E5E0] text-[#64748B]">
                    <th className="py-2 pr-2">Waktu</th>
                    <th className="py-2 pr-2">Glukosa</th>
                    <th className="py-2 pr-2">Jenis Cek</th>
                    <th className="py-2 pr-2">Insulin (Reg / NPH / UL)</th>
                    <th className="py-2 pr-2">Gejala</th>
                    <th className="py-2">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {filtered.map((item) => {
                    const measShort =
                      MEAS_CODE_OPTIONS.find((m) => m.code === item.measCode)?.short ?? `Kode ${item.measCode}`;
                    const gCls =
                      item.glucose < 54
                        ? "text-[#DC2626] font-semibold"
                        : item.glucose < 70
                        ? "text-[#B45309] font-semibold"
                        : "text-[#0F172A]";
                    return (
                      <tr key={item.id}>
                        <td className="py-2 pr-2 font-mono whitespace-nowrap">
                          {item.timestamp.replace("T", " ")}
                        </td>
                        <td className={`py-2 pr-2 font-mono tabular-nums ${gCls}`}>
                          {formatGlucose(item.glucose)}
                        </td>
                        <td className="py-2 pr-2 text-[#475569]">{measShort}</td>
                        <td className="py-2 pr-2 font-mono text-[#475569]">
                          {item.insulinReg}/{item.insulinNph}/{item.insulinUltralente} u
                        </td>
                        <td className="py-2 pr-2">
                          {item.hypoSymptom ? (
                            <span className="text-[#DC2626] font-medium">Ya</span>
                          ) : (
                            <span className="text-[#64748B]">—</span>
                          )}
                        </td>
                        <td className="py-2 text-[#475569]">{item.notes || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* Mandatory Report Disclaimer */}
        <div className="pt-4 border-t border-[#E7E5E0] text-xs text-[#78350F] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3.5">
          <strong>Catatan Penting:</strong> Ringkasan catatan pemantauan mandiri, bukan diagnosis
          medis. Gunakan laporan ini sebagai bahan diskusi bersama dokter atau tenaga kesehatan yang
          merawat Anda.
        </div>
      </div>
    </div>
  );
};
