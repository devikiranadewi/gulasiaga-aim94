import React, { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChevronDown, ChevronUp, Crown } from "lucide-react";
import type { ArtifactsPayload, ScenarioKey } from "../types";
import { InteractiveCard } from "../components/InteractiveCard";
import { AnimatedNumber } from "../components/AnimatedNumber";
import { RevealSection } from "../hooks/useReveal";
import { humanizeFeature } from "../utils/featureLabels";

interface ResearchResultsPageProps {
  data: ArtifactsPayload;
}

type MetricKey = "pr_auc" | "recall" | "precision" | "f2" | "lift";

const METRIC_LABELS: Record<MetricKey, string> = {
  pr_auc: "PR-AUC",
  recall: "Recall",
  precision: "Precision",
  f2: "F2-Score",
  lift: "Lift",
};

type AlgoKey = "KNN" | "DecisionTree" | "GaussianNB";

const ALGO_PLAIN_EXPLAIN: Record<
  AlgoKey,
  {
    shortName: string;
    label: string;
    cardDesc: string;
    tagline: string;
    howItWorks: string;
    strength: string;
    caution: string;
  }
> = {
  KNN: {
    shortName: "KNN",
    label: "KNN (K-Nearest Neighbors)",
    cardDesc:
      "Mencari catatan pasien terdahulu yang paling mirip pola gula darahnya, lalu menghitung proporsi kasus hipoglikemia dari tetangga terdekat.",
    tagline: "Mencari pola catatan masa lalu yang paling mirip dengan kondisi pasien saat ini.",
    howItWorks:
      "Saat menerima data gula darah dan riwayat 24 jam seorang pasien, KNN mencari sejumlah catatan terdahulu (misalnya 41–81 catatan terdekat) yang kondisinya paling mirip. Proporsi kejadian hipoglikemia di antara tetangga terdekat itulah yang menjadi perkiraan skor risiko.",
    strength:
      "Fleksibel menangkap pola non-linear tanpa perlu asumsi bentuk rumus tertentu, dan tampil kuat pada skenario K2.",
    caution:
      "Perlu penyamaan skala fitur dan sensitif terhadap fitur yang jarang terisi bila jumlah fitur makin banyak.",
  },
  DecisionTree: {
    shortName: "Decision Tree",
    label: "Decision Tree (Pohon Keputusan)",
    cardDesc:
      "Menyusun serangkaian aturan batas angka Ya/Tidak seperti bagan alur klinis sehingga setiap keputusan sangat mudah diaudit.",
    tagline: "Menyusun serangkaian pertanyaan Ya/Tidak berurutan seperti bagan alur klinis.",
    howItWorks:
      "Pohon keputusan membagi data secara bertahap lewat aturan batas angka yang mudah dibaca (misalnya: apakah gula darah terakhir <= 88 mg/dL? apakah ada episode hipoglikemia 24 jam terakhir?). Setiap cabang berakhir pada kelompok risiko dengan probabilitas tertentu.",
    strength:
      "Sangat transparan dan mudah diaudit oleh tenaga kesehatan karena setiap keputusan bisa ditelusuri sebagai aturan if-then.",
    caution:
      "Jika pohon terlalu dalam bisa menghafal pola pasien latih, sehingga kedalamannya dibatasi melalui validasi silang.",
  },
  GaussianNB: {
    shortName: "Gaussian Naive Bayes",
    label: "Gaussian Naive Bayes",
    cardDesc:
      "Menghitung peluang hipoglikemia secara cepat berdasarkan sebaran statistik masing-masing indikator klinis.",
    tagline: "Menghitung peluang risiko dengan menggabungkan probabilitas tiap fitur secara cepat.",
    howItWorks:
      "Naive Bayes mempelajari distribusi rata-rata dan sebaran setiap fitur pada kasus hipoglikemia vs normal, lalu mengalikan peluang masing-masing fitur untuk memperkirakan apakah pengukuran berikutnya akan turun di bawah 70 mg/dL.",
    strength:
      "Sangat cepat dilatih dan ringan dijalankan, cocok sebagai pembanding probabilistik sederhana.",
    caution:
      "Mengasumsikan setiap fitur saling bebas, padahal rata-rata, minimum, dan nilai gula terakhir saling berkaitan erat.",
  },
};

const REF_MODEL_DESC: Record<string, string> = {
  LogisticRegression:
    "Model linear probabilistik sebagai pembanding rujukan pada seluruh 18 atribut (K3).",
  RandomForest:
    "Kumpulan banyak pohon keputusan (ensemble) sebagai pembanding rujukan pada seluruh 18 atribut (K3).",
};

