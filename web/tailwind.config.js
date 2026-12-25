/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#FAF9F6",
        "paper-alt": "#F5F3EE",
        ink: "#0F172A",
        "ink-muted": "#475569",
        "ink-subtle": "#64748B",
        hairline: "#E7E5E0",
        teal: {
          DEFAULT: "#0F766E",
          hover: "#0D5E58",
          soft: "#F0FDFA",
          border: "#CCFBF1",
        },
        medblue: {
          DEFAULT: "#0369A1",
          soft: "#F0F9FF",
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
        serif: ['"Playfair Display"', "Georgia", "serif"],
        mono: ['"JetBrains Mono"', "monospace"],
      },
    },
  },
  plugins: [],
};
