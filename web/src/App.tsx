import React, { useEffect, useState } from "react";
import type { ArtifactsPayload, PageKey } from "./types";
import { Navbar } from "./components/Navbar";
import { EmergencyModal } from "./components/EmergencyModal";
import { AssistantWidget } from "./components/AssistantWidget";
import { HomePage } from "./pages/HomePage";
import { RiskCheckPage } from "./pages/RiskCheckPage";
import { DiaryPage } from "./pages/DiaryPage";
import { AuditDataPage } from "./pages/AuditDataPage";
import { ResearchResultsPage } from "./pages/ResearchResultsPage";
import { ModelExplainPage } from "./pages/ModelExplainPage";

const PATH_TO_PAGE: Record<string, PageKey> = {
  "/": "beranda",
  "/cek-risiko": "cek-risiko",
  "/buku-harian": "buku-harian",
  "/audit-data": "audit-data",
  "/hasil-riset": "hasil-riset",
  "/cara-kerja": "cara-kerja",
};

const PAGE_TO_PATH: Record<PageKey, string> = {
  beranda: "/",
  "cek-risiko": "/cek-risiko",
  "buku-harian": "/buku-harian",
  "audit-data": "/audit-data",
  "hasil-riset": "/hasil-riset",
  "cara-kerja": "/cara-kerja",
};

export const App: React.FC = () => {
  const [activePage, setActivePage] = useState<PageKey>(
    () => PATH_TO_PAGE[window.location.pathname] || "beranda"
  );
  const [data, setData] = useState<ArtifactsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [emergencyOpen, setEmergencyOpen] = useState(false);

  useEffect(() => {
    const onPop = () => {
      setActivePage(PATH_TO_PAGE[window.location.pathname] || "beranda");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    fetch("/api/artifacts")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json: ArtifactsPayload) => setData(json))
      .catch((err) => setError(err?.message || "Gagal memuat artifacts riset."));
  }, []);

  const navigate = (page: PageKey) => {
    setActivePage(page);
    const targetPath = PAGE_TO_PATH[page];
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, "", targetPath);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#0F172A]">
      <Navbar
        activePage={activePage}
        onNavigate={navigate}
        onOpenEmergency={() => setEmergencyOpen(true)}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-24">
        {error && (
          <div className="p-5 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-sm">
            Gagal memuat data dari backend FastAPI: {error}
          </div>
        )}

        {!data && !error && (
          <div className="py-24 text-center text-sm text-[#64748B] font-mono">
            Memuat data GulaSiaga...
          </div>
        )}

        {data && (
          <div key={activePage} className="gg-page-enter">
            {activePage === "beranda" && <HomePage data={data} onNavigate={navigate} />}
            {activePage === "cek-risiko" && <RiskCheckPage data={data} />}
            {activePage === "buku-harian" && <DiaryPage onNavigate={navigate} />}
            {activePage === "audit-data" && <AuditDataPage data={data} />}
            {activePage === "hasil-riset" && <ResearchResultsPage data={data} />}
            {activePage === "cara-kerja" && <ModelExplainPage data={data} />}
          </div>
        )}
      </main>

      <AssistantWidget />

      <EmergencyModal open={emergencyOpen} onClose={() => setEmergencyOpen(false)} />

      <footer className="no-print border-t border-[#E7E5E0] bg-white mt-4 pb-20 sm:pb-5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#64748B]">
          <div>
            <strong className="text-[#0F172A] font-semibold">GulaSiaga</strong> — Instrumen
            edukasi peringatan dini hipoglikemia, bukan alat diagnosis medis
          </div>
          <div className="font-mono">Dataset UCI Diabetes AIM-94 · UDINUS 2026</div>
        </div>
      </footer>
    </div>
  );
};

export default App;
