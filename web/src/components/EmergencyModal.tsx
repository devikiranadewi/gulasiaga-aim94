import React, { useEffect, useRef } from "react";
import { AlertOctagon, Clock, PhoneCall, ShieldAlert, X } from "lucide-react";
import { usePreferences } from "../context/PreferencesContext";

interface EmergencyModalProps {
  open: boolean;
  onClose: () => void;
}

export const EmergencyModal: React.FC<EmergencyModalProps> = ({ open, onClose }) => {
  const { unit, level1 } = usePreferences();
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="emergency-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-[#FECACA] border-t-4 border-t-[#DC2626] rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-[#F1F5F9] flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#FEE2E2] text-[#DC2626] flex items-center justify-center shrink-0">
              <AlertOctagon className="w-5 h-5" strokeWidth={2} />
            </span>
            <div>
              <div className="font-mono text-xs font-semibold text-[#DC2626]">
                Panduan Darurat Hipoglikemia
              </div>
              <h2
                id="emergency-modal-title"
                className="font-serif text-xl sm:text-2xl font-semibold text-[#0F172A] mt-0.5"
              >
                Gula Darah Saya Rendah (&lt; {level1} {unit})
              </h2>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            onClick={onClose}
            aria-label="Tutup panduan darurat"
            className="p-2 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#FAF9F6] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-5">
          {/* 1. Aturan 15-15 */}
          <div className="bg-[#FAF9F6] border border-[#E7E5E0] rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0F766E]">
              <Clock className="w-4 h-4" />
              1. Panduan Aturan 15-15 (Bila Masih Sadar &amp; Dapat Menelan)
            </div>
            <ol className="space-y-2 text-xs sm:text-sm text-[#0F172A] leading-relaxed">
              <li className="flex gap-2.5">
                <span className="font-mono font-semibold text-[#0F766E] shrink-0">15g</span>
                <span>
                  <strong>Konsumsi 15 gram karbohidrat kerja cepat:</strong> 1 sendok makan gula
                  pasir dilarutkan dalam air, ½ gelas (120 mL) jus buah atau minuman manis non-diet,
                  atau 3–4 tablet glukosa.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="font-mono font-semibold text-[#0F766E] shrink-0">15m</span>
                <span>
                  <strong>Tunggu 15 menit</strong> sambil duduk tenang. Hindari berkendara atau
                  aktivitas fisik berat.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="font-mono font-semibold text-[#0F766E] shrink-0">Cek</span>
                <span>
                  <strong>Cek ulang gula darah.</strong> Jika masih di bawah 70 mg/dL, ulangi
                  konsumsi 15 gram karbohidrat cepat. Setelah ≥ 70 mg/dL, konsumsi camilan/makan
                  terjadwal.
                </span>
              </li>
            </ol>
          </div>

          {/* 2. Tanda Bahaya Level 3 */}
          <div className="bg-[#FEF2F2] border border-[#FECACA] border-l-4 border-l-[#DC2626] rounded-xl p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#DC2626]">
              <ShieldAlert className="w-4 h-4" />
              2. Tanda Bahaya Hipoglikemia Berat (Level 3)
            </div>
            <ul className="list-disc pl-5 text-xs sm:text-sm text-[#7F1D1D] space-y-1">
              <li>Bingung berat, bicara melantur, atau disorientasi</li>
              <li>Kejang atau tubuh kaku mendadak</li>
              <li>Sulit menelan atau tidak mampu mengunyah dengan aman</li>
              <li>Penurunan kesadaran atau tidak sadar / pingsan</li>
            </ul>
            <div className="p-3 rounded-lg bg-white border border-[#FECACA] text-xs font-semibold text-[#991B1B]">
              PERINGATAN: JANGAN memberi makanan, minuman, atau cairan apa pun lewat mulut bila
              pasien sulit menelan atau tidak sadar (risiko tersedak). Segera hubungi layanan gawat
              darurat 119 atau bawa ke IGD terdekat.
            </div>
          </div>

          {/* 3. Call 119 CTA */}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <a
              href="tel:119"
              className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#DC2626]"
            >
              <PhoneCall className="w-4 h-4" />
              Telepon 119 (Darurat Medis)
            </a>
            <button
              onClick={onClose}
              className="px-5 py-3 rounded-xl bg-[#FAF9F6] hover:bg-[#F5F3EE] border border-[#E7E5E0] text-[#0F172A] text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
            >
              Tutup (Esc)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
