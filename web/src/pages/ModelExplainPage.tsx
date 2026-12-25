import React, { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { ArtifactsPayload, ScenarioKey } from "../types";
import { InteractiveCard } from "../components/InteractiveCard";
import { AnimatedNumber } from "../components/AnimatedNumber";
import { RevealSection } from "../hooks/useReveal";
import { humanizeFeature } from "../utils/featureLabels";

interface ModelExplainPageProps {
  data: ArtifactsPayload;
}

export const ModelExplainPage: React.FC<ModelExplainPageProps> = ({ data }) => {
  const { experiments, dt_rules } = data;
  const [scenario, setScenario] = useState<ScenarioKey>("K3");
  const [showTechDetails, setShowTechDetails] = useState(false);
  const scenData = experiments.e4_interpretability.by_scenario[scenario];

  const [thresholds, setThresholds] = useState<Record<ScenarioKey, number>>({
    K1: Number(experiments.e4_interpretability.by_scenario.K1.optimal_cv_threshold.toFixed(2)),
    K2: Number(experiments.e4_interpretability.by_scenario.K2.optimal_cv_threshold.toFixed(2)),
    K3: Number(experiments.e4_interpretability.by_scenario.K3.optimal_cv_threshold.toFixed(2)),
  });

  const activeThr = thresholds[scenario];
  const optThr = Number(scenData.optimal_cv_threshold.toFixed(2));

  const setActiveThr = (val: number) => {
    setThresholds((prev) => ({ ...prev, [scenario]: Number(val.toFixed(2)) }));
  };

  const activeRow = useMemo(() => {
    const sweep = scenData.threshold_sweep;
    let best = sweep[0];
    let bestDiff = Math.abs(sweep[0].threshold - activeThr);
    for (const row of sweep) {
      const diff = Math.abs(row.threshold - activeThr);
      if (diff < bestDiff) {
        best = row;
        bestDiff = diff;
      }
    }
    return best;
  }, [scenData.threshold_sweep, activeThr]);

  const topPerm = useMemo(
    () =>
      scenData.permutation_importance.slice(0, 10).map((f) => ({
        ...f,
        label: humanizeFeature(f.feature),
      })),
    [scenData.permutation_importance]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#E7E5E0] border-l-4 border-l-[#0F766E] rounded-2xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#0F172A]">
            Cara Kerja Model &amp; Simulasi Ambang
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Geser batas kepekaan peringatan (0,01–0,99) untuk melihat keseimbangan antara berapa
            banyak kasus hipoglikemia yang terdeteksi (Recall) dan ketepatan peringatan (Precision).
          </p>
        </div>
        <div className="flex gap-1.5 shrink-0">
          {(["K1", "K2", "K3"] as ScenarioKey[]).map((sc) => (
            <button
              key={sc}
              onClick={() => setScenario(sc)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                scenario === sc
                  ? "bg-[#0F766E] text-white"
                  : "bg-[#FAF9F6] border border-[#E7E5E0] text-[#475569]"
              }`}
            >
              {sc === "K1" ? "Cepat (K1)" : sc === "K2" ? "Riwayat (K2)" : "Lengkap (K3)"}
            </button>
          ))}
        </div>
      </div>

      {/* Section 1: Slider + Kurva Trade-off */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Slider & Synced Table */}
        <InteractiveCard className="lg:col-span-5 bg-white border border-[#E7E5E0] rounded-2xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">Simulasi Ambang Keputusan</h2>
            <div className="flex flex-wrap items-center gap-2 mt-1.5">
              <span className="px-2.5 py-0.5 rounded-md bg-[#F0FDFA] border border-[#CCFBF1] text-[#0F766E] font-mono text-xs font-medium">
                {scenData.best_model_name} · {scenario}
              </span>
              <span className="px-2.5 py-0.5 rounded-md bg-[#F0F9FF] border border-[#BAE6FD] text-[#0369A1] font-mono text-xs">
                Latih {scenData.train_time_sec.toFixed(3)} dtk · Pred {scenData.predict_time_ms.toFixed(1)} ms
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => setActiveThr(0.5)}
              className={`h-10 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                Math.abs(activeThr - 0.5) < 0.005
                  ? "bg-[#0F172A] text-white border-[#0F172A]"
                  : "bg-[#FAF9F6] text-[#0F172A] border-[#E7E5E0] hover:bg-[#F5F3EE]"
              }`}
            >
              Default (0.50)
            </button>
            <button
              onClick={() => setActiveThr(optThr)}
              className={`h-10 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                Math.abs(activeThr - optThr) < 0.005
                  ? "bg-[#0F766E] text-white"
                  : "bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1] hover:bg-[#CCFBF1]"
              }`}
            >
              CV Optimal ({optThr.toFixed(2)})
            </button>
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-[#475569]">Ambang Probabilitas Aktif</span>
              <span className="font-mono font-semibold text-[#0F766E]">
                <AnimatedNumber value={activeRow.threshold} decimals={2} duration={220} />
              </span>
            </div>
            <input
              type="range"
              min={0.01}
              max={0.99}
              step={0.01}
              value={activeThr}
              onChange={(e) => setActiveThr(parseFloat(e.target.value))}
              className="w-full"
            />
            <div className="flex justify-between font-mono text-[11px] text-[#64748B]">
              <span>0.01</span>
              <span>0.50</span>
              <span>0.99</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E7E5E0] text-[#64748B]">
                  <th className="py-2 pr-2">Metrik</th>
                  <th className="py-2 pr-2 text-right">Default (0.50)</th>
                  <th className="py-2 text-right text-[#0F766E]">
                    Aktif ({activeRow.threshold.toFixed(2)})
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] font-mono tabular-nums">
                <tr>
                  <td className="py-2 pr-2 font-sans text-[#0F172A]">Ambang</td>
                  <td className="py-2 pr-2 text-right">0.50</td>
                  <td className="py-2 text-right font-semibold text-[#0F766E]">{activeRow.threshold.toFixed(2)}</td>
                </tr>
                <tr>
                  <td className="py-2 pr-2 font-sans text-[#0F172A]">Recall</td>
                  <td className="py-2 pr-2 text-right">{scenData.default_metrics.recall.toFixed(4)}</td>
                  <td className="py-2 text-right font-semibold">{activeRow.recall.toFixed(4)}</td>
                </tr>
                <tr>
                  <td className="py-2 pr-2 font-sans text-[#0F172A]">Precision</td>
                  <td className="py-2 pr-2 text-right">{scenData.default_metrics.precision.toFixed(4)}</td>
                  <td className="py-2 text-right font-semibold">{activeRow.precision.toFixed(4)}</td>
                </tr>
                <tr>
                  <td className="py-2 pr-2 font-sans text-[#0F172A]">F2-Score</td>
                  <td className="py-2 pr-2 text-right">{scenData.default_metrics.f2.toFixed(4)}</td>
                  <td className="py-2 text-right font-semibold">{activeRow.f2.toFixed(4)}</td>
                </tr>
                <tr>
                  <td className="py-2 pr-2 font-sans text-[#0F172A]">Lift</td>
                  <td className="py-2 pr-2 text-right">{scenData.default_metrics.lift.toFixed(2)}×</td>
                  <td className="py-2 text-right font-semibold">{activeRow.lift.toFixed(2)}×</td>
                </tr>
                <tr>
                  <td className="py-2 pr-2 font-sans text-[#0F172A]">Alert Rate</td>
                  <td className="py-2 pr-2 text-right">{(scenData.default_metrics.alert_rate * 100).toFixed(1)}%</td>
                  <td className="py-2 text-right font-semibold">{(activeRow.alert_rate * 100).toFixed(1)}%</td>
                </tr>
              </tbody>
            </table>
          </div>
        </InteractiveCard>

        {/* Right: Kurva Precision, Recall & F2 (0..1) */}
        <InteractiveCard className="lg:col-span-7 bg-white border border-[#E7E5E0] rounded-2xl p-6">
          <h2 className="text-base font-semibold text-[#0F172A] mb-1">
            Kurva Precision, Recall &amp; F2 ({scenario})
          </h2>
          <p className="text-xs text-[#64748B] mb-4">
            Dievaluasi pada 99 titik ambang tetap (0,01–0,99) dari probabilitas out-of-fold 42 unit latih.
          </p>
          <div className="h-[360px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={scenData.threshold_sweep} margin={{ top: 14, right: 20, left: 0, bottom: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E0" />
                <XAxis
                  dataKey="threshold"
                  type="number"
                  domain={[0, 1]}
                  ticks={[0, 0.25, 0.5, 0.75, 1]}
                  tick={{ fontSize: 11 }}
                  label={{ value: "Ambang Probabilitas", position: "insideBottom", offset: -12, fontSize: 11 }}
                />
                <YAxis domain={[0, 1.05]} ticks={[0, 0.25, 0.5, 0.75, 1]} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: any) => Number(v).toFixed(4)} labelFormatter={(l) => `Ambang ${Number(l).toFixed(2)}`} />
                <Legend verticalAlign="bottom" wrapperStyle={{ paddingTop: 18, fontSize: 12 }} />
                <ReferenceLine y={0.15} stroke="#DC2626" strokeDasharray="4 4" label={{ value: "Min Prec 0.15", fill: "#DC2626", fontSize: 10, position: "insideTopRight" }} />
                <ReferenceLine x={0.5} stroke="#64748B" strokeDasharray="4 4" label={{ value: "0.50", fill: "#64748B", fontSize: 10, position: "top" }} />
                <ReferenceLine x={activeRow.threshold} stroke="#0F172A" strokeWidth={2} strokeDasharray="3 3" label={{ value: `Aktif ${activeRow.threshold.toFixed(2)}`, fill: "#0F172A", fontSize: 10, position: "top" }} />
                <Line type="monotone" dataKey="recall" name="Recall" stroke="#0F766E" strokeWidth={2.5} dot={false} />
                <Line type="monotone" dataKey="precision" name="Precision" stroke="#0369A1" strokeWidth={2.5} dot={false} />
                <Line type="monotone" dataKey="f2" name="F2-Score" stroke="#D97706" strokeWidth={2} strokeDasharray="4 3" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </InteractiveCard>
      </div>

      {/* Section 2: Faktor Paling Berpengaruh (Human Labels) */}
      <RevealSection delayMs={50}>
      <div className="bg-white border border-[#E7E5E0] rounded-2xl p-6">
        <div className="flex items-center justify-between gap-2 mb-1">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Faktor Paling Berpengaruh ({scenario})
          </h2>
          <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#FAF9F6] border border-[#E7E5E0] text-[#475569]">
            Permutation Importance (Validasi)
          </span>
        </div>
        <p className="text-xs text-[#64748B] mb-4">
          Semakin panjang batang, semakin besar peran indikator tersebut dalam membedakan risiko
          hipoglikemia.
        </p>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={topPerm} layout="vertical" margin={{ top: 4, right: 20, left: 10, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E0" />
              <XAxis type="number" tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="label" width={160} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: any) => Number(v).toFixed(5)} />
              <Bar dataKey="importance_mean" name="Pengaruh pada PR-AUC" fill="#0F766E" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      </RevealSection>

      {/* Section 3: Accordion Detail Teknis (Aturan Pohon & Waktu Komputasi) */}
      <RevealSection delayMs={100}>
      <section className="bg-white border border-[#E7E5E0] rounded-2xl overflow-hidden">
        <button
          onClick={() => setShowTechDetails((v) => !v)}
          aria-expanded={showTechDetails}
          className="w-full px-6 py-4 bg-[#FAF9F6] hover:bg-[#F5F3EE] flex items-center justify-between gap-3 text-left transition-colors"
        >
          <div>
            <div className="text-sm font-semibold text-[#0F172A]">
              Detail Teknis (Aturan Pohon Keputusan &amp; Waktu Komputasi)
            </div>
            <div className="text-xs text-[#64748B] mt-0.5">
              Klik untuk melihat teks aturan if-then Decision Tree (Kedalaman {scenData.dt_depth} ·{" "}
              {scenData.dt_n_leaves} daun) serta perbandingan waktu latih dan prediksi seluruh model.
            </div>
          </div>
          {showTechDetails ? (
            <ChevronUp className="w-5 h-5 text-[#0F766E] shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-[#0F766E] shrink-0" />
          )}
        </button>

        {showTechDetails && (
          <div className="p-6 space-y-6 border-t border-[#E7E5E0]">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Aturan If-Then Decision Tree ({scenario})
                </h3>
                <span className="px-2.5 py-1 rounded-md bg-[#F0FDFA] border border-[#CCFBF1] text-[#0F766E] font-mono text-xs font-medium">
                  Kedalaman: {scenData.dt_depth} · Jumlah Daun: {scenData.dt_n_leaves}
                </span>
              </div>
              <pre className="bg-[#0F172A] text-[#E2E8F0] font-mono text-xs leading-relaxed p-4 rounded-xl overflow-auto max-h-80 whitespace-pre">
                {dt_rules[scenario]}
              </pre>
            </div>

            <div className="overflow-x-auto">
              <h3 className="text-sm font-semibold text-[#0F172A] mb-3">
                Komparasi Waktu Latih &amp; Waktu Prediksi (Seluruh Model)
              </h3>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E7E5E0] text-[#64748B]">
                    <th className="py-2 pr-3">Skenario</th>
                    <th className="py-2 pr-3">Model</th>
                    <th className="py-2 pr-3">Ukuran Grid</th>
                    <th className="py-2 pr-3">PR-AUC CV</th>
                    <th className="py-2 pr-3">Waktu Latih (detik)</th>
                    <th className="py-2">Waktu Prediksi 1.000 baris (ms)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] font-mono tabular-nums">
                  {experiments.cv_matrix.map((r) => (
                    <tr key={`t-${r.scenario}-${r.model}`}>
                      <td className="py-2 pr-3 font-semibold text-[#0F766E]">{r.scenario}</td>
                      <td className="py-2 pr-3 font-sans font-medium text-[#0F172A]">{r.model}</td>
                      <td className="py-2 pr-3">{r.grid_size}</td>
                      <td className="py-2 pr-3">{r.cv_pr_auc_mean.toFixed(4)}</td>
                      <td className="py-2 pr-3">{r.train_time_sec.toFixed(4)}</td>
                      <td className="py-2">{r.predict_time_ms.toFixed(2)}</td>
                    </tr>
                  ))}
                  {experiments.e5_reference_models.map((r) => (
                    <tr key={`t-ref-${r.model}`} className="bg-[#FAF9F6]">
                      <td className="py-2 pr-3 font-semibold text-[#0369A1]">K3 (E5)</td>
                      <td className="py-2 pr-3 font-sans font-medium text-[#0F172A]">{r.model}</td>
                      <td className="py-2 pr-3">—</td>
                      <td className="py-2 pr-3">{r.cv_pr_auc.toFixed(4)}</td>
                      <td className="py-2 pr-3">{r.train_time_sec.toFixed(4)}</td>
                      <td className="py-2">{r.predict_time_ms.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
      </RevealSection>
    </div>
  );
};
