import React, { useState } from "react";
import {
  Activity,
  ArrowRight,
  BarChart3,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Crown,
  Database,
} from "lucide-react";
import type { ArtifactsPayload, PageKey } from "../types";
import { DisclaimerBanner } from "../components/DisclaimerBanner";
import { InteractiveCard } from "../components/InteractiveCard";
import { AnimatedNumber } from "../components/AnimatedNumber";
import { RevealSection } from "../hooks/useReveal";
import { usePreferences } from "../context/PreferencesContext";
import { humanizeFeature } from "../utils/featureLabels";

interface HomePageProps {
  data: ArtifactsPayload;
  onNavigate: (page: PageKey) => void;
}

const ADA_LEVELS = [
  {
    level: "Level 1 · Peringatan Awal",
    tone: "border-l-[#D97706] bg-[#FFFBEB]/60",
    badge: "bg-[#FEF3C7] text-[#B45309]",
    summary:
      "Batas peringatan dini gula darah rendah. Mulai pantau gejala awal dan konfirmasi kadar gula darah kapiler.",
  },
  {
    level: "Level 2 · Hipoglikemia Signifikan",
    tone: "border-l-[#DC2626] bg-[#FEF2F2]/60",
    badge: "bg-[#FEE2E2] text-[#DC2626]",
    summary:
      "Penurunan gula darah bermakna yang memerlukan penanganan segera sesuai arahan tenaga kesehatan.",
  },
  {
    level: "Level 3 · Hipoglikemia Berat",
    tone: "border-l-[#991B1B] bg-[#FEF2F2]",
    badge: "bg-[#FEE2E2] text-[#991B1B]",
    summary:
      "Kondisi darurat (bingung berat, kejang, sulit menelan, atau tidak sadar) yang membutuhkan bantuan orang lain segera.",
  },
];

