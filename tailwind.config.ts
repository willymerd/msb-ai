import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        background: "#f6f6f6",
        foreground: "#111111",
        card: "#ffffff",
        border: "#e5e5e5",
        muted: "#f1f1f1",
        "muted-foreground": "#6b6b6b"
      }
    }
  },
  plugins: []
};

export default config;