export const ResearchResultsPage: React.FC<ResearchResultsPageProps> = ({ data }) => {
  const { experiments, audit } = data;
  const [metric, setMetric] = useState<MetricKey>("pr_auc");
  const [activeTab, setActiveTab] = useState<"matrix" | "e3" | "e5" | "stats">("matrix");
  const [ppScen, setPpScen] = useState<ScenarioKey>("K3");
  const [algoScen, setAlgoScen] = useState<ScenarioKey>("K2");
  const [algoTab, setAlgoTab] = useState<AlgoKey>("KNN");
  const [showTechnical, setShowTechnical] = useState(false);
  const [showRefModels, setShowRefModels] = useState(true);

  const bestCvOverall = useMemo(
    () => [...experiments.cv_matrix].sort((a, b) => b.cv_pr_auc_mean - a.cv_pr_auc_mean)[0],
    [experiments.cv_matrix]
  );

  // Build ranked leaderboard for the 3 primary algorithms (using each algorithm's best scenario)
  const rankedPrimaryAlgos = useMemo(() => {
    const algos: AlgoKey[] = ["KNN", "DecisionTree", "GaussianNB"];
    const items = algos.map((algo) => {
      const bestRow = [...experiments.cv_matrix]
        .filter((r) => r.model === algo)
        .sort((a, b) => b.cv_pr_auc_mean - a.cv_pr_auc_mean)[0];
      const detail = experiments.algorithm_details?.[bestRow.scenario]?.[algo];
      const hoCm = detail?.holdout_cm_oof;
      return {
        algo,
        bestScenario: bestRow.scenario,
        nFeatures: bestRow.n_features,
        cvPrAuc: bestRow.cv_pr_auc_mean,
        holdoutPrAuc: hoCm?.pr_auc ?? bestRow.cv_pr_auc_mean,
        holdoutRecall: hoCm?.recall ?? Number(bestRow.tuned_threshold_oof.recall),
        holdoutF2: hoCm?.f2 ?? Number(bestRow.tuned_threshold_oof.f2),
        threshold: hoCm?.threshold ?? Number(bestRow.tuned_threshold_oof.threshold),
      };
    });
    return items.sort((a, b) => b.cvPrAuc - a.cvPrAuc);
  }, [experiments]);

  const refCards = useMemo(() => {
    return experiments.e5_reference_models.map((ref) => {
      const ho = experiments.holdout_bootstrap.find(
        (h) => h.model === ref.model && h.role !== "best_main"
      );
      return {
        model: ref.model,
        scenario: ref.scenario,
        cvPrAuc: ref.cv_pr_auc,
        holdoutPrAuc: ho?.pr_auc.point ?? ref.cv_pr_auc,
        holdoutRecall: ho?.recall.point ?? Number(ref.tuned_threshold_oof.recall),
        holdoutF2: ho?.f2.point ?? Number(ref.tuned_threshold_oof.f2),
        threshold: ho?.threshold_used ?? Number(ref.tuned_threshold_oof.threshold),
      };
    });
  }, [experiments]);

  const e0Prev = experiments.e0_baselines.find((b) => b.id === "E0_prevalence");

  const chartData = useMemo(() => {
    return (["K1", "K2", "K3"] as ScenarioKey[]).map((scen) => {
      const rowObj: Record<string, any> = {
        scenario: scen === "K1" ? "K1 (3 Fitur)" : scen === "K2" ? "K2 (10 Fitur)" : "K3 (18 Fitur)",
      };
      for (const model of ["KNN", "DecisionTree", "GaussianNB"]) {
        const found = experiments.cv_matrix.find((r) => r.scenario === scen && r.model === model);
        if (found) {
          rowObj[model] =
            metric === "pr_auc" ? found.cv_pr_auc_mean : found.tuned_threshold_oof[metric];
        }
      }
      if (scen === "K3") {
        for (const ref of experiments.e5_reference_models) {
          rowObj[ref.model] =
            metric === "pr_auc" ? ref.cv_pr_auc : ref.tuned_threshold_oof[metric];
        }
      }
      return rowObj;
    });
  }, [experiments, metric]);

  const fried = experiments.statistical_tests.friedman;
  const sigPairs = experiments.statistical_tests.wilcoxon_holm.filter((p) => p.significant_005);
  const ppData = experiments.e3_per_patient_holdout[ppScen];

  return (
    <div className="space-y-6">
      {/* Header Model Arena selaras /model referensi */}
      <div className="bg-white border border-[#E7E5E0] border-l-4 border-l-[#0F766E] rounded-2xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono font-medium text-[#0F766E] tracking-wide mb-1">
            SUPERVISED MACHINE LEARNING · KLASIFIKASI HIPOGLIKEMIA
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#0F172A]">
            Model Arena (3 Algoritma Utama + 2 Pembanding)
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Perbandingan <strong>KNN</strong> vs <strong>Decision Tree</strong> vs{" "}
            <strong>Gaussian Naive Bayes</strong> pada{" "}
            {audit.split_summary.holdout_instances.toLocaleString("id-ID")} data uji terpisah (
            {audit.split_summary.holdout_units} pasien baru) tanpa kebocoran data.
          </p>
        </div>
        <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#F0FDFA] border border-[#CCFBF1] text-[#0F766E] font-mono text-xs font-semibold self-start md:self-center shrink-0">
          <Crown className="w-4 h-4 text-[#D97706]" />
          Juara 1: {bestCvOverall.model} ({bestCvOverall.scenario})
        </span>
      </div>

      {/* Barisan Kartu Peringkat Sejajar (Juara 1, Juara 2, Juara 3) */}
      <section className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {rankedPrimaryAlgos.map((item, idx) => {
            const explain = ALGO_PLAIN_EXPLAIN[item.algo];
            const isChampion = idx === 0;
            const rankLabel =
              idx === 0 ? "CHAMPION · JUARA 1" : idx === 1 ? "RUNNER-UP · JUARA 2" : "JUARA 3";
            return (
              <InteractiveCard
                key={item.algo}
                className={`relative overflow-hidden bg-white border rounded-2xl p-5 flex flex-col justify-between gap-4 ${
                  isChampion
                    ? "border-[#0F766E]/40 border-t-4 border-t-[#0F766E] shadow-sm"
                    : "border-[#E7E5E0]"
                }`}
              >
                {isChampion && (
                  <div className="absolute top-0 right-0 bg-[#0F766E] text-white font-mono text-[10px] font-semibold px-2.5 py-1 rounded-bl-lg">
                    CHAMPION
                  </div>
                )}

                <div>
                  <div className="text-[11px] font-mono font-semibold text-[#0F766E] tracking-wide">
                    {rankLabel}
                  </div>
                  <div className="flex items-baseline justify-between gap-2 mt-1">
                    <h2 className="font-serif text-xl font-semibold text-[#0F172A]">
                      {explain.shortName}
                    </h2>
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#FAF9F6] border border-[#E7E5E0] text-[#475569]">
                      Terbaik: {item.bestScenario} ({item.nFeatures} fitur)
                    </span>
                  </div>
                  <p className="text-xs text-[#475569] leading-relaxed mt-2">{explain.cardDesc}</p>
                </div>

                <div className="pt-3 border-t border-[#F1F5F9] space-y-2.5">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="bg-[#FAF9F6] border border-[#E7E5E0] rounded-xl p-2.5">
                      <div className="text-[10px] text-[#64748B]">PR-AUC Uji</div>
                      <div className="font-mono tabular-nums text-base font-semibold text-[#0F766E] mt-0.5">
                        <AnimatedNumber value={item.holdoutPrAuc} decimals={3} />
                      </div>
                    </div>
                    <div className="bg-[#FAF9F6] border border-[#E7E5E0] rounded-xl p-2.5">
                      <div className="text-[10px] text-[#64748B]">Recall</div>
                      <div className="font-mono tabular-nums text-base font-semibold text-[#0F172A] mt-0.5">
                        <AnimatedNumber value={item.holdoutRecall * 100} decimals={1} suffix="%" />
                      </div>
                    </div>
                    <div className="bg-[#FAF9F6] border border-[#E7E5E0] rounded-xl p-2.5">
                      <div className="text-[10px] text-[#64748B]">F2-Score</div>
                      <div className="font-mono tabular-nums text-base font-semibold text-[#0369A1] mt-0.5">
                        <AnimatedNumber value={item.holdoutF2} decimals={3} />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-[#64748B]">
                    <span>PR-AUC CV: {item.cvPrAuc.toFixed(4)}</span>
                    <button
                      onClick={() => {
                        setAlgoTab(item.algo);
                        setAlgoScen(item.bestScenario);
                      }}
                      className="text-[#0F766E] font-sans font-medium hover:underline"
                    >
                      Inspeksi →
                    </button>
                  </div>
                </div>
              </InteractiveCard>
            );
          })}
        </div>

        {/* 2 Model Pembanding Rujukan (E5: Logistic Regression & Random Forest) */}
        <div className="bg-[#FAF9F6] border border-[#E7E5E0] rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-xs font-semibold text-[#0F172A]">
                2 Model Pembanding Rujukan (Eksperimen E5 · K3)
              </span>
              <span className="text-xs text-[#64748B] ml-2">
                Dipakai untuk memvalidasi apakah 3 algoritma utama sudah kompetitif dibanding model lain.
              </span>
            </div>
            <button
              onClick={() => setShowRefModels((v) => !v)}
              className="text-xs font-medium text-[#0F766E] hover:underline inline-flex items-center gap-1"
            >
              {showRefModels ? "Sembunyikan" : "Tampilkan"}
              {showRefModels ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
          {showRefModels && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {refCards.map((ref) => (
                <InteractiveCard
                  key={ref.model}
                  className="bg-white border border-[#E7E5E0] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-[#0F172A]">
                        {ref.model === "LogisticRegression" ? "Logistic Regression" : "Random Forest"}
                      </span>
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#F0F9FF] border border-[#BAE6FD] text-[#0369A1]">
                        Pembanding · {ref.scenario}
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B]">
                      {REF_MODEL_DESC[ref.model] || "Model pembanding eksternal."}
                    </p>
                  </div>
                  <div className="flex gap-3 font-mono tabular-nums text-xs shrink-0">
                    <div className="text-right">
                      <div className="text-[10px] text-[#64748B]">PR-AUC Uji</div>
                      <div className="font-semibold text-[#0F766E]">{ref.holdoutPrAuc.toFixed(3)}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-[#64748B]">Recall</div>
                      <div className="font-semibold text-[#0F172A]">
                        {(ref.holdoutRecall * 100).toFixed(1)}%
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-[#64748B]">F2-Score</div>
                      <div className="font-semibold text-[#0369A1]">{ref.holdoutF2.toFixed(3)}</div>
                    </div>
                  </div>
                </InteractiveCard>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Blok Inspeksi Detail Algoritma & Confusion Matrix (selaras /model referensi) */}
      {experiments.algorithm_details && (
        <section className="bg-white border border-[#E7E5E0] rounded-2xl p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E7E5E0] pb-4">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#0F172A]">
                Inspeksi Detail Algoritma &amp; Confusion Matrix
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Pilih algoritma dan skenario fitur untuk menyinkronkan Confusion Matrix Holdout (
                {audit.split_summary.holdout_instances.toLocaleString("id-ID")} data uji), Grafik
                Faktor Penentu, dan penjelasan awam.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: "KNN", label: "KNN" },
                    { key: "DecisionTree", label: "Decision Tree" },
                    { key: "GaussianNB", label: "Gaussian Naive Bayes" },
                  ] as Array<{ key: AlgoKey; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setAlgoTab(tab.key)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors ${
                      algoTab === tab.key
                        ? "bg-[#0F766E] text-white shadow-sm"
                        : "bg-[#FAF9F6] border border-[#E7E5E0] text-[#475569] hover:text-[#0F172A]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="h-5 w-px bg-[#E7E5E0] hidden sm:block" />
              <div className="flex gap-1">
                {(["K1", "K2", "K3"] as ScenarioKey[]).map((sc) => (
                  <button
                    key={sc}
                    onClick={() => setAlgoScen(sc)}
                    className={`px-2.5 py-1.5 rounded-lg font-mono text-xs font-semibold transition-colors ${
                      algoScen === sc
                        ? "bg-[#0F172A] text-white"
                        : "bg-[#FAF9F6] border border-[#E7E5E0] text-[#475569]"
                    }`}
                  >
                    {sc}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {(() => {
            const detail = experiments.algorithm_details?.[algoScen]?.[algoTab];
            const explain = ALGO_PLAIN_EXPLAIN[algoTab];
            if (!detail) return null;
            const cmOof = detail.holdout_cm_oof;
            const cm05 = detail.holdout_cm_05;
            const topFeat = detail.permutation_importance_oof.slice(0, 10).map((f) => ({
              ...f,
              label: humanizeFeature(f.feature),
            }));

            return (
              <div className="space-y-6">
                {/* 1. Confusion Matrix Holdout: Ambang OOF vs Ambang 0.50 */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {[
                    {
                      title: `Confusion Matrix — Ambang Siaga (${cmOof.threshold.toFixed(2)})`,
                      badge: "Direkomendasikan (Precision ≥ 0,15)",
                      badgeCls: "bg-[#F0FDFA] text-[#0F766E] border-[#CCFBF1]",
                      cm: cmOof,
                    },
                    {
                      title: "Perbandingan — Ambang Default (0,50)",
                      badge: "Ambang Bawaan",
                      badgeCls: "bg-[#FAF9F6] text-[#475569] border-[#E7E5E0]",
                      cm: cm05,
                    },
                  ].map((box) => (
                    <div
                      key={box.title}
                      className="bg-[#FAF9F6] border border-[#E7E5E0] rounded-xl p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#0F172A]">{box.title}</span>
                        <span className={`font-mono text-[11px] px-2 py-0.5 rounded border ${box.badgeCls}`}>
                          {box.badge}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <InteractiveCard className="bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg p-3">
                          <div className="text-[11px] text-[#059669] font-medium">
                            TP · Hipoglikemia Terdeteksi
                          </div>
                          <div className="font-mono tabular-nums text-xl font-semibold text-[#0F172A] mt-0.5">
                            <AnimatedNumber value={box.cm.tp} locale="id-ID" />
                          </div>
                        </InteractiveCard>
                        <InteractiveCard className="bg-[#FFFBEB] border border-[#FDE68A] rounded-lg p-3">
                          <div className="text-[11px] text-[#B45309] font-medium">
                            FP · Peringatan Palsu
                          </div>
                          <div className="font-mono tabular-nums text-xl font-semibold text-[#0F172A] mt-0.5">
                            <AnimatedNumber value={box.cm.fp} locale="id-ID" />
                          </div>
                        </InteractiveCard>
                        <InteractiveCard className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3">
                          <div className="text-[11px] text-[#DC2626] font-medium">
                            FN · Hipoglikemia Terlewat
                          </div>
                          <div className="font-mono tabular-nums text-xl font-semibold text-[#0F172A] mt-0.5">
                            <AnimatedNumber value={box.cm.fn} locale="id-ID" />
                          </div>
                        </InteractiveCard>
                        <InteractiveCard className="bg-white border border-[#E7E5E0] rounded-lg p-3">
                          <div className="text-[11px] text-[#64748B] font-medium">
                            TN · Normal Tepat
                          </div>
                          <div className="font-mono tabular-nums text-xl font-semibold text-[#0F172A] mt-0.5">
                            <AnimatedNumber value={box.cm.tn} locale="id-ID" />
                          </div>
                        </InteractiveCard>
                      </div>

                      <div className="flex flex-wrap gap-3 font-mono text-[11px] text-[#475569] pt-1">
                        <span>
                          Recall: <strong className="text-[#0F172A]">{box.cm.recall.toFixed(4)}</strong>
                        </span>
                        <span>
                          Precision: <strong className="text-[#0F172A]">{box.cm.precision.toFixed(4)}</strong>
                        </span>
                        <span>
                          F2: <strong className="text-[#0F766E]">{box.cm.f2.toFixed(4)}</strong>
                        </span>
                        <span>
                          Alert: <strong>{(box.cm.alert_rate * 100).toFixed(1)}%</strong>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* 2. Grafik Faktor Penentu + 3. Penjelasan Bahasa Awam */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-7 bg-[#FAF9F6] border border-[#E7E5E0] rounded-xl p-4">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h3 className="text-xs font-semibold text-[#0F172A]">
                        Faktor Penentu Paling Berpengaruh ({explain.shortName} · {algoScen})
                      </h3>
                      <span className="font-mono text-[11px] text-[#64748B]">Permutation Importance</span>
                    </div>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={topFeat}
                          layout="vertical"
                          margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E0" />
                          <XAxis type="number" tick={{ fontSize: 11 }} />
                          <YAxis type="category" dataKey="label" width={155} tick={{ fontSize: 11 }} />
                          <Tooltip formatter={(v: any) => Number(v).toFixed(5)} />
                          <Bar
                            dataKey="importance_mean"
                            name="Pengaruh pada PR-AUC"
                            fill="#0F766E"
                            radius={[0, 4, 4, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="lg:col-span-5 bg-white border border-[#E7E5E0] border-l-4 border-l-[#0369A1] rounded-xl p-5 space-y-3">
                    <div>
                      <div className="text-xs font-mono text-[#0369A1]">Penjelasan Bahasa Awam</div>
                      <h3 className="text-base font-semibold text-[#0F172A] mt-0.5">{explain.label}</h3>
                      <p className="text-xs text-[#0F766E] font-medium mt-1">{explain.tagline}</p>
                    </div>
                    <p className="text-xs text-[#475569] leading-relaxed">{explain.howItWorks}</p>
                    <div className="space-y-1.5 text-xs pt-2 border-t border-[#F1F5F9]">
                      <div>
                        <strong className="text-[#059669]">Kelebihan:</strong>{" "}
                        <span className="text-[#475569]">{explain.strength}</span>
                      </div>
                      <div>
                        <strong className="text-[#B45309]">Keterbatasan:</strong>{" "}
                        <span className="text-[#475569]">{explain.caution}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </section>
      )}

      {/* Grafik Perbandingan 9 Kombinasi vs Baseline & Pembanding */}
      <RevealSection delayMs={40}>
        <section className="bg-white border border-[#E7E5E0] rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Perbandingan 9 Kombinasi Skenario &amp; Pembanding ({METRIC_LABELS[metric]})
              </h2>
              <p className="text-xs text-[#64748B]">
                Rata-rata 15 fold validasi silang pada 42 unit pasien latih (ambang Precision ≥ 0,15).
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(METRIC_LABELS) as MetricKey[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setMetric(m)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                    metric === m
                      ? "bg-[#0F766E] text-white"
                      : "bg-[#FAF9F6] border border-[#E7E5E0] text-[#475569]"
                  }`}
                >
                  {METRIC_LABELS[m]}
                </button>
              ))}
            </div>
          </div>

          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 12, right: 20, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E0" />
                <XAxis dataKey="scenario" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend verticalAlign="bottom" wrapperStyle={{ paddingTop: 14, fontSize: 12 }} />
                {metric === "pr_auc" && e0Prev && (
                  <ReferenceLine
                    y={e0Prev.cv_pr_auc}
                    stroke="#DC2626"
                    strokeDasharray="4 4"
                    label={{
                      value: `Prevalensi Dasar (${e0Prev.cv_pr_auc.toFixed(3)})`,
                      fill: "#DC2626",
                      fontSize: 11,
                      position: "insideTopRight",
                    }}
                  />
                )}
                <Bar dataKey="KNN" fill="#0369A1" radius={[4, 4, 0, 0]} />
                <Bar dataKey="DecisionTree" fill="#0F766E" radius={[4, 4, 0, 0]} />
                <Bar dataKey="GaussianNB" fill="#64748B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="LogisticRegression" name="Logistic Regression" fill="#7C3AED" radius={[4, 4, 0, 0]} />
                <Bar dataKey="RandomForest" name="Random Forest" fill="#D97706" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </RevealSection>

      {/* Accordion Detail Teknis & Metodologi Riset (E0-E5, Holdout 10 Unit, Imputasi & Uji Friedman) */}
      <RevealSection delayMs={60}>
        <section className="bg-white border border-[#E7E5E0] rounded-2xl overflow-hidden">
          <button
            onClick={() => setShowTechnical((v) => !v)}
            aria-expanded={showTechnical}
            className="w-full px-6 py-4 bg-[#FAF9F6] hover:bg-[#F5F3EE] flex items-center justify-between gap-3 text-left transition-colors"
          >
            <div>
              <div className="text-sm font-semibold text-[#0F172A]">
                Detail Teknis &amp; Metodologi Riset (Eksperimen E0–E5, Uji Statistik &amp; Holdout)
              </div>
              <div className="text-xs text-[#64748B] mt-0.5">
                Klik untuk membuka tabel lengkap E0, 9 kombinasi CV (grid 16/48/9), variasi 10 pasien
                holdout (95% CI), sensitivitas imputasi E5, serta uji Friedman (χ² ={" "}
                {fried.statistic.toFixed(2).replace(".", ",")}) &amp; Wilcoxon-Holm.
              </div>
            </div>
            {showTechnical ? (
              <ChevronUp className="w-5 h-5 text-[#0F766E] shrink-0" />
            ) : (
              <ChevronDown className="w-5 h-5 text-[#0F766E] shrink-0" />
            )}
          </button>

          {showTechnical && (
            <div className="p-6 space-y-5 border-t border-[#E7E5E0]">
              {/* Tabs Detail E0-E5 */}
              <div className="flex flex-wrap gap-2 border-b border-[#E7E5E0] pb-2">
                {[
                  { id: "matrix", label: "Tabel E0 & 9 Kombinasi CV" },
                  { id: "e3", label: "Variasi Antar-Pasien Holdout (E3)" },
                  { id: "e5", label: "E5 Imputasi & Elektronik vs Kertas" },
                  { id: "stats", label: "Uji Friedman & Wilcoxon-Holm" },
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

              {/* Tab 1: E0 + CV Matrix */}
              {activeTab === "matrix" && (
                <div className="space-y-6">
                  <div className="bg-white border border-[#E7E5E0] rounded-2xl p-6 overflow-x-auto">
                    <h3 className="text-sm font-semibold text-[#0F172A] mb-3">
                      Baseline Trivial (E0 — All-Negative, All-Positive &amp; Prevalensi)
                    </h3>
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#E7E5E0] text-[#64748B]">
                          <th className="py-2 pr-3">Baseline</th>
                          <th className="py-2 pr-3">PR-AUC CV</th>
                          <th className="py-2 pr-3">PR-AUC Holdout</th>
                          <th className="py-2 pr-3">Recall (HO)</th>
                          <th className="py-2 pr-3">Precision (HO)</th>
                          <th className="py-2 pr-3">F2 (HO)</th>
                          <th className="py-2">Lift (HO)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9] font-mono tabular-nums">
                        {experiments.e0_baselines.map((b) => (
                          <tr key={b.id}>
                            <td className="py-2.5 pr-3 font-sans font-medium text-[#0F172A]">{b.name}</td>
                            <td className="py-2.5 pr-3">{b.cv_pr_auc.toFixed(4)}</td>
                            <td className="py-2.5 pr-3">{b.holdout_pr_auc.toFixed(4)}</td>
                            <td className="py-2.5 pr-3">{b.recall.toFixed(4)}</td>
                            <td className="py-2.5 pr-3">{b.precision.toFixed(4)}</td>
                            <td className="py-2.5 pr-3">{b.f2.toFixed(4)}</td>
                            <td className="py-2.5">{b.lift.toFixed(2)}×</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="bg-white border border-[#E7E5E0] rounded-2xl p-6 overflow-x-auto">
                    <h3 className="text-sm font-semibold text-[#0F172A] mb-3">
                      Matriks 9 Kombinasi Utama (E1–E2) &amp; Model Rujukan (E5)
                    </h3>
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#E7E5E0] text-[#64748B]">
                          <th className="py-2 pr-3">Skenario</th>
                          <th className="py-2 pr-3">Model</th>
                          <th className="py-2 pr-3">Grid</th>
                          <th className="py-2 pr-3">PR-AUC CV</th>
                          <th className="py-2 pr-3">Ambang</th>
                          <th className="py-2 pr-3">Recall</th>
                          <th className="py-2 pr-3">Precision</th>
                          <th className="py-2 pr-3">F2</th>
                          <th className="py-2">Lift</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9] font-mono tabular-nums">
                        {experiments.cv_matrix.map((r) => (
                          <tr key={`${r.scenario}-${r.model}`}>
                            <td className="py-2.5 pr-3 font-semibold text-[#0F766E]">{r.scenario}</td>
                            <td className="py-2.5 pr-3 font-sans font-medium text-[#0F172A]">{r.model}</td>
                            <td className="py-2.5 pr-3">{r.grid_size}</td>
                            <td className="py-2.5 pr-3 font-semibold">{r.cv_pr_auc_mean.toFixed(4)}</td>
                            <td className="py-2.5 pr-3">{Number(r.tuned_threshold_oof.threshold).toFixed(2)}</td>
                            <td className="py-2.5 pr-3">{Number(r.tuned_threshold_oof.recall).toFixed(4)}</td>
                            <td className="py-2.5 pr-3">{Number(r.tuned_threshold_oof.precision).toFixed(4)}</td>
                            <td className="py-2.5 pr-3">{Number(r.tuned_threshold_oof.f2).toFixed(4)}</td>
                            <td className="py-2.5">{Number(r.tuned_threshold_oof.lift).toFixed(2)}×</td>
                          </tr>
                        ))}
                        {experiments.e5_reference_models.map((r) => (
                          <tr key={`ref-${r.model}`} className="bg-[#FAF9F6]">
                            <td className="py-2.5 pr-3 font-semibold text-[#0369A1]">K3 (E5)</td>
                            <td className="py-2.5 pr-3 font-sans font-medium text-[#0F172A]">{r.model}</td>
                            <td className="py-2.5 pr-3">—</td>
                            <td className="py-2.5 pr-3 font-semibold">{r.cv_pr_auc.toFixed(4)}</td>
                            <td className="py-2.5 pr-3">{Number(r.tuned_threshold_oof.threshold).toFixed(2)}</td>
                            <td className="py-2.5 pr-3">{Number(r.tuned_threshold_oof.recall).toFixed(4)}</td>
                            <td className="py-2.5 pr-3">{Number(r.tuned_threshold_oof.precision).toFixed(4)}</td>
                            <td className="py-2.5 pr-3">{Number(r.tuned_threshold_oof.f2).toFixed(4)}</td>
                            <td className="py-2.5">{Number(r.tuned_threshold_oof.lift).toFixed(2)}×</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Tab 2: E3 Cluster Bootstrap + Per-Patient Variation */}
              {activeTab === "e3" && (
                <div className="space-y-6">
                  <div className="bg-white border border-[#E7E5E0] rounded-2xl p-6 overflow-x-auto">
                    <h3 className="text-sm font-semibold text-[#0F172A] mb-3">
                      Evaluasi Holdout 10 Unit Terkunci — 95% CI Cluster Bootstrap 1.000× per Unit Pasien
                    </h3>
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#E7E5E0] text-[#64748B]">
                          <th className="py-2 pr-3">Peran</th>
                          <th className="py-2 pr-3">Model (Skenario)</th>
                          <th className="py-2 pr-3">Ambang</th>
                          <th className="py-2 pr-3">PR-AUC [95% CI]</th>
                          <th className="py-2 pr-3">Recall [95% CI]</th>
                          <th className="py-2 pr-3">Precision [95% CI]</th>
                          <th className="py-2 pr-3">F2</th>
                          <th className="py-2">Lift</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9] font-mono tabular-nums">
                        {experiments.holdout_bootstrap.map((h) => (
                          <tr key={`${h.role}-${h.scenario}-${h.model}`}>
                            <td className="py-2.5 pr-3 font-sans">
                              {h.role === "best_main" ? "Utama" : "Rujukan E5"}
                            </td>
                            <td className="py-2.5 pr-3 font-sans font-medium text-[#0F172A]">
                              {h.model} ({h.scenario})
                            </td>
                            <td className="py-2.5 pr-3">{h.threshold_used.toFixed(2)}</td>
                            <td className="py-2.5 pr-3 font-semibold text-[#0F766E]">
                              {h.pr_auc.point.toFixed(3)} [{h.pr_auc.ci_low.toFixed(3)}, {h.pr_auc.ci_high.toFixed(3)}]
                            </td>
                            <td className="py-2.5 pr-3">
                              {h.recall.point.toFixed(3)} [{h.recall.ci_low.toFixed(3)}, {h.recall.ci_high.toFixed(3)}]
                            </td>
                            <td className="py-2.5 pr-3">
                              {h.precision.point.toFixed(3)} [{h.precision.ci_low.toFixed(3)},{" "}
                              {h.precision.ci_high.toFixed(3)}]
                            </td>
                            <td className="py-2.5 pr-3">{h.f2.point.toFixed(3)}</td>
                            <td className="py-2.5">{h.lift.point.toFixed(2)}×</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="bg-white border border-[#E7E5E0] rounded-2xl p-6 space-y-4 overflow-x-auto">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-[#0F172A]">
                          Variasi Performa Antar-Pasien Holdout (10 Unit)
                        </h3>
                        {ppData && (
                          <p className="text-xs text-[#64748B] font-mono mt-0.5">
                            Median PR-AUC {ppData.summary.pr_auc_median.toFixed(4)} · IQR [
                            {ppData.summary.pr_auc_iqr[0].toFixed(3)}, {ppData.summary.pr_auc_iqr[1].toFixed(3)}] ·
                            Min {ppData.summary.pr_auc_min.toFixed(3)} · Max {ppData.summary.pr_auc_max.toFixed(3)}
                          </p>
                        )}
                      </div>
                      <div className="flex gap-1.5">
                        {(["K1", "K2", "K3"] as ScenarioKey[]).map((sc) => (
                          <button
                            key={sc}
                            onClick={() => setPpScen(sc)}
                            className={`px-3 py-1 rounded-lg text-xs font-medium ${
                              ppScen === sc
                                ? "bg-[#0F766E] text-white"
                                : "bg-[#FAF9F6] border border-[#E7E5E0] text-[#475569]"
                            }`}
                          >
                            {sc}
                          </button>
                        ))}
                      </div>
                    </div>

                    {ppData && (
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[#E7E5E0] text-[#64748B]">
                            <th className="py-2 pr-3">Unit</th>
                            <th className="py-2 pr-3">Sumber</th>
                            <th className="py-2 pr-3">Instance</th>
                            <th className="py-2 pr-3">Positif</th>
                            <th className="py-2 pr-3">Prevalensi</th>
                            <th className="py-2 pr-3">PR-AUC</th>
                            <th className="py-2 pr-3">Recall</th>
                            <th className="py-2 pr-3">Precision</th>
                            <th className="py-2">F2</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F1F5F9] font-mono tabular-nums">
                          {ppData.per_unit.map((u) => (
                            <tr key={u.unit_id}>
                              <td className="py-2 pr-3 font-semibold text-[#0F172A]">{u.unit_id}</td>
                              <td className="py-2 pr-3 font-sans text-[#475569]">{u.record_source}</td>
                              <td className="py-2 pr-3">{u.n_instances}</td>
                              <td className="py-2 pr-3">{u.n_positive}</td>
                              <td className="py-2 pr-3">{(u.prevalence * 100).toFixed(1)}%</td>
                              <td className="py-2 pr-3 font-semibold text-[#0F766E]">{u.pr_auc.toFixed(4)}</td>
                              <td className="py-2 pr-3">{u.recall.toFixed(4)}</td>
                              <td className="py-2 pr-3">{u.precision.toFixed(4)}</td>
                              <td className="py-2">{u.f2.toFixed(4)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}

              {/* Tab 3: E5 Imputasi & Elektronik vs Kertas */}
              {activeTab === "e5" && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-white border border-[#E7E5E0] rounded-2xl p-6 overflow-x-auto">
                    <h3 className="text-sm font-semibold text-[#0F172A] mb-3">
                      Sensitivitas Metode Imputasi (K2 &amp; K3 — CV 15 Folds)
                    </h3>
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#E7E5E0] text-[#64748B]">
                          <th className="py-2 pr-2">Sken.</th>
                          <th className="py-2 pr-3">Imputer</th>
                          <th className="py-2 pr-3">PR-AUC CV</th>
                          <th className="py-2 pr-3">Recall</th>
                          <th className="py-2 pr-3">Prec</th>
                          <th className="py-2">F2</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9] font-mono tabular-nums">
                        {experiments.e5_imputation_comparison.map((row) => (
                          <tr key={`${row.scenario}-${row.imputer}`}>
                            <td className="py-2.5 pr-2 font-semibold text-[#0F766E]">{row.scenario}</td>
                            <td className="py-2.5 pr-3 font-sans font-medium text-[#0F172A]">{row.label}</td>
                            <td className="py-2.5 pr-3 font-semibold">{row.cv_pr_auc_mean.toFixed(4)}</td>
                            <td className="py-2.5 pr-3">{row.recall.toFixed(4)}</td>
                            <td className="py-2.5 pr-3">{row.precision.toFixed(4)}</td>
                            <td className="py-2.5">{row.f2.toFixed(4)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="bg-white border border-[#E7E5E0] rounded-2xl p-6 overflow-x-auto">
                    <h3 className="text-sm font-semibold text-[#0F172A] mb-3">
                      Evaluasi Subgrup Pencatat Elektronik vs Catatan Kertas (Holdout)
                    </h3>
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#E7E5E0] text-[#64748B]">
                          <th className="py-2 pr-2">Sken.</th>
                          <th className="py-2 pr-3">Sumber</th>
                          <th className="py-2 pr-2">Unit</th>
                          <th className="py-2 pr-3">PR-AUC</th>
                          <th className="py-2 pr-3">Recall</th>
                          <th className="py-2">Prec</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9] font-mono tabular-nums">
                        {experiments.e5_record_source_eval.map((row) => (
                          <tr key={`${row.scenario}-${row.record_source}`}>
                            <td className="py-2.5 pr-2 font-semibold text-[#0F766E]">{row.scenario}</td>
                            <td className="py-2.5 pr-3 font-sans font-medium text-[#0F172A]">{row.label}</td>
                            <td className="py-2.5 pr-2">{row.n_units}</td>
                            <td className="py-2.5 pr-3 font-semibold text-[#0369A1]">{row.pr_auc.toFixed(4)}</td>
                            <td className="py-2.5 pr-3">{row.recall.toFixed(4)}</td>
                            <td className="py-2.5">{row.precision.toFixed(4)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Tab 4: Friedman & Wilcoxon-Holm */}
              {activeTab === "stats" && (
                <div className="space-y-4">
                  <div className="bg-white border border-[#E7E5E0] border-l-4 border-l-[#0F766E] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-[#0F172A]">
                        Ringkasan Uji Non-Parametrik Friedman (15 Fold Unik × 9 Model)
                      </div>
                      <p className="text-xs text-[#475569] mt-1">
                        Menguji apakah terdapat perbedaan signifikan secara statistik pada skor PR-AUC
                        antar 9 kombinasi model, dilanjutkan post-hoc Wilcoxon berpasangan koreksi Holm.
                      </p>
                    </div>
                    <div className="flex gap-4 font-mono text-sm">
                      <div className="bg-[#FAF9F6] border border-[#E7E5E0] rounded-xl px-4 py-2">
                        <div className="text-[11px] text-[#64748B]">χ² Friedman</div>
                        <div className="font-semibold text-[#0F766E]">{fried.statistic.toFixed(2)}</div>
                      </div>
                      <div className="bg-[#FAF9F6] border border-[#E7E5E0] rounded-xl px-4 py-2">
                        <div className="text-[11px] text-[#64748B]">p-value</div>
                        <div className="font-semibold text-[#0F172A]">{fried.p_value.toFixed(6)}</div>
                      </div>
                      <div className="bg-[#FAF9F6] border border-[#E7E5E0] rounded-xl px-4 py-2">
                        <div className="text-[11px] text-[#64748B]">Pasangan Sig.</div>
                        <div className="font-semibold text-[#0369A1]">
                          {sigPairs.length} / {experiments.statistical_tests.wilcoxon_holm.length}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-[#E7E5E0] rounded-2xl p-6 overflow-x-auto max-h-96 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#E7E5E0] text-[#64748B]">
                          <th className="py-2 pr-3">Model A</th>
                          <th className="py-2 pr-3">Model B</th>
                          <th className="py-2 pr-3">Selisih Rerata</th>
                          <th className="py-2 pr-3">p-raw</th>
                          <th className="py-2 pr-3">p-Holm</th>
                          <th className="py-2">Signifikan (α=0,05)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9] font-mono tabular-nums">
                        {experiments.statistical_tests.wilcoxon_holm.map((r, i) => (
                          <tr key={i}>
                            <td className="py-2 pr-3 font-sans font-medium text-[#0F172A]">{r.model_a}</td>
                            <td className="py-2 pr-3 font-sans text-[#475569]">{r.model_b}</td>
                            <td className="py-2 pr-3">
                              {r.mean_diff >= 0 ? "+" : ""}
                              {r.mean_diff.toFixed(4)}
                            </td>
                            <td className="py-2 pr-3">{r.p_raw.toFixed(5)}</td>
                            <td className="py-2 pr-3">{r.p_holm.toFixed(5)}</td>
                            <td className="py-2">
                              <span
                                className={`px-2 py-0.5 rounded font-sans text-[11px] ${
                                  r.significant_005
                                    ? "bg-[#ECFDF5] text-[#059669] font-medium"
                                    : "bg-[#F8FAFC] text-[#64748B]"
                                }`}
                              >
                                {r.significant_005 ? "Ya" : "Tidak"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </RevealSection>
    </div>
  );
};