export const HomePage: React.FC<HomePageProps> = ({ data, onNavigate }) => {
  const { unit, level1, level2 } = usePreferences();
  const [showTech, setShowTech] = useState(false);
  const { audit, experiments } = data;
  const bestCv = [...experiments.cv_matrix].sort((a, b) => b.cv_pr_auc_mean - a.cv_pr_auc_mean)[0];
  const bestHo =
    experiments.holdout_bootstrap.find(
      (h) => h.scenario === bestCv.scenario && h.role === "best_main"
    ) || experiments.holdout_bootstrap[0];

  const bestAlgoKey = (bestCv.model as "KNN" | "DecisionTree" | "GaussianNB") || "KNN";
  const bestDetail = experiments.algorithm_details?.[bestCv.scenario]?.[bestAlgoKey];
  const top4Factors = (bestDetail?.permutation_importance_oof || []).slice(0, 4);
  const maxImp = Math.max(...top4Factors.map((f) => Math.max(f.importance_mean, 0)), 0.0001);
  const miniCm = bestDetail?.holdout_cm_oof;

  const level2Text = unit === "mmol/L" ? level2.toFixed(1) : String(level2);

  const navCards: Array<{
    key: PageKey;
    title: string;
    desc: string;
    cta: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }> = [
    {
      key: "cek-risiko",
      title: "Cek Risiko",
      desc: "Hitung perkiraan risiko gula darah rendah dari catatan gula & insulin terakhir Anda.",
      cta: "Buka Simulator",
      icon: Activity,
    },
    {
      key: "buku-harian",
      title: "Buku Harian",
      desc: "Catat gula darah harian secara pribadi di perangkat Anda dan cetak laporan dokter.",
      cta: "Buka Buku Harian",
      icon: BookOpen,
    },
    {
      key: "audit-data",
      title: "Data & Audit",
      desc: "Lihat kualitas data pasien UCI AIM-94, pola jam rawan, dan daftar 18 indikator.",
      cta: "Lihat Dataset",
      icon: Database,
    },
    {
      key: "hasil-riset",
      title: "Model Arena",
      desc: "Bandingkan performa KNN, Decision Tree, dan Naive Bayes beserta Confusion Matrix.",
      cta: "Lihat Model Arena",
      icon: BarChart3,
    },
  ];

  return (
    <div className="space-y-10">
      {/* Hero Split 2 Kolom (selaras / referensi) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Kiri: Narasi Jelas Dataset + 3 Algoritma + Model Terpilih */}
        <InteractiveCard className="lg:col-span-6 bg-white border border-[#E7E5E0] rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F0FDFA] border border-[#CCFBF1] text-[#0F766E] text-xs font-medium">
                Dataset UCI Diabetes AIM-94
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] text-xs font-medium">
                Model Utama: {bestCv.model} ({bestCv.scenario})
              </span>
            </div>

            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0F172A] leading-[1.16] tracking-tight">
              Siaga Sebelum <span className="text-[#0F766E]">Gula Darah</span> Turun Terlalu Rendah
            </h1>

            <p className="mt-4 text-[#475569] text-[15px] leading-relaxed">
              GulaSiaga memperkirakan peluang hipoglikemia (gula darah{" "}
              <strong className="text-[#0F172A] font-semibold">
                &lt; {level1} {unit}
              </strong>
              ) pada pengukuran berikutnya. Sistem ini dibangun dari{" "}
              <strong className="text-[#0F172A] font-semibold">
                dataset publik UCI Diabetes AIM-94 ({audit.funnel[2].count} pasien,{" "}
                {audit.target_summary.total_instances.toLocaleString("id-ID")} catatan)
              </strong>{" "}
              dengan membandingkan{" "}
              <strong className="text-[#0F172A] font-semibold">
                3 algoritma klasifikasi (KNN, Decision Tree, Naive Bayes)
              </strong>{" "}
              dan memilih <strong className="text-[#0F766E] font-semibold">{bestCv.model}</strong>{" "}
              sebagai model utama terbaik.
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              onClick={() => onNavigate("cek-risiko")}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0F766E] hover:bg-[#0D5E58] text-white text-sm font-medium transition-colors"
            >
              Cek Risiko Sekarang
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => onNavigate("hasil-riset")}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-[#FAF9F6] hover:bg-[#F5F3EE] border border-[#E7E5E0] text-[#0F172A] text-sm font-medium transition-colors"
            >
              <BarChart3 className="w-4 h-4 text-[#0F766E]" />
              Lihat Model Arena
            </button>
          </div>
        </InteractiveCard>

        {/* Kanan: Kartu Visual Performa Model Juara + Top 4 Faktor Penentu + Mini Confusion Matrix */}
        <InteractiveCard className="lg:col-span-6 bg-white border border-[#E7E5E0] border-l-4 border-l-[#0F766E] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          {/* Baris Atas: Ringkasan Model Juara + Top 4 Faktor Penentu */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Kiri: Ringkasan Model Juara */}
            <div className="bg-[#FAF9F6] border border-[#E7E5E0] rounded-xl p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-semibold text-[#0F766E] inline-flex items-center gap-1">
                  <Crown className="w-3.5 h-3.5 text-[#D97706]" />
                  MODEL JUARA · {bestCv.model}
                </span>
                <button
                  onClick={() => onNavigate("hasil-riset")}
                  className="text-[11px] font-medium text-[#0F766E] hover:underline"
                >
                  Detail →
                </button>
              </div>

              <div>
                <div className="flex items-baseline gap-2">
                  <span className="font-mono tabular-nums text-3xl font-semibold text-[#0F766E]">
                    <AnimatedNumber value={bestHo.recall.point * 100} decimals={0} suffix="%" />
                  </span>
                  <span className="text-xs text-[#475569] font-medium">kasus terdeteksi</span>
                </div>
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  Pada {audit.split_summary.holdout_instances.toLocaleString("id-ID")} data uji (
                  {audit.split_summary.holdout_units} pasien baru)
                </p>
              </div>

              <div className="space-y-2 pt-1">
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span className="text-[#475569]">Recall Uji</span>
                    <span className="font-mono font-semibold text-[#0F172A]">
                      {(bestHo.recall.point * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-1.5 bg-[#E7E5E0] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0F766E] rounded-full"
                      style={{ width: `${Math.min(100, bestHo.recall.point * 100)}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span className="text-[#475569]">PR-AUC Uji</span>
                    <span className="font-mono font-semibold text-[#0369A1]">
                      {bestHo.pr_auc.point.toFixed(3)}
                    </span>
                  </div>
                  <div className="h-1.5 bg-[#E7E5E0] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0369A1] rounded-full"
                      style={{ width: `${Math.min(100, bestHo.pr_auc.point * 100 * 2.5)}%` }}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[#E7E5E0] font-mono text-[#475569]">
                  <span>Ambang: {bestHo.threshold_used.toFixed(2)}</span>
                  <span>Lift {bestHo.lift.point.toFixed(2)}×</span>
                </div>
              </div>
            </div>

            {/* Kanan: Top 4 Faktor Penentu */}
            <div className="bg-[#FAF9F6] border border-[#E7E5E0] rounded-xl p-4 flex flex-col justify-between gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-semibold text-[#0F172A]">
                  TOP 4 FAKTOR PENENTU
                </span>
                <span className="text-[10px] font-mono text-[#64748B]">{bestCv.scenario}</span>
              </div>

              <div className="space-y-2.5">
                {top4Factors.map((f, idx) => {
                  const pctBar = Math.max(12, Math.round((Math.max(f.importance_mean, 0) / maxImp) * 100));
                  return (
                    <div key={f.feature} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex items-center gap-1.5 text-[#0F172A] font-medium truncate">
                          <span className="w-4 h-4 rounded-full bg-[#FEF3C7] text-[#B45309] font-mono text-[10px] font-semibold inline-flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <span className="truncate">{humanizeFeature(f.feature)}</span>
                        </span>
                        <span className="font-mono text-[11px] text-[#0F766E] shrink-0">
                          +{(f.importance_mean * 100).toFixed(2)}%
                        </span>
                      </div>
                      <div className="h-1 bg-[#E7E5E0] rounded-full overflow-hidden">
                        <div className="h-full bg-[#0F766E]/80 rounded-full" style={{ width: `${pctBar}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="text-[10px] text-[#64748B] pt-1 border-t border-[#E7E5E0]">
                Sumber: Permutation Importance ({bestCv.model} · {bestCv.scenario})
              </div>
            </div>
          </div>

          {/* Baris Bawah: Mini Confusion Matrix Holdout */}
          {miniCm && (
            <div className="bg-[#FAF9F6] border border-[#E7E5E0] rounded-xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-semibold text-[#0F172A]">
                  MINI CONFUSION MATRIX UJI ({audit.split_summary.holdout_instances.toLocaleString("id-ID")} DATA)
                </span>
                <span className="px-2 py-0.5 rounded bg-[#F0FDFA] border border-[#CCFBF1] text-[#0F766E] font-mono text-[10px] font-medium">
                  {bestCv.model} ({bestCv.scenario}) · Ambang {miniCm.threshold.toFixed(2)}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg p-2.5">
                  <div className="text-[10px] text-[#059669] font-medium">Terdeteksi (TP)</div>
                  <div className="font-mono tabular-nums text-base font-semibold text-[#0F172A]">
                    <AnimatedNumber value={miniCm.tp} locale="id-ID" />
                  </div>
                </div>
                <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-lg p-2.5">
                  <div className="text-[10px] text-[#B45309] font-medium">Alarm Palsu (FP)</div>
                  <div className="font-mono tabular-nums text-base font-semibold text-[#0F172A]">
                    <AnimatedNumber value={miniCm.fp} locale="id-ID" />
                  </div>
                </div>
                <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-2.5">
                  <div className="text-[10px] text-[#DC2626] font-medium">Terlewat (FN)</div>
                  <div className="font-mono tabular-nums text-base font-semibold text-[#0F172A]">
                    <AnimatedNumber value={miniCm.fn} locale="id-ID" />
                  </div>
                </div>
                <div className="bg-white border border-[#E7E5E0] rounded-lg p-2.5">
                  <div className="text-[10px] text-[#64748B] font-medium">Normal Tepat (TN)</div>
                  <div className="font-mono tabular-nums text-base font-semibold text-[#0F172A]">
                    <AnimatedNumber value={miniCm.tn} locale="id-ID" />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Accordion Detail Teknis untuk Penguji */}
          <div className="border border-[#E7E5E0] rounded-xl overflow-hidden">
            <button
              onClick={() => setShowTech((v) => !v)}
              className="w-full px-3.5 py-2 bg-[#FAF9F6] hover:bg-[#F5F3EE] flex items-center justify-between text-xs font-medium text-[#475569]"
            >
              <span>Detail Teknis Metrik Riset (95% CI Bootstrap)</span>
              {showTech ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {showTech && (
              <div className="p-3 bg-white font-mono text-[11px] text-[#475569] space-y-1">
                <div>
                  Model: {bestCv.model} ({bestCv.scenario}) · PR-AUC CV {bestCv.cv_pr_auc_mean.toFixed(4)}
                </div>
                <div>
                  Holdout PR-AUC: {bestHo.pr_auc.point.toFixed(4)} (95% CI [{bestHo.pr_auc.ci_low.toFixed(3)},{" "}
                  {bestHo.pr_auc.ci_high.toFixed(3)}])
                </div>
                <div>
                  Recall: {bestHo.recall.point.toFixed(4)} · Precision: {bestHo.precision.point.toFixed(4)} · F2:{" "}
                  {bestHo.f2.point.toFixed(4)}
                </div>
              </div>
            )}
          </div>
        </InteractiveCard>
      </section>

      {/* 4 Kartu Navigasi Modul */}
      <RevealSection delayMs={50}>
        <section className="space-y-3">
          <h2 className="font-serif text-2xl font-semibold text-[#0F172A]">Jelajahi Fitur</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {navCards.map((card) => {
              const Icon = card.icon;
              return (
                <InteractiveCard
                  key={card.key}
                  as="button"
                  onClick={() => onNavigate(card.key)}
                  className="text-left bg-white hover:bg-[#FAF9F6] border border-[#E7E5E0] rounded-2xl p-5 flex flex-col justify-between group"
                >
                  <div>
                    <div className="w-9 h-9 rounded-lg bg-[#F0FDFA] border border-[#CCFBF1] text-[#0F766E] flex items-center justify-center mb-3 transition-transform duration-200 group-hover:scale-105">
                      <Icon className="w-4 h-4" strokeWidth={1.75} />
                    </div>
                    <h3 className="font-semibold text-sm text-[#0F172A] mb-1.5">{card.title}</h3>
                    <p className="text-xs text-[#475569] leading-relaxed">{card.desc}</p>
                  </div>
                  <div className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-[#0F766E]">
                    <span>{card.cta}</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                  </div>
                </InteractiveCard>
              );
            })}
          </div>
        </section>
      </RevealSection>

      {/* Edukasi Singkat Level Hipoglikemia ADA 2025 */}
      <RevealSection delayMs={100}>
        <section className="space-y-3">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-[#0F172A]">
              3 Level Hipoglikemia (ADA 2025)
            </h2>
            <p className="text-sm text-[#475569] mt-1">
              GulaSiaga berfokus pada peringatan dini mulai batas{" "}
              <strong className="text-[#0F172A]">
                Level 1 (&lt; {level1} {unit})
              </strong>
              .
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {ADA_LEVELS.map((item, idx) => {
              const dynThr =
                idx === 0
                  ? `< ${level1} ${unit}`
                  : idx === 1
                  ? `< ${level2Text} ${unit}`
                  : "Kondisi Darurat";
              return (
                <InteractiveCard
                  key={item.level}
                  className={`bg-white border border-[#E7E5E0] border-l-4 rounded-xl p-5 ${item.tone}`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                    <span className="font-semibold text-sm text-[#0F172A]">{item.level}</span>
                    <span className={`font-mono text-xs font-medium px-2 py-0.5 rounded ${item.badge}`}>
                      {dynThr}
                    </span>
                  </div>
                  <p className="text-xs text-[#475569] leading-relaxed">{item.summary}</p>
                </InteractiveCard>
              );
            })}
          </div>
        </section>
      </RevealSection>

      <DisclaimerBanner />
    </div>
  );
};
