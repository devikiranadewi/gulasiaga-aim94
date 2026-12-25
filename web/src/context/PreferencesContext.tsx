import React, { createContext, useContext, useEffect, useState } from "react";

export type GlucoseUnit = "mg/dL" | "mmol/L";
export type ThemeMode = "light" | "dark";
export type TextSizeMode = "normal" | "large" | "xlarge";

export const MGDL_PER_MMOL = 18.0182;
const PREFS_KEY = "glucoguard_prefs_v1";

interface PreferencesState {
  unit: GlucoseUnit;
  theme: ThemeMode;
  textSize: TextSizeMode;
}

interface PreferencesContextValue extends PreferencesState {
  setUnit: (u: GlucoseUnit) => void;
  setTheme: (t: ThemeMode) => void;
  setTextSize: (s: TextSizeMode) => void;
  toDisplay: (mgdl: number) => number;
  fromDisplay: (displayVal: number) => number;
  formatGlucose: (mgdl: number, includeUnit?: boolean) => string;
  level1: number;
  level2: number;
}

const DEFAULT_PREFS: PreferencesState = {
  unit: "mg/dL",
  theme: "light",
  textSize: "normal",
};

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

function loadPrefs(): PreferencesState {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw);
    return {
      unit: parsed.unit === "mmol/L" ? "mmol/L" : "mg/dL",
      theme: parsed.theme === "dark" ? "dark" : "light",
      textSize:
        parsed.textSize === "large" || parsed.textSize === "xlarge"
          ? parsed.textSize
          : "normal",
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export const PreferencesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prefs, setPrefs] = useState<PreferencesState>(() => loadPrefs());

  useEffect(() => {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    const root = document.documentElement;
    if (prefs.theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    root.setAttribute("data-text-size", prefs.textSize);
  }, [prefs]);

  const toDisplay = (mgdl: number): number => {
    if (prefs.unit === "mmol/L") {
      return Number((mgdl / MGDL_PER_MMOL).toFixed(1));
    }
    return Number(mgdl.toFixed(1));
  };

  const fromDisplay = (displayVal: number): number => {
    if (prefs.unit === "mmol/L") {
      return Number((displayVal * MGDL_PER_MMOL).toFixed(1));
    }
    return displayVal;
  };

  const formatGlucose = (mgdl: number, includeUnit = true): string => {
    const val =
      prefs.unit === "mmol/L"
        ? (mgdl / MGDL_PER_MMOL).toFixed(1)
        : Number.isInteger(mgdl)
        ? String(mgdl)
        : mgdl.toFixed(1);
    return includeUnit ? `${val} ${prefs.unit}` : val;
  };

  const value: PreferencesContextValue = {
    ...prefs,
    setUnit: (unit) => setPrefs((p) => ({ ...p, unit })),
    setTheme: (theme) => setPrefs((p) => ({ ...p, theme })),
    setTextSize: (textSize) => setPrefs((p) => ({ ...p, textSize })),
    toDisplay,
    fromDisplay,
    formatGlucose,
    level1: prefs.unit === "mmol/L" ? 3.9 : 70,
    level2: prefs.unit === "mmol/L" ? 3.0 : 54,
  };

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
};

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error("usePreferences must be used within PreferencesProvider");
  }
  return ctx;
}
