import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        nmu: {
          crimson: "#931A23",
          "crimson-dark": "#76141B",
          "crimson-soft": "#FFF5F6",
          navy: "#0F2239",
          "footer-upper": "#0E1A2B",
          "footer-lower": "#0A1320",
          teal: "#008B9B",
          "teal-soft": "#E0F7FA",
          canvas: "#F7F8FA",
          surface: "#FFFFFF",
          "hover-surface": "#F8F9FC",
          "icon-well": "#F3F5F8",
          "input-readonly": "#F2F4F8",
          border: "#E8ECF2",
          "input-border": "#DCE2EB",
          ink: "#0F2239",
          body: "#3E4A59",
          muted: "#6B7787",
          placeholder: "#94A0B0",
          success: "#1F7A4D",
          "success-soft": "#ECFDF5",
          "success-badge": "#DCFCE7",
          warning: "#B45309",
          "warning-soft": "#FFFBEB",
          "warning-badge": "#FEF3C7",
          danger: "#C53030",
          "danger-soft": "#FEF2F2",
          "danger-badge": "#FEE2E2",
        },
      },
      fontFamily: {
        sans: ['"Noto Kufi Arabic"', "Segoe UI", "Tahoma", "sans-serif"],
      },
      borderRadius: {
        eyebrow: "4px",
        badge: "5px",
        control: "6px",
        card: "8px",
        panel: "10px",
      },
      boxShadow: {
        "hero-portal": "0 16px 36px rgba(7, 16, 30, 0.28)",
        "split-card": "0 6px 20px rgba(15, 34, 57, 0.05)",
        "segmented-pill": "0 4px 12px rgba(15, 34, 57, 0.04)",
      },
    },
  },
  plugins: [],
};

export default config;
