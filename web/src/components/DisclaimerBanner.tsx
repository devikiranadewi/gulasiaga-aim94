import React from "react";
import { ShieldAlert } from "lucide-react";

interface DisclaimerBannerProps {
  compact?: boolean;
}

export const DisclaimerBanner: React.FC<DisclaimerBannerProps> = ({ compact = false }) => (
  <div
    className={`rounded-xl bg-[#FFFBEB] border border-[#FDE68A] border-l-4 border-l-[#D97706] text-[#78350F] flex gap-3 items-start ${
      compact ? "p-3.5 text-xs" : "p-4 text-sm"
    }`}
  >
    <ShieldAlert className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" strokeWidth={1.75} />
    <p className="leading-relaxed">
      <strong className="font-semibold">Disclaimer Medis Wajib:</strong> Instrumen riset &amp;
      edukasi, bukan alat diagnosis atau penentu dosis insulin. Keputusan klinis harus selalu
      dikonfirmasi dengan pengukuran glukosa darah langsung dan konsultasi tenaga kesehatan.
    </p>
  </div>
);
