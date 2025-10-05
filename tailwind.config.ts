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
        forge: {
          bg: "#0a0a0f",
          surface: "#12121a",
          border: "#1e1e2e",
          accent: "#c8a24e",
          "accent-dim": "#8b6f2f",
          text: "#e8e4dc",
          muted: "#7a7670",
          danger: "#b33a3a",
          success: "#3ab35a",
        },
      },
      fontFamily: {
        display: ['"Cinzel"', "serif"],
        body: ['"Nunito Sans"', "sans-serif"],
      },
      animation: {
        "forge-glow": "forgeGlow 2s ease-in-out infinite alternate",
        "fade-in": "fadeIn 0.5s ease-out forwards",
        "slide-up": "slideUp 0.6s ease-out forwards",
        shimmer: "shimmer 2s linear infinite",
      },
      keyframes: {
        forgeGlow: {
          "0%": { boxShadow: "0 0 20px rgba(200, 162, 78, 0.1)" },
          "100%": { boxShadow: "0 0 40px rgba(200, 162, 78, 0.25)" },
        },
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        slideUp: {
          "0%": { opacity: "0", transform: "translateY(20px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
