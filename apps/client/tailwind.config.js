/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{vue,js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        // Sturdy condensed lettering, like the print on a game box.
        display: ['"Barlow Condensed"', "Arial Narrow", "sans-serif"],
        sans: ['"Barlow"', "system-ui", "sans-serif"],
      },
      colors: {
        // The table the game sits on.
        table: "#e8ebed",
        // Ink printed on the box and the page.
        print: { DEFAULT: "#1f3340", soft: "#5b6d78" },
        // Slate-blue moulded plastic of the game case.
        case: { DEFAULT: "#4d6b7c", light: "#6a8899", dark: "#3a5262" },
        // Lettering embossed on the plastic.
        label: "#dfe8ed",
        // Pegs and lamps.
        peg: { red: "#d62a2a", white: "#f1ecdf" },
        lamp: { green: "#3aa55c", "green-dark": "#26753f", amber: "#f2b632" },
        flag: { red: "#d62a2a", yellow: "#f2b632" },
        water: { DEFAULT: "#5d7f92", deep: "#3d5c6d" },
      },
      keyframes: {
        dots: { "0%,80%,100%": { opacity: ".25" }, "40%": { opacity: "1" } },
        pop: {
          "0%": { transform: "scale(.9)", opacity: "0" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
        glow: {
          "0%,100%": { boxShadow: "0 0 0 2px rgb(0 0 0 / .25), 0 0 14px 3px rgb(242 182 50 / .85)" },
          "50%": { boxShadow: "0 0 0 2px rgb(0 0 0 / .25), 0 0 5px 1px rgb(242 182 50 / .5)" },
        },
      },
      animation: {
        pop: "pop .2s ease-out both",
        glow: "glow 1.4s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
