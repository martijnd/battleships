/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{vue,js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Bricolage Grotesque Variable"', "system-ui", "sans-serif"],
        sans: ['"Figtree Variable"', "system-ui", "sans-serif"],
      },
      colors: {
        sea: { DEFAULT: "#2447f0", deep: "#0d2a6b", night: "#07112e" },
        foam: "#e8f4fb",
        water: "#6fd0f2",
        peg: "#ff3b4e",
        buoy: { DEFAULT: "#ffd23f", dark: "#c99a00" },
        go: { DEFAULT: "#3ddc84", dark: "#1c9a57" },
      },
      keyframes: {
        bob: {
          "0%,100%": { transform: "translateY(0) rotate(-2deg)" },
          "50%": { transform: "translateY(-5px) rotate(2deg)" },
        },
        pulseRing: {
          "0%,100%": { outlineColor: "rgb(255 210 63 / 1)" },
          "50%": { outlineColor: "rgb(255 210 63 / .35)" },
        },
        dots: { "0%,80%,100%": { opacity: ".25" }, "40%": { opacity: "1" } },
        pop: {
          "0%": { transform: "scale(.7)", opacity: "0" },
          "60%": { transform: "scale(1.08)" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
        confetti: {
          "0%": { transform: "translateY(-10vh) rotate(0deg)", opacity: "1" },
          "100%": { transform: "translateY(110vh) rotate(720deg)", opacity: "1" },
        },
      },
      animation: {
        bob: "bob 3s ease-in-out infinite",
        "pulse-ring": "pulseRing 1.4s ease-in-out infinite",
        pop: "pop .35s cubic-bezier(.3,1.5,.5,1) both",
      },
    },
  },
  plugins: [],
};
