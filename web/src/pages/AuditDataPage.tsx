import React, { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, Info, Search } from "lucide-react";
import type { ArtifactsPayload } from "../types";
import { InteractiveCard } from "../components/InteractiveCard";
import { AnimatedNumber } from "../components/AnimatedNumber";
import { RevealSection } from "../hooks/useReveal";
import { humanizeFeature } from "../utils/featureLabels";

interface AuditDataPageProps {
  data: ArtifactsPayload;
}

const DOMAIN_GROUPS = [
  {
    code: "K1 · 3 Atribut",
    title: "Konteks Pengukuran",
    items: "Gula Darah Terakhir, Jadwal Pengukuran (pra/pasca makan), dan Jam Pengukuran (0–23).",
    tone: "bg-[#F0FDFA] text-[#0F766E] border-[#CCFBF1]",
  },
  {
    code: "K2 · 7 Atribut",
    title: "Riwayat Glukosa 24 Jam",
    items:
      "Jeda Cek Terakhir (cap 24j), Perubahan & Laju Gula, Rata-rata, Variabilitas, Nilai Terendah & Tertinggi 24 Jam.",
    tone: "bg-[#F0F9FF] text-[#0369A1] border-[#BAE6FD]",
  },
  {
    code: "K3 · 8 Atribut",
    title: "Insulin & Gaya Hidup",
    items:
      "Frekuensi Cek, Episode & Gejala Hipo 24j, Dosis Insulin (Reguler, NPH, UltraLente), Jeda Insulin, serta Makan & Olahraga.",
    tone: "bg-[#FAF5FF] text-[#6D28D9] border-[#E9D5FF]",
  },
];

