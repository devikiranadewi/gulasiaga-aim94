import React, { useEffect, useRef, useState } from "react";
import { AlertOctagon, Menu, Moon, Settings2, Sun, X } from "lucide-react";
import type { PageKey } from "../types";
import { usePreferences, type TextSizeMode } from "../context/PreferencesContext";

interface NavbarProps {
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
  onOpenEmergency: () => void;
}

const NAV_ITEMS: Array<{ key: PageKey; label: string }> = [
  { key: "beranda", label: "Beranda" },
  { key: "cek-risiko", label: "Cek Risiko" },
  { key: "buku-harian", label: "Buku Harian" },
  { key: "audit-data", label: "Data & Audit" },
  { key: "hasil-riset", label: "Performa Model" },
  { key: "cara-kerja", label: "Cara Kerja" },
];

export const Navbar: React.FC<NavbarProps> = ({ activePage, onNavigate, onOpenEmergency }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const prefsRef = useRef<HTMLDivElement>(null);
  const { unit, setUnit, theme, setTheme, textSize, setTextSize } = usePreferences();

  useEffect(() => {
    if (!prefsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPrefsOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (prefsRef.current && !prefsRef.current.contains(e.target as Node)) {
        setPrefsOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [prefsOpen]);

  const handleNav = (key: PageKey) => {
    onNavigate(key);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <header className="no-print sticky top-0 z-50 bg-[#FAF9F6]/95 backdrop-blur border-b border-[#E7E5E0]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        {/* Logo */}
        <button
          onClick={() => handleNav("beranda")}
          aria-label="Kembali ke Beranda GulaSiaga"
          className="flex items-center gap-2 text-left group shrink-0 min-w-0"
        >
          <span className="gg-logo-pulse w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0F766E] text-white flex items-center justify-center shrink-0 shadow-xs">
            <svg
              viewBox="0 0 64 64"
              fill="none"
              aria-hidden="true"
              className="w-6 h-6 sm:w-7 sm:h-7"
            >
              <path
                d="M32 11C32 11 16 28 16 39.5C16 48.6 23.2 55 32 55C40.8 55 48 48.6 48 39.5C48 28 32 11 32 11Z"
                fill="currentColor"
                fillOpacity="0.16"
                stroke="currentColor"
                strokeWidth="3.4"
                strokeLinejoin="round"
              />
              <path
                d="M17.5 38.5H24.5L28 30.5L33 45.5L37.5 35.5L40.5 38.5H46.5"
                stroke="currentColor"
                strokeWidth="3.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <div className="leading-tight truncate">
            <div className="font-semibold text-sm sm:text-[15px] text-[#0F172A] tracking-tight">
              Gula<span className="text-[#0F766E]">Siaga</span>
            </div>
            <div className="text-[11px] text-[#64748B] hidden xl:block">
              Peringatan Dini Hipoglikemia
            </div>
          </div>
        </button>

        {/* Desktop Nav */}
        <nav aria-label="Navigasi Utama" className="hidden lg:flex items-center gap-1 bg-white border border-[#E7E5E0] rounded-xl p-1">
          {NAV_ITEMS.map((item) => {
            const active = activePage === item.key;
            return (
              <button
                key={item.key}
                onClick={() => handleNav(item.key)}
                aria-current={active ? "page" : undefined}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "bg-[#0F766E] text-white"
                    : "text-[#475569] hover:text-[#0F172A] hover:bg-[#FAF9F6]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right Controls: Preferences + Emergency + Mobile toggle */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Global Preferences Dropdown (Unit, Dark Mode, Text Size) */}
          <div className="relative" ref={prefsRef}>
            <button
              onClick={() => setPrefsOpen((v) => !v)}
              aria-label="Pengaturan Tampilan dan Satuan Glukosa"
              aria-expanded={prefsOpen}
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-lg bg-white border border-[#E7E5E0] text-[#0F172A] text-xs font-mono font-medium hover:bg-[#FAF9F6] transition-colors"
            >
              <Settings2 className="w-4 h-4 text-[#0F766E]" />
              <span className="hidden sm:inline">{unit}</span>
              {theme === "dark" ? <Moon className="w-3.5 h-3.5 text-[#0F766E]" /> : <Sun className="w-3.5 h-3.5 text-[#D97706]" />}
            </button>

            {prefsOpen && (
              <div
                role="dialog"
                aria-label="Preferensi Tampilan"
                className="absolute right-0 mt-2 w-64 bg-white border border-[#E7E5E0] rounded-xl shadow-lg p-4 space-y-4 z-50"
              >
                <div>
                  <div className="text-xs font-semibold text-[#0F172A] mb-1.5">Satuan Glukosa</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(["mg/dL", "mmol/L"] as const).map((u) => (
                      <button
                        key={u}
                        onClick={() => setUnit(u)}
                        className={`py-1.5 rounded-lg font-mono text-xs font-medium border ${
                          unit === u
                            ? "bg-[#0F766E] text-white border-[#0F766E]"
                            : "bg-[#FAF9F6] text-[#475569] border-[#E7E5E0]"
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-[#0F172A] mb-1.5">Mode Tampilan</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => setTheme("light")}
                      className={`py-1.5 rounded-lg text-xs font-medium border inline-flex items-center justify-center gap-1 ${
                        theme === "light"
                          ? "bg-[#0F766E] text-white border-[#0F766E]"
                          : "bg-[#FAF9F6] text-[#475569] border-[#E7E5E0]"
                      }`}
                    >
                      <Sun className="w-3.5 h-3.5" /> Terang
                    </button>
                    <button
                      onClick={() => setTheme("dark")}
                      className={`py-1.5 rounded-lg text-xs font-medium border inline-flex items-center justify-center gap-1 ${
                        theme === "dark"
                          ? "bg-[#0F766E] text-white border-[#0F766E]"
                          : "bg-[#FAF9F6] text-[#475569] border-[#E7E5E0]"
                      }`}
                    >
                      <Moon className="w-3.5 h-3.5" /> Gelap
                    </button>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-[#0F172A] mb-1.5">Ukuran Teks</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { k: "normal", lbl: "Normal" },
                        { k: "large", lbl: "Besar" },
                        { k: "xlarge", lbl: "Ekstra" },
                      ] as Array<{ k: TextSizeMode; lbl: string }>
                    ).map((t) => (
                      <button
                        key={t.k}
                        onClick={() => setTextSize(t.k)}
                        className={`py-1.5 rounded-lg text-xs font-medium border ${
                          textSize === t.k
                            ? "bg-[#0F766E] text-white border-[#0F766E]"
                            : "bg-[#FAF9F6] text-[#475569] border-[#E7E5E0]"
                        }`}
                      >
                        {t.lbl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            onClick={onOpenEmergency}
            aria-label="Buka panduan darurat Gula Saya Rendah"
            className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] text-[#DC2626] text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <AlertOctagon className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Gula Saya Rendah</span>
            <span className="sm:hidden">119</span>
          </button>

          <button
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Buka Menu Navigasi"
            aria-expanded={mobileOpen}
            className="lg:hidden p-1.5 sm:p-2 rounded-lg border border-[#E7E5E0] bg-white text-[#0F172A]"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[#E7E5E0] bg-white px-4 py-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const active = activePage === item.key;
            return (
              <button
                key={item.key}
                onClick={() => handleNav(item.key)}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                  active
                    ? "bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1]"
                    : "text-[#475569] hover:bg-[#FAF9F6]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      )}
    </header>
  );
};
