import React, { useEffect, useRef, useState } from "react";
import { BookOpen, MessageSquare, Send, ShieldCheck, X } from "lucide-react";
import { buildDiaryContextForAssistant, loadDiaryEntries } from "../utils/diary";

interface ChatMsg {
  role: "user" | "assistant";
  text: string;
  refused?: boolean;
  mode?: string;
}

const QUICK_PROMPTS = [
  "Jelaskan pola Buku Harian saya",
  "Apa itu gula darah rendah (hipoglikemia)?",
  "Bagaimana cara membaca hasil Cek Risiko?",
  "Apa bedanya Mode Cepat, Riwayat, dan Lengkap?",
  "Seberapa akurat alat peringatan ini?",
];

export const AssistantWidget: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [diaryCount, setDiaryCount] = useState<number>(() => loadDiaryEntries().length);
  const [includeDiary, setIncludeDiary] = useState<boolean>(() => loadDiaryEntries().length > 0);
  const userToggledRef = useRef(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: "assistant",
      text: "Halo! Saya Asisten Edukasi GulaSiaga. Ada istilah gula darah, cara pakai aplikasi, atau pola Buku Harian Anda yang ingin dijelaskan? Untuk urusan obat, dosis insulin, atau keluhan pribadi, tetap tanyakan langsung ke dokter ya.",
      mode: "offline_artifacts",
    },
  ]);
  const inputRef = useRef<HTMLInputElement>(null);

  const syncDiaryCount = () => {
    const cnt = loadDiaryEntries().length;
    setDiaryCount(cnt);
    if (!userToggledRef.current) {
      setIncludeDiary(cnt > 0);
    }
  };

  useEffect(() => {
    syncDiaryCount();
    const onDiaryChange = () => syncDiaryCount();
    window.addEventListener("gulasiaga-diary-updated", onDiaryChange);
    window.addEventListener("storage", onDiaryChange);
    return () => {
      window.removeEventListener("gulasiaga-diary-updated", onDiaryChange);
      window.removeEventListener("storage", onDiaryChange);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    syncDiaryCount();
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const ask = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;
    setMessages((prev) => [...prev, { role: "user", text: trimmed }]);
    setInput("");
    setLoading(true);
    try {
      const currentEntries = loadDiaryEntries();
      const diary_context =
        includeDiary && currentEntries.length > 0
          ? buildDiaryContextForAssistant(currentEntries)
          : null;
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed, diary_context }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: json.answer,
          refused: Boolean(json.refused),
          mode: json.mode,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: "Gagal terhubung ke endpoint /api/assistant. Pastikan server lokal sedang berjalan.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Trigger positioned bottom-right (clean since emergency button lives in sticky navbar) */}
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label="Buka Asisten Edukasi GulaSiaga"
        aria-expanded={open}
        className="no-print fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#0F766E] hover:bg-[#0D5E58] text-white text-xs sm:text-sm font-semibold shadow-lg transition-colors"
      >
        <MessageSquare className="w-4 h-4 shrink-0" />
        <span>Asisten Edukasi</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Asisten Edukasi GulaSiaga"
          className="no-print fixed bottom-20 left-4 right-4 sm:left-auto sm:right-5 sm:w-96 z-50 bg-white border border-[#E7E5E0] rounded-2xl shadow-xl flex flex-col max-h-[72vh] overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 bg-[#F0FDFA] border-b border-[#CCFBF1] flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-[#0F766E] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                Asisten Edukasi GulaSiaga
              </div>
              <div className="text-[11px] text-[#475569]">
                Tanya istilah gula darah &amp; hasil riset · bukan saran obat
              </div>
            </div>
            <button
              onClick={() => setOpen(false)}
              aria-label="Tutup Asisten Edukasi"
              className="p-1.5 rounded-lg text-[#475569] hover:text-[#0F172A]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="p-3.5 space-y-2.5 overflow-y-auto flex-1 bg-[#FAF9F6]">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`text-xs leading-relaxed p-3 rounded-xl whitespace-pre-line ${
                  m.role === "user"
                    ? "bg-[#0F766E] text-white ml-8"
                    : m.refused
                    ? "bg-[#FEF2F2] border border-[#FECACA] text-[#7F1D1D] mr-4"
                    : "bg-white border border-[#E7E5E0] text-[#0F172A] mr-4"
                }`}
              >
                {m.text}
              </div>
            ))}
            {loading && (
              <div className="text-xs font-mono text-[#64748B] px-2">Menyusun jawaban...</div>
            )}
          </div>

          {/* Toggle Sertakan Buku Harian */}
          <div className="px-3.5 py-2 bg-[#F8FAFC] border-t border-[#E7E5E0] flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-[11px] text-[#334155] font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeDiary}
                onChange={(e) => {
                  userToggledRef.current = true;
                  setIncludeDiary(e.target.checked);
                }}
                className="w-3.5 h-3.5 accent-[#0F766E] rounded"
              />
              <BookOpen className="w-3.5 h-3.5 text-[#0F766E]" />
              <span>Sertakan catatan Buku Harian</span>
            </label>
            <span
              className={`font-mono text-[10px] px-2 py-0.5 rounded-full ${
                diaryCount > 0
                  ? "bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1]"
                  : "bg-[#F1F5F9] text-[#64748B]"
              }`}
            >
              {diaryCount > 0 ? `${diaryCount} catatan` : "Kosong"}
            </span>
          </div>

          {/* Quick Chips */}
          <div className="px-3 py-2 bg-white border-t border-[#E7E5E0] flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                onClick={() => ask(q)}
                className="text-[11px] px-2.5 py-1 rounded-full bg-[#FAF9F6] hover:bg-[#F0FDFA] border border-[#E7E5E0] text-[#475569] hover:text-[#0F766E] transition-colors"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
            className="p-3 bg-white border-t border-[#E7E5E0] flex gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              placeholder="Tanya istilah, audit, atau hasil model..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="flex-1 px-3 py-2 rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] text-xs"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Kirim pertanyaan"
              className="px-3 py-2 rounded-lg bg-[#0F766E] hover:bg-[#0D5E58] text-white disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};