export const AuditDataPage: React.FC<AuditDataPageProps> = ({ data }) => {
  const { audit, eda } = data;
  const [scenarioFilter, setScenarioFilter] = useState<"ALL" | "K1" | "K2" | "K3">("ALL");
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<"audit" | "kamus" | "eda">("audit");

  const filteredFeatures = useMemo(() => {
    return audit.feature_dictionary.filter((f) => {
      const matchScen =
        scenarioFilter === "ALL"
          ? true
          : scenarioFilter === "K1"
          ? f.scenario_min === "K1"
          : scenarioFilter === "K2"
          ? f.scenario_min === "K1" || f.scenario_min === "K2"
          : true;
      const q = search.trim().toLowerCase();
      const matchText =
        !q ||
        f.name.toLowerCase().includes(q) ||
        humanizeFeature(f.name).toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q) ||
        f.window.toLowerCase().includes(q);
      return matchScen && matchText;
    });
  }, [audit.feature_dictionary, scenarioFilter, search]);

  const maxFunnel = audit.funnel[0]?.count || 29330;

  const targetDonutData = useMemo(() => {
    const pos = audit.target_summary.positive_count;
    const neg = audit.target_summary.negative_count;
    const tot = audit.target_summary.total_instances || 1;
    return [
      {
        name: "Normal (≥ 70 mg/dL)",
        value: neg,
        pct: (neg / tot) * 100,
        color: "#0F766E",
      },
      {
        name: "Hipoglikemia (< 70 mg/dL)",
        value: pos,
        pct: (pos / tot) * 100,
        color: "#DC2626",
      },
    ];
  }, [audit.target_summary]);

  return (
    <div className="space-y-6">
      {/* Header selaras dengan /dataset referensi */}
      <div className="bg-white border border-[#E7E5E0] border-l-4 border-l-[#0F766E] rounded-2xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono font-medium text-[#0F766E] tracking-wide mb-1">
            EKSPLORASI &amp; AUDIT DATA · UCI MACHINE LEARNING REPOSITORY
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#0F172A]">
            Dataset Diabetes AIM-94 (UCI ID 34)
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            {audit.target_summary.total_instances.toLocaleString("id-ID")} pengukuran valid dari{" "}
            {audit.funnel[2].count} unit pasien dan 18 atribut klinis terverifikasi.
          </p>
        </div>
        <a
          href="/api/dataset/sample-csv"
          download="gulasiaga_aim94_sample_200.csv"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#F0FDFA] border border-[#CBD5E1] hover:border-[#0F766E] text-[#0F172A] text-sm font-medium transition-colors self-start md:self-center shrink-0"
        >
          <Download className="w-4 h-4 text-[#0F766E]" />
          Download Sampel CSV
        </a>
      </div>

      {/* Grid Utama Atas 2 Kolom: Donut Distribusi Target + Komposisi 18 Atribut & Catatan Verifikasi */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Kiri: Donut Chart Distribusi Target */}
        <InteractiveCard className="lg:col-span-5 bg-white border border-[#E7E5E0] rounded-2xl p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">Distribusi Target Pengukuran</h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Proporsi kejadian hipoglikemia (&lt; 70 mg/dL) pada seluruh instance berlabel.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-md bg-[#F0FDFA] border border-[#CCFBF1] text-[#0F766E] font-mono text-[11px] font-medium shrink-0">
              2 Kelas
            </span>
          </div>

          <div className="relative h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={targetDonutData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={62}
                  outerRadius={88}
                  paddingAngle={2}
                  strokeWidth={2}
                  stroke="#FFFFFF"
                >
                  {targetDonutData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(val: any, name: any) => [
                    `${Number(val).toLocaleString("id-ID")} pengukuran`,
                    name,
                  ]}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[11px] text-[#64748B]">Total Valid</span>
              <span className="font-mono tabular-nums text-xl font-semibold text-[#0F172A]">
                <AnimatedNumber value={audit.target_summary.total_instances} locale="id-ID" />
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#F1F5F9]">
            {targetDonutData.map((item) => (
              <div
                key={item.name}
                className="bg-[#FAF9F6] border border-[#E7E5E0] rounded-xl p-3"
              >
                <div className="flex items-center gap-1.5 text-[11px] text-[#475569] font-medium">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="truncate">{item.name}</span>
                </div>
                <div className="font-mono tabular-nums text-lg font-semibold text-[#0F172A] mt-1">
                  <AnimatedNumber value={item.pct} decimals={2} locale="id-ID" suffix="%" />
                </div>
                <div className="font-mono text-[11px] text-[#64748B]">
                  {item.value.toLocaleString("id-ID")} pengukuran
                </div>
              </div>
            ))}
          </div>
        </InteractiveCard>

        {/* Kanan: Komposisi 18 Atribut Masukan (3 Kartu Domain) + Catatan Verifikasi Data */}
        <div className="lg:col-span-7 bg-white border border-[#E7E5E0] rounded-2xl p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <h2 className="text-base font-semibold text-[#0F172A]">Komposisi 18 Atribut Masukan</h2>
              <span className="font-mono text-[11px] text-[#64748B]">3 Skenario Kumulatif</span>
            </div>
            <p className="text-xs text-[#64748B]">
              Seluruh fitur dihitung ketat dari catatan sebelum waktu prediksi untuk menjaga kevalidan uji klinis.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
              {DOMAIN_GROUPS.map((dom) => (
                <InteractiveCard
                  key={dom.code}
                  className="bg-[#FAF9F6] border border-[#E7E5E0] rounded-xl p-4 flex flex-col justify-between gap-2"
                >
                  <div>
                    <span
                      className={`inline-block font-mono text-[11px] font-medium px-2 py-0.5 rounded border ${dom.tone}`}
                    >
                      {dom.code}
                    </span>
                    <h3 className="text-sm font-semibold text-[#0F172A] mt-2">{dom.title}</h3>
                    <p className="text-xs text-[#475569] leading-relaxed mt-1">{dom.items}</p>
                  </div>
                </InteractiveCard>
              ))}
            </div>
          </div>

          {/* Kotak Kuning/Hangat: Catatan Verifikasi Data */}
          <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-4 flex items-start gap-3">
            <Info className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
            <div className="text-xs text-[#78350F] leading-relaxed space-y-1.5">
              <div className="font-semibold text-[#92400E]">Catatan Verifikasi Data</div>
              <p>
                Sumber resmi:{" "}
                <strong className="font-semibold">
                  UCI Machine Learning Repository ID 34 (Diabetes AIM-94)
                </strong>
                , kontribusi <em>Michael Kahn, MD, PhD</em> (Washington University, 1988–1991,
                lisensi <strong className="font-semibold">CC BY 4.0</strong>).
              </p>
              <p>
                Ringkasan audit pembersihan:{" "}
                <span className="font-mono font-semibold text-[#92400E]">
                  {audit.funnel[0].count.toLocaleString("id-ID")} →{" "}
                  {audit.funnel[1].count.toLocaleString("id-ID")} baris valid →{" "}
                  {audit.funnel[2].count} unit pasien →{" "}
                  {audit.target_summary.total_instances.toLocaleString("id-ID")} instance
                </span>{" "}
                (dipisah ketat{" "}
                <span className="font-mono font-semibold">
                  {audit.split_summary.train_units} unit latih / {audit.split_summary.holdout_units}{" "}
                  unit uji terkunci
                </span>
                , 0% kebocoran antar-pasien).
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4 KPI Ringkas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <InteractiveCard className="bg-white border border-[#E7E5E0] rounded-xl p-4">
          <div className="text-xs text-[#64748B]">Baris Mentah → Valid</div>
          <div className="font-mono tabular-nums text-xl font-semibold text-[#0F172A] mt-1">
            <AnimatedNumber value={audit.funnel[0].count} locale="id-ID" /> →{" "}
            <AnimatedNumber value={audit.funnel[1].count} locale="id-ID" />
          </div>
          <div className="font-mono text-[11px] text-[#0F766E] mt-1">
            BG {audit.valid_breakdown.glucose_rows.toLocaleString("id-ID")} · Ins{" "}
            {audit.valid_breakdown.insulin_rows.toLocaleString("id-ID")} · Lain{" "}
            {audit.valid_breakdown.other_rows.toLocaleString("id-ID")}
          </div>
        </InteractiveCard>
        <InteractiveCard className="bg-white border border-[#E7E5E0] rounded-xl p-4">
          <div className="text-xs text-[#64748B]">Unit Pasien (Overlap ≥ 30)</div>
          <div className="font-mono tabular-nums text-xl font-semibold text-[#0F172A] mt-1">
            <AnimatedNumber value={audit.funnel[2].count} suffix=" Unit" />
          </div>
          <div className="font-mono text-[11px] text-[#0F766E] mt-1">
            {audit.split_summary.train_units} Latih / {audit.split_summary.holdout_units} Holdout
          </div>
        </InteractiveCard>
        <InteractiveCard className="bg-white border border-[#E7E5E0] rounded-xl p-4">
          <div className="text-xs text-[#64748B]">Instance Berlabel</div>
          <div className="font-mono tabular-nums text-xl font-semibold text-[#0F172A] mt-1">
            <AnimatedNumber value={audit.target_summary.total_instances} locale="id-ID" />
          </div>
          <div className="font-mono text-[11px] text-[#0369A1] mt-1">
            Latih {audit.split_summary.train_instances.toLocaleString("id-ID")} · Uji{" "}
            {audit.split_summary.holdout_instances.toLocaleString("id-ID")}
          </div>
        </InteractiveCard>
        <InteractiveCard className="bg-white border border-[#E7E5E0] rounded-xl p-4">
          <div className="text-xs text-[#64748B]">Kelas Positif (&lt; 70 mg/dL)</div>
          <div className="font-mono tabular-nums text-xl font-semibold text-[#DC2626] mt-1">
            <AnimatedNumber
              value={audit.target_summary.positive_rate * 100}
              decimals={2}
              locale="id-ID"
              suffix="%"
            />
          </div>
          <div className="font-mono text-[11px] text-[#475569] mt-1">
            {audit.target_summary.positive_count.toLocaleString("id-ID")} hipo /{" "}
            {audit.target_summary.negative_count.toLocaleString("id-ID")} normal
          </div>
        </InteractiveCard>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E7E5E0] pb-2">
        {[
          { id: "audit", label: "Funnel & Temuan Audit" },
          { id: "kamus", label: "Kamus 18 Fitur (K1/K2/K3)" },
          { id: "eda", label: "EDA Khusus 42 Unit Latih" },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id as any)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeTab === t.id
                ? "bg-[#0F766E] text-white"
                : "bg-white border border-[#E7E5E0] text-[#475569] hover:text-[#0F172A]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Audit */}
      {activeTab === "audit" && (
        <RevealSection className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-[#E7E5E0] rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#0F172A]">
              Alur Pembersihan &amp; Konsolidasi Data
            </h2>
            <div className="space-y-4">
              {audit.funnel.map((stage, i) => {
                const widthPct =
                  stage.stage === "patient_units"
                    ? 36
                    : Math.max(25, Math.round((stage.count / maxFunnel) * 100));
                const colors = ["#0369A1", "#0F766E", "#0D9488", "#115E59"];
                return (
                  <div key={stage.stage} className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-[#0F172A]">
                        {i + 1}. {stage.label}
                      </span>
                      <span className="font-mono font-semibold text-[#0F766E]">
                        {stage.count.toLocaleString("id-ID")}
                      </span>
                    </div>
                    <div className="h-7 bg-[#FAF9F6] rounded-lg overflow-hidden border border-[#E7E5E0]">
                      <div
                        className="h-full rounded-lg flex items-center px-3 text-white font-mono text-xs font-medium"
                        style={{ width: `${widthPct}%`, backgroundColor: colors[i] }}
                      >
                        {stage.pct_of_raw ? `${stage.pct_of_raw}%` : ""}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#E7E5E0] rounded-2xl p-6 overflow-x-auto">
            <h2 className="text-base font-semibold text-[#0F172A] mb-4">
              Tabel Temuan Audit Kualitas Data (7 Aturan Proposal)
            </h2>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E7E5E0] text-[#64748B]">
                  <th className="py-2 pr-3 font-medium">Kode</th>
                  <th className="py-2 pr-3 font-medium">Kategori</th>
                  <th className="py-2 pr-3 font-medium">Jumlah</th>
                  <th className="py-2 font-medium">Temuan &amp; Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {audit.audit_findings.map((row) => (
                  <tr key={row.code}>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-[#0F766E] whitespace-nowrap">
                      {row.code}
                    </td>
                    <td className="py-2.5 pr-3 font-medium text-[#0F172A]">{row.category}</td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums font-semibold text-[#0F172A]">
                      {row.affected_rows.toLocaleString("id-ID")}
                    </td>
                    <td className="py-2.5 text-[#475569]">
                      <div>{row.description}</div>
                      <div className="text-[11px] text-[#0F766E] mt-0.5">{row.action}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </RevealSection>
      )}

      {/* Tab 2: Kamus 18 Fitur */}
      {activeTab === "kamus" && (
        <RevealSection className="bg-white border border-[#E7E5E0] rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(["ALL", "K1", "K2", "K3"] as const).map((sc) => (
                <button
                  key={sc}
                  onClick={() => setScenarioFilter(sc)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                    scenarioFilter === sc
                      ? "bg-[#0F766E] text-white"
                      : "bg-[#FAF9F6] border border-[#E7E5E0] text-[#475569]"
                  }`}
                >
                  {sc === "ALL"
                    ? "Semua (18)"
                    : sc === "K1"
                    ? "K1 (3 Fitur)"
                    : sc === "K2"
                    ? "K2 (10 Fitur)"
                    : "K3 (18 Fitur)"}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Cari nama fitur atau definisi..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] text-xs focus:outline-none focus:border-[#0F766E]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E7E5E0] text-[#64748B]">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 pr-3">Nama Atribut</th>
                  <th className="py-2 pr-3">Grup</th>
                  <th className="py-2 pr-3">Satuan</th>
                  <th className="py-2 pr-3">Jendela Waktu</th>
                  <th className="py-2">Definisi Klinis</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {filteredFeatures.map((f) => (
                  <tr key={f.name}>
                    <td className="py-2.5 pr-2 font-mono text-[#64748B]">{f.order}</td>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-[#0F172A]">{humanizeFeature(f.name)}</div>
                      <div className="font-mono text-[10px] text-[#64748B]">{f.name}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className="px-2 py-0.5 rounded bg-[#F0FDFA] border border-[#CCFBF1] text-[#0F766E] font-mono text-[11px]">
                        {f.scenario_min}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[#475569]">{f.unit}</td>
                    <td className="py-2.5 pr-3 font-mono text-[#475569]">{f.window}</td>
                    <td className="py-2.5 text-[#475569]">{f.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </RevealSection>
      )}

      {/* Tab 3: EDA Khusus 42 Unit Latih */}
      {activeTab === "eda" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Glukosa per Jam */}
            <div className="bg-white border border-[#E7E5E0] rounded-2xl p-6">
              <h3 className="text-sm font-semibold text-[#0F172A] mb-1">
                Profil Glukosa per Jam (0–23) — 42 Unit Latih
              </h3>
              <p className="text-xs text-[#64748B] mb-4">
                Median, Q25, dan Q75 glukosa darah dibandingkan garis batas hipoglikemia 70 mg/dL.
              </p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={eda.glucose_by_hour}
                    margin={{ top: 10, right: 16, left: 0, bottom: 16 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E0" />
                    <XAxis
                      dataKey="hour"
                      tick={{ fontSize: 11 }}
                      label={{ value: "Jam (0–23)", position: "insideBottom", offset: -8, fontSize: 11 }}
                    />
                    <YAxis tick={{ fontSize: 11 }} unit=" " />
                    <Tooltip />
                    <Legend verticalAlign="bottom" wrapperStyle={{ paddingTop: 12, fontSize: 12 }} />
                    <ReferenceLine
                      y={70}
                      stroke="#DC2626"
                      strokeDasharray="4 4"
                      label={{ value: "70 mg/dL", fill: "#DC2626", fontSize: 11, position: "insideTopRight" }}
                    />
                    <Line type="monotone" dataKey="q75" name="Q75" stroke="#94A3B8" strokeDasharray="3 3" dot={false} />
                    <Line
                      type="monotone"
                      dataKey="median"
                      name="Median BG"
                      stroke="#0F766E"
                      strokeWidth={2.5}
                      dot={{ r: 2.5 }}
                    />
                    <Line type="monotone" dataKey="q25" name="Q25" stroke="#0369A1" strokeDasharray="3 3" dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Glukosa per Jenis Pengukuran */}
            <div className="bg-white border border-[#E7E5E0] rounded-2xl p-6">
              <h3 className="text-sm font-semibold text-[#0F172A] mb-1">
                Median Glukosa &amp; Laju Hipoglikemia per Jenis Pengukuran
              </h3>
              <p className="text-xs text-[#64748B] mb-4">
                Perbandingan kadar median glukosa antar kode pengukuran UCI pada 42 unit latih.
              </p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={eda.glucose_by_measurement_type}
                    margin={{ top: 10, right: 16, left: 0, bottom: 28 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E0" />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} angle={-18} textAnchor="end" interval={0} height={54} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <ReferenceLine y={70} stroke="#DC2626" strokeDasharray="4 4" />
                    <Bar dataKey="median" name="Median BG (mg/dL)" fill="#0369A1" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Elektronik vs Kertas */}
            <div className="bg-white border border-[#E7E5E0] rounded-2xl p-6">
              <h3 className="text-sm font-semibold text-[#0F172A] mb-3">
                Rasio Pencatat Elektronik vs Catatan Kertas (42 Unit Latih)
              </h3>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={eda.record_source_breakdown}
                    margin={{ top: 10, right: 16, left: 0, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="n_instances" name="Jumlah Instance" radius={[6, 6, 0, 0]}>
                      {eda.record_source_breakdown.map((entry, idx) => (
                        <Cell key={entry.source} fill={idx === 0 ? "#0F766E" : "#0369A1"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Missingness 24 Jam */}
            <div className="bg-white border border-[#E7E5E0] rounded-2xl p-6">
              <h3 className="text-sm font-semibold text-[#0F172A] mb-3">
                Persentase Data Kosong Jendela 24 Jam (42 Unit Latih)
              </h3>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={eda.missingness_24h.map((m) => ({
                      ...m,
                      label: humanizeFeature(m.feature),
                    }))}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E0" />
                    <XAxis type="number" unit="%" tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="label" width={155} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="missing_pct" name="Data Kosong (%)" fill="#D97706" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
